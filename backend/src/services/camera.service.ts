import { z } from "zod";
import { CameraRepository } from "../repositories/camera.repository";
import { CreateCameraSchema } from "../validation/camera.validation";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import BadRequestError from "../errors/bad-request.error";
import UnprocessableEntityError from "../errors/unprocessable-entity.error";
import ForbiddenError from "../errors/forbidden.error";
import { CameraStatus } from "../enums/camera.enum";
import { connect, Types } from "mongoose";
import { CameraModel } from "../models/camera.model";
import { VideoModel } from "../models/video.model";
import { withGeneratedCode } from "../utils/code-generator";

const SQLParser = require("@synatic/noql");

// Base URL of the Python AI server (FastAPI/uvicorn). Override via env if uvicorn
// is started on a different port. Must match the port uvicorn actually listens on.
const AI_SERVER_URL = process.env.AI_SERVER_URL || "http://127.0.0.1:1102";

export class CameraService {
  private readonly cameraRepository: CameraRepository;

  constructor() {
    this.cameraRepository = new CameraRepository();
  }

  getAllCameras = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    if (filterParams.camera_code) {
      filter.camera_code = { $regex: filterParams.camera_code, $options: "i" };
    }

    if (filterParams.camera_name) {
      filter.camera_name = { $regex: filterParams.camera_name, $options: "i" };
    }

    if (filterParams.ip_address) {
      filter.ip_address = { $regex: filterParams.ip_address, $options: "i" };
    }

    if (filterParams.port) {
      filter.port = filterParams.port;
    }

    if (filterParams.connection_string) {
      filter.connection_string = { $regex: filterParams.connection_string, $options: "i" };
    }

    if (filterParams.resolution) {
      filter.resolution = { $regex: filterParams.resolution, $options: "i" };
    }

    if (filterParams.fps) {
      filter.fps = filterParams.fps;
    }

    if (filterParams.location_id) {
      filter.location_id = new Types.ObjectId(filterParams.location_id);
    }

    if (filterParams.status) {
      filter.status = filterParams.status;
    }

    const total = await this.cameraRepository.count(filter);
    const cameras = await this.cameraRepository.findAll(filter, page, limit).populate("location_id", "location_code location_name");

    const camerasWithLocation = cameras.map(camera => {
      const cam = camera.toObject ? camera.toObject() : camera;
    
      let location_display = null;
      let location_code = null;
      let location_name = null;
    
      if (
        cam.location_id &&
        typeof cam.location_id === 'object' &&
        'location_code' in cam.location_id &&
        'location_name' in cam.location_id
      ) {
        location_code = cam.location_id.location_code;
        location_name = cam.location_id.location_name;
        location_display = `${location_code} - ${location_name}`;
      } else { location_display = "--"; } // địa điểm đã bị xoá — giữ ngắn gọn như các trang khác
    
      return {
        ...cam,
        location_id: cam.location_id && cam.location_id._id ? cam.location_id._id : cam.location_id,
        location_display
      };
    });
    
    return { total, cameras: camerasWithLocation };
  };

  getCameraById = async (id: string) => {
    const camera = await this.cameraRepository.findById(id);
    if (!camera) {
      throw new NotFoundError("Camera not found");
    }
    return camera;
  };
  
  getCameraDropdown = async () => {
    const cameras = await this.cameraRepository.findAll({}, 1, 1000);
    // Ô chọn phải xếp theo mã cho dễ tìm (CAM001, CAM002…). findAll giờ mặc
    // định trả mới nhất trước — đúng cho trang danh sách, nhưng lộn xộn ở đây.
    return cameras
      .map(camera => ({
      _id: camera._id,
      camera_display: `${camera.camera_code} - ${camera.camera_name}`,
      connection_string: camera.connection_string,
      // AI Server dùng is_main để biết camera nào phát tiếng chào, và status để
      // biết camera nào được phép tự bật lúc khởi động.
      is_main: Boolean(camera.is_main),
      status: camera.status,
    }))
      .sort((a, b) => a.camera_display.localeCompare(b.camera_display));
  };

  /**
   * Chỉ để lại đúng MỘT camera chính.
   *
   * Không dùng unique index cho việc này: index sẽ chặn luôn nhiều camera cùng
   * mang giá trị false. Cách đúng là hạ cờ ở tất cả camera khác mỗi lần có camera
   * được đặt làm chính.
   */
  private clearOtherMains = async (keepId?: string) => {
    const filter: any = { is_main: true };
    if (keepId) filter._id = { $ne: new Types.ObjectId(keepId) };
    await CameraModel.updateMany(filter, { $set: { is_main: false } });
  };

  /**
   * Báo cho AI Server biết camera chính vừa đổi.
   *
   * BẮT BUỘC phải có: AI Server chỉ đọc cờ is_main MỘT LẦN lúc khởi động. Không
   * báo thì tích camera chính sang cái khác trên web chẳng thay đổi gì — tiếng
   * chào vẫn phát theo camera cũ và trang xem trực tiếp vẫn lấy hình camera cũ,
   * cho tới lần khởi động lại kế tiếp. Đã gặp đúng như vậy khi thử.
   *
   * Không ném lỗi khi AI Server không chạy: lưu cấu hình vẫn phải thành công, và
   * lần khởi động sau AI Server sẽ tự đọc lại cờ từ CSDL.
   */
  private notifyMainCamera = async (camera_id: string) => {
    try {
      await fetch(`${AI_SERVER_URL}/cameras/main`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ camera_id }),
      });
    } catch (error) {
      console.error("Không báo được camera chính mới cho AI Server:", error);
    }
  };

  createCamera = async (userId: any, cameraData: z.infer<typeof CreateCameraSchema>) => {
    const { camera_code, ip_address, connection_string, location_id } = cameraData;

    // Chỉ kiểm tra trùng khi người dùng tự nhập mã. Bỏ trống thì máy chủ sinh mã
    // tuần tự ở cuối hàm, và bộ sinh tự lo chuyện trùng.
    if (camera_code) {
      const existingCameraCode = await this.cameraRepository.findCameraByCode(camera_code);
      if (existingCameraCode) {
        throw new ConflictError("Camera code already exists");
      }
    }

    const existingIpAddress = await this.cameraRepository.findCameraByIpAddress(ip_address);
    if (existingIpAddress) {
      throw new ConflictError("IP address already exists");
    }

    const existingConnectionString = await this.cameraRepository.findCameraByConnectionString(connection_string);
    if (existingConnectionString) {
      throw new ConflictError("Connection string already exists");
    }
    
    if ((cameraData as any).is_main) {
      await this.clearOtherMains();
    }
    // Camera mới tạo chưa chạy nên chưa cần báo AI Server ở đây — nó sẽ được bật
    // kèm cờ đúng ngay lần khởi động sau, hoặc khi bấm chọn trên trang Watch Stream.

    if (camera_code) {
      return await this.cameraRepository.create({
        ...cameraData,
        location_id: new Types.ObjectId(location_id),
        created_by: userId,
      });
    }

    return await withGeneratedCode(CameraModel, "camera_code", "CAM", (code) =>
      this.cameraRepository.create({
        ...cameraData,
        camera_code: code,
        location_id: new Types.ObjectId(location_id),
        created_by: userId,
      })
    );
  };

  updateCamera = async (userId: any, id: string, cameraData: any) => {
    if (cameraData.ip_address) {
      const existingIpAddress = await this.cameraRepository.findCameraByIpAddress(cameraData.ip_address);
      if (existingIpAddress && !existingIpAddress._id.equals(id)) {
        throw new ConflictError("IP address already exists");
      }
    }

    if (cameraData.connection_string) {
      const existingConnectionString = await this.cameraRepository.findCameraByConnectionString(cameraData.connection_string);
      if (existingConnectionString && !existingConnectionString._id.equals(id)) {
        throw new ConflictError("Connection string already exists");
      }
    }

    if (cameraData.is_main === true) {
      await this.clearOtherMains(id);
      await this.notifyMainCamera(id);
    } else if (cameraData.is_main === false) {
      // Bỏ tích camera chính cuối cùng là hệ thống không còn chỗ phát tiếng chào
      // và trang xem trực tiếp mất nguồn mặc định. Chặn ngay thay vì để hỏng ngầm.
      const current = await this.cameraRepository.findById(id);
      if (current?.is_main) {
        const conHai = await CameraModel.countDocuments({ is_main: true, _id: { $ne: new Types.ObjectId(id) } });
        if (conHai === 0) {
          throw new BadRequestError(
            "Hệ thống phải có một camera chính. Hãy đặt camera khác làm chính trước khi bỏ tích camera này."
          );
        }
      }
    }

    return await this.cameraRepository.updateById(id, {
      ...cameraData,
      updatedBy: userId,
    });
  };

  deleteCamera = async (id: string) => {
    const camera = await this.cameraRepository.findById(id);
    
    if (!camera) {
      throw new NotFoundError("Camera not found");
    }

    // Camera đang quay thì dừng trước: để nguyên thì máy AI cứ quay tiếp và tải
    // video lên dưới một camera_id không còn tồn tại.
    try {
      await fetch(`${AI_SERVER_URL}/stop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ camera_id: String(camera._id) }),
      });
    } catch {
      /* AI Server không chạy — chẳng có gì để dừng */
    }

    const result = await this.cameraRepository.deleteById(id);
    await this.compactCameraCodes();
    return result;
  };

  /**
   * Dồn mã camera cho liền dãy sau khi xoá: xoá CAM004 thì CAM005 thành CAM004,
   * CAM006 thành CAM005… (yêu cầu của người dùng 2/10/2026 — không muốn danh sách
   * có chỗ trống giữa các mã).
   *
   * Đổi theo thứ tự mã tăng dần nên mã đích lúc nào cũng đang trống (hoặc là chỗ
   * vừa xoá, hoặc vừa được camera đứng trước nhường ra) — không đụng chỉ số duy
   * nhất. camera_code khai báo `immutable` trong schema nên phải ghi thẳng vào
   * collection. Mã của camera được chép sẵn trong từng video (camera.camera_code),
   * nên đổi luôn ở đó; rồi báo máy AI cập nhật camera đang chạy (mã quyết định
   * vùng loa).
   */
  compactCameraCodes = async () => {
    const rows = await CameraModel.find({ camera_code: { $regex: /^CAM\d+$/ } }, { camera_code: 1, camera_name: 1 }).lean();
    rows.sort((a: any, b: any) => parseInt(a.camera_code.slice(3), 10) - parseInt(b.camera_code.slice(3), 10));

    const doi: { camera_id: string; camera_name: string; from: string; to: string }[] = [];
    for (let i = 0; i < rows.length; i++) {
      const c: any = rows[i];
      const to = `CAM${String(i + 1).padStart(3, "0")}`;
      if (c.camera_code === to) continue;
      await CameraModel.collection.updateOne({ _id: c._id }, { $set: { camera_code: to, updated_at: new Date() } });
      await VideoModel.collection.updateMany({ "camera.camera_id": c._id }, { $set: { "camera.camera_code": to } });
      doi.push({ camera_id: String(c._id), camera_name: `${to} - ${c.camera_name}`, from: c.camera_code, to });
    }
    if (!doi.length) return doi;

    console.log(`Dồn mã camera: ${doi.map((d) => `${d.from}→${d.to}`).join(", ")}`);
    try {
      await fetch(`${AI_SERVER_URL}/cameras/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cameras: doi }),
      });
    } catch (error) {
      // Máy AI tắt thì lần bật camera sau tự lấy mã mới từ CSDL.
      console.error("Không báo được mã camera mới cho AI Server:", error);
    }
    return doi;
  };

  startCamera = async (camera_id: string, connection_string: string) => {
    // AI Server cần biết camera này có phải camera chính không: chỉ camera chính
    // mới phát tiếng chào và mới ghi vào khoá xem trực tiếp mặc định.
    const cam = await this.cameraRepository.findById(camera_id).catch(() => null);
    // Trình duyệt KHÔNG còn nhận connection_string (có mật khẩu camera) từ 11/12/2026
    // — backend gỡ nó khỏi mọi phản hồi cho người không phải quản trị và khỏi các
    // đường công khai. Nên lấy từ CSDL theo camera_id; chỉ dùng giá trị gửi lên khi
    // CSDL không có (camera thử nghiệm chưa lưu).
    connection_string = cam?.connection_string || connection_string;
    let res: Response;

    // Tách 2 trường hợp: KHÔNG gọi được AI Server, và AI Server trả lỗi có lý do.
    // Gộp chung như trước sẽ luôn báo "kiểm tra lại Uvicorn" kể cả khi Uvicorn
    // vẫn chạy bình thường mà chỉ là mở camera thất bại (vd. macOS chưa cấp quyền).
    try {
      res = await fetch(`${AI_SERVER_URL}/start`, {
        method: 'POST',
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          camera_id: camera_id,
          connection_string: connection_string,
          is_main: Boolean(cam?.is_main),
          camera_name: cam ? `${cam.camera_code} - ${cam.camera_name}` : undefined,
        })
      });
    } catch (error) {
      console.error("Lỗi startCamera (không gọi được AI Server):", error);
      throw new UnprocessableEntityError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }

    if (!res.ok) {
      let detail = `AI Server trả về mã ${res.status}`;
      try {
        const body: any = await res.json();
        if (body?.detail) detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      } catch {
        /* body không phải JSON — giữ thông báo mặc định */
      }
      console.error("Lỗi startCamera (AI Server từ chối):", detail);
      throw new UnprocessableEntityError(detail);
    }

    return await res.json();
  };
  
  /**
   * Danh sách camera kèm tình trạng kết nối hiện tại.
   * Dùng cho chấm xanh/đỏ ở ô chọn camera trang Watch Stream.
   * AI Server kiểm tra song song và tự bỏ qua camera đang quay.
   */
  getCameraHealth = async (probe = true) => {
    const cameras = await this.getCameraDropdown();

    let results: Record<string, { online: boolean; message?: string; reason?: string }> = {};
    try {
      const res = await fetch(`${AI_SERVER_URL}/check_cameras`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cameras: cameras.map((c) => ({ camera_id: String(c._id), connection_string: c.connection_string })),
          probe,
        }),
      });
      if (res.ok) {
        const body: any = await res.json();
        results = body?.results ?? {};
      }
    } catch (error) {
      // AI Server không chạy -> không kết luận được, coi như chưa rõ tình trạng.
      // Không ném lỗi: ô chọn camera vẫn phải dùng được để chọn và bấm Start.
      console.error("Lỗi getCameraHealth (không gọi được AI Server):", error);
    }

    return cameras.map((c) => {
      const hit = results[String(c._id)];
      return {
        ...c,
        online: hit ? Boolean(hit.online) : null, // null = chưa xác định được
        status_message: hit?.message ?? "",
        status_reason: hit?.reason ?? "unknown",
      };
    });
  };

  /** Đọc trạng thái công tắc mô hình AI từ AI Server. */
  getAiFeatures = async () => {
    let res: Response;
    try {
      res = await fetch(`${AI_SERVER_URL}/features`);
    } catch (error) {
      console.error("Lỗi getAiFeatures (không gọi được AI Server):", error);
      throw new UnprocessableEntityError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
    if (!res.ok) throw new UnprocessableEntityError(`AI Server trả về mã ${res.status}`);
    return await res.json();
  };

  /** Bật/tắt từng phần mô hình AI ngay khi camera đang chạy. */
  setAiFeatures = async (features: Record<string, unknown>) => {
    // Phân tích hành vi đã dừng theo phạm vi được duyệt (KPI 2) và bị khoá ở máy AI
    // (modules/multi_task/config.py). Chặn luôn ở đây để lỗi rõ ràng là 403, không
    // phải 422 "AI Server trả về mã ...".
    if (features && features.action === true) {
      throw new ForbiddenError("Phân tích hành vi đã dừng theo phạm vi được duyệt và không bật lại được.");
    }
    let res: Response;
    try {
      res = await fetch(`${AI_SERVER_URL}/features`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(features ?? {}),
      });
    } catch (error) {
      console.error("Lỗi setAiFeatures (không gọi được AI Server):", error);
      throw new UnprocessableEntityError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
    if (!res.ok) {
      let detail = `AI Server trả về mã ${res.status}`;
      try {
        const body: any = await res.json();
        if (body?.detail) detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      } catch {
        /* body không phải JSON */
      }
      throw new UnprocessableEntityError(detail);
    }
    return await res.json();
  };

  /**
   * Các câu chào bằng giọng nói vừa phát sinh.
   * `after` bỏ trống -> AI Server chỉ trả về id hiện tại (dùng để lấy mốc lúc mở trang).
   */
  getGreetings = async (after?: number, limit = 10) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (after !== undefined && Number.isFinite(after)) params.set("after", String(after));

    try {
      const res = await fetch(`${AI_SERVER_URL}/greetings?${params.toString()}`);
      if (!res.ok) throw new Error(`AI Server trả về mã ${res.status}`);
      return await res.json();
    } catch (error) {
      // AI Server chưa chạy thì trang Watch Stream vẫn phải dùng được bình thường —
      // chỉ là không có câu chào nào. Không ném lỗi để khỏi làm hỏng vòng hỏi định kỳ.
      console.error("Lỗi getGreetings (không gọi được AI Server):", error);
      return { status: "unavailable", last_id: after ?? 0, greetings: [] };
    }
  };

  /** Thời gian chờ trước khi chào lại cùng một người (giây). */
  getGreetingSettings = async () => {
    try {
      const res = await fetch(`${AI_SERVER_URL}/greetings/settings`);
      if (!res.ok) throw new Error(`AI Server trả về mã ${res.status}`);
      return await res.json();
    } catch (error) {
      // Giống getGreetings: AI Server chưa lên thì trang vẫn phải mở được, chỉ là
      // ô chỉnh thời gian tạm thời không có số để hiện.
      console.error("Lỗi getGreetingSettings (không gọi được AI Server):", error);
      return { status: "unavailable" };
    }
  };

  updateGreetingSettings = async (body: any) => {
    let res: Response;
    try {
      res = await fetch(`${AI_SERVER_URL}/greetings/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
    } catch (error) {
      console.error("Lỗi updateGreetingSettings (không gọi được AI Server):", error);
      throw new UnprocessableEntityError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
    if (!res.ok) {
      const chi_tiet = await res.text().catch(() => "");
      throw new UnprocessableEntityError(`AI Server từ chối: ${chi_tiet || res.status}`);
    }
    return await res.json();
  };

  /** Tải file WAV của một câu chào từ AI Server về cho trình duyệt. */
  getGreetingAudio = async (token: string) => {
    let res: Response;
    try {
      res = await fetch(`${AI_SERVER_URL}/greetings/audio/${encodeURIComponent(token)}`);
    } catch (error) {
      console.error("Lỗi getGreetingAudio (không gọi được AI Server):", error);
      throw new UnprocessableEntityError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
    if (!res.ok) throw new NotFoundError("Không tìm thấy file âm thanh của câu chào.");
    return Buffer.from(await res.arrayBuffer());
  };

  /** Phát thử một câu chào (không cần đứng trước camera). */
  testGreeting = async (full_name?: string, lang?: string) => {
    let res: Response;
    try {
      res = await fetch(`${AI_SERVER_URL}/greetings/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: full_name ?? null, lang: lang ?? null }),
      });
    } catch (error) {
      console.error("Lỗi testGreeting (không gọi được AI Server):", error);
      throw new UnprocessableEntityError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
    if (!res.ok) throw new UnprocessableEntityError(`AI Server trả về mã ${res.status}`);
    return await res.json();
  };

  stopCamera = async (camera_id?: string) => {
    try {
      // Bỏ trống camera_id = dừng hết, giữ đúng hành vi cũ. Có camera_id thì chỉ
      // dừng camera đó, vì giờ nhiều camera chạy song song.
      const res = await fetch(`${AI_SERVER_URL}/stop`, {
        method: 'POST',
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(camera_id ? { camera_id } : {}),
      });
      
      if (!res.ok) throw new Error(`AI Server responded with status: ${res.status}`);
      return await res.json();

    } catch (error) {
      console.error("Lỗi stopCamera (AI Server):", error);
      throw new UnprocessableEntityError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
  };

  checkConnection = async (url: string) => {
    try {
      const res = await fetch(`${AI_SERVER_URL}/check_connection?url=${encodeURIComponent(url)}`, { method: 'GET' });
      
      if (!res.ok) throw new Error(`AI Server responded with status: ${res.status}`);
      return await res.json();

    } catch (error) {
      console.error("Lỗi checkConnection (AI Server):", error);
      throw new UnprocessableEntityError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
  };

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "cameras") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.cameraRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.cameraRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.cameraRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.cameraRepository.aggregate([
          ...parsed.pipeline,
          { $count: "count" },
        ]);
        total = countObj?.count || 0;
      }
    } catch (exp) {
      console.error(exp);
      return { total, data };
    } finally {
      return { total, data };
    }
  };
}

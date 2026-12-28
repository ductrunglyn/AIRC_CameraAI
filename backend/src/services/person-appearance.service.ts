import { ObjectId } from "bson";
import { v4 as uuidv4 } from "uuid";
import NotFoundError from "../errors/not-found.error";
import { VideoRepository } from "../repositories/video.repository";
import { PersonModel } from "../models/person.model";
import { AbnormalSettingModel } from "../models/abnormal-setting.model";
import ConflictError from "../errors/conflict.error";
import { VideoModel } from "../models/video.model";
import { CameraModel } from "../models/camera.model";
import { LocationModel } from "../models/location.model";
import { CreateVideoSchema, UpdateVideoMetadataSchema } from "../validation/video.validation";
import { z } from "zod";
import { Types } from "mongoose";
import BadRequestError from "../errors/bad-request.error";
import { PersonAppearanceRepository } from "../repositories/person-appearance.repository";
import { CreatePersonAppearanceSchema, UpdatePersonAppearanceSchema } from "../validation/person-appearance.validation";
import { IAppearance, IBehaviorInPersonAppearance } from "../interfaces/person-appearance.interface";
import { SeverityModel } from "../models/severity.model";
import { BehaviorModel } from "../models/behavior.model";
import { ISeverity } from "../interfaces/severity.interface";
import { PersonAppearanceModel } from "../models/person-appearance.model";
import { IBehavior } from "../interfaces/behavior.interface";

const SQLParser = require("@synatic/noql");

// Mã của các bản ghi GIỮ CHỖ: lượt nào không nhận ra ai thì person_id trỏ về đây.
const UNKNOWN_CODES = ["UNKNOWN", "GUEST"];
// Nhãn người lạ do máy AI gán theo khuôn mặt (modules/multi_task/stranger_registry.py).
const STRANGER_LABEL = /^Stranger [0-9]+$/;
// Múi giờ dùng để chia NGÀY khi gom lịch sử theo người. Lưu trong CSDL là UTC,
// mà 0h–7h sáng giờ Việt Nam vẫn là "hôm qua" theo UTC.
const APP_TZ = process.env.APP_TIMEZONE || "Asia/Ho_Chi_Minh";
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayOf = (field: string) => ({ $dateToString: { format: "%Y-%m-%d", date: field, timezone: APP_TZ } });
const idsOf = (xs: any[]) =>
  [...new Set(xs.filter(Boolean).map(String))].filter((x) => Types.ObjectId.isValid(x)).map((x) => new Types.ObjectId(x));

export class PersonAppearanceService {
  private readonly personAppearanceRepository: PersonAppearanceRepository;

  constructor() {
      this.personAppearanceRepository = new PersonAppearanceRepository();
  }

  /** Bản ghi giữ chỗ "Unknown"/"Guest": mọi lượt người lạ đều trỏ person_id về đây. */
  private placeholderIds = async (): Promise<Types.ObjectId[]> =>
      PersonModel.find({ person_code: { $in: UNKNOWN_CODES } }).distinct("_id");

  /** Dựng bộ lọc dùng chung cho danh sách phẳng, danh sách đã gom, và phần mở rộng
   *  của một nhóm. Các điều kiện ghép bằng $and để person_id của bộ lọc "Người"
   *  không đè lên person_id của "loại" hay của "nhóm". */
  private buildFilter = async (filterParams: any, placeholders: Types.ObjectId[]) => {
      const and: any[] = [];

      if (filterParams.video_id) {
          // Nhận cả mã video người dùng nhìn thấy (VID-…, như ở trang Danh sách
          // video) lẫn _id nội bộ. Trước đây chỉ nhận _id, mà _id không hiện ở
          // đâu cho người dùng chép cả.
          const q = String(filterParams.video_id).trim();
          if (Types.ObjectId.isValid(q) && q.length === 24) {
              and.push({ video_id: new Types.ObjectId(q) });
          } else {
              const esc = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const ids = await VideoModel.find({ video_code: { $regex: esc, $options: "i" } }).distinct("_id");
              and.push({ video_id: { $in: ids } });
          }
      }

      if (filterParams.person_id && Types.ObjectId.isValid(String(filterParams.person_id))) {
          and.push({ person_id: new Types.ObjectId(String(filterParams.person_id)) });
      }

      // Loại: chỉ người quen / chỉ người lạ.
      if (filterParams.kind === "known") and.push({ person_id: { $nin: placeholders } });
      if (filterParams.kind === "stranger") and.push({ person_id: { $in: placeholders } });

      // Lọc theo NGÀY (YYYY-MM-DD, theo giờ Việt Nam).
      if (filterParams.day && DAY_RE.test(String(filterParams.day))) {
          and.push({ $expr: { $eq: [dayOf("$appearances.start_time"), String(filterParams.day)] } });
      }

      // Một nhóm của danh sách đã gom (xem groupKeyExpr): "<người>|<ngày>", trong
      // đó <người> là "p:<person_id>", "s:Stranger 12", hoặc "u:" = người lạ
      // không có nhãn theo vết; <ngày> là YYYY-MM-DD.
      if (filterParams.group) {
          const [g, day] = String(filterParams.group).split("|");
          if (day !== undefined) {
              and.push(DAY_RE.test(day) ? { $expr: { $eq: [dayOf("$appearances.start_time"), day] } } : { _id: null });
          }
          if (g.startsWith("p:") && Types.ObjectId.isValid(g.slice(2))) {
              and.push({ person_id: new Types.ObjectId(g.slice(2)) });
          } else if (g.startsWith("s:")) {
              and.push({ person_id: { $in: placeholders }, display_name: g.slice(2) });
          } else if (g === "u:") {
              and.push({ person_id: { $in: placeholders }, display_name: { $not: STRANGER_LABEL } });
          } else {
              and.push({ _id: null }); // khoá nhóm lạ -> không khớp gì
          }
      }

      return and.length ? { $and: and } : {};
  };

  /** Thông tin NGƯỜI, VIDEO và CAMERA lấy từ bản ghi HIỆN TẠI, không lấy bản chụp
   *  lưu kèm từng lượt.
   *
   *  Mỗi lượt xuất hiện lưu sẵn một bản chụp {mã, tên, chức vụ} của người đó lúc
   *  được nhận ra. Hiển thị thẳng bản chụp thì sửa chức vụ của Pham Van Son thành
   *  Giám đốc xong, lịch sử vẫn hiện "--" — lỗi người dùng báo ngày 30/9/2026.
   *  Nay tra theo person_id; bản chụp chỉ còn là dự phòng khi hồ sơ đã bị xoá.
   *
   *  Kèm theo đường dẫn VIDEO để trang hiện nút "Xem video" thay cho mã _id cắt
   *  ngắn — mã đó không khớp với mã video ở trang Danh sách video. */
  private enrichRows = async (rows: any[]) => {
      const [peopleNow, videosNow] = await Promise.all([
        PersonModel.find({ _id: { $in: idsOf(rows.map((r) => r.person_id)) } })
          .select("person_code full_name position_id latest_image_version")
          .populate("position_id", "position_code position_name")
          .lean(),
        VideoModel.find({ _id: { $in: idsOf(rows.map((r) => r.video_id)) } })
          .select("video_code video_url start_time end_time camera")
          .lean(),
      ]);
      const personById = new Map(peopleNow.map((p: any) => [String(p._id), p]));
      const videoById = new Map(videosNow.map((v: any) => [String(v._id), v]));
      const cameraOf = await this.liveCameras(videosNow);

      return rows.map((plain: any) => {
        const snap = plain.person_info || {};
        const live: any = personById.get(String(plain.person_id));
        const position: any = live ? live.position_id : null;
        const hasPosition = position && typeof position === "object" && position.position_name;

        const video: any = videoById.get(String(plain.video_id));
        // Người này xuất hiện ở giây thứ mấy của video — để mở video đúng đoạn đó.
        let offset_seconds = 0;
        const vStart = video?.start_time ? new Date(video.start_time).getTime() : NaN;
        const aStart = plain.appearances?.start_time ? new Date(plain.appearances.start_time).getTime() : NaN;
        if (!isNaN(vStart) && !isNaN(aStart) && aStart > vStart) offset_seconds = Math.floor((aStart - vStart) / 1000);

        // Thời lượng QUAY THẬT (theo đồng hồ) của video. Video ghi trước 30/9/2026 phát
        // nhanh hơn thật (khai 10 khung/giây mà chỉ quay được 6–7), nên giây thứ N
        // theo đồng hồ không phải giây thứ N trong file — trình duyệt quy đổi theo
        // tỉ lệ độ dài file / thời lượng này.
        const vEnd = video?.end_time ? new Date(video.end_time).getTime() : NaN;
        const duration_seconds = !isNaN(vStart) && !isNaN(vEnd) && vEnd > vStart ? (vEnd - vStart) / 1000 : null;

        return {
          ...plain,
          person_info: {
            ...snap,
            person_code: live?.person_code ?? snap.person_code,
            full_name: live?.full_name ?? snap.full_name,
            latest_image_version: live?.latest_image_version ?? snap.latest_image_version,
            position_id: hasPosition ? position._id : null,
            // Rỗng khi chưa gán chức vụ — giao diện tự hiện chữ ngắn đã dịch.
            // Trước đây là cả câu "Position does not exist or has been deleted."
            position_display: hasPosition ? `${position.position_code} - ${position.position_name}` : "",
          },
          video: video
            ? { video_code: video.video_code, video_url: video.video_url || null, offset_seconds, duration_seconds }
            : null,
          camera: video ? cameraOf(video) : null,
        };
      });
  };

  /** Tên camera/địa điểm HIỆN TẠI của các video (đổi tên LOC002 thành HUB thì
   *  hiện HUB). Trả về hàm tra cứu theo video; video không còn camera thì dùng
   *  bản chụp lưu trong video. */
  private liveCameras = async (videos: any[]) => {
      const [camerasNow, locationsNow] = await Promise.all([
        CameraModel.find({ _id: { $in: idsOf(videos.map((v) => v.camera?.camera_id)) } })
          .select("camera_code camera_name").lean(),
        LocationModel.find({ _id: { $in: idsOf(videos.map((v) => v.camera?.location?.location_id)) } })
          .select("location_code location_name").lean(),
      ]);
      const cameraById = new Map(camerasNow.map((c: any) => [String(c._id), c]));
      const locationById = new Map(locationsNow.map((l: any) => [String(l._id), l]));
      return (video: any) => {
        const snap = video?.camera || {};
        const cam: any = cameraById.get(String(snap.camera_id)) || {};
        const loc: any = locationById.get(String(snap.location?.location_id)) || {};
        return {
          camera_id: snap.camera_id ?? null,
          camera_code: cam.camera_code ?? snap.camera_code ?? null,
          camera_name: cam.camera_name ?? snap.camera_name ?? null,
          location_name: loc.location_name ?? snap.location?.location_name ?? null,
        };
      };
  };

  listAllPersonAppearances = async (filterParams: any, page: number, limit: number) => {
      const placeholders = await this.placeholderIds();
      const filter = await this.buildFilter(filterParams, placeholders);

      const total = await this.personAppearanceRepository.count(filter);
      // Trong MỘT nhóm (phần mở rộng của danh sách đã gom) xếp theo lúc xuất hiện:
      // bản ghi được tạo lúc đoạn video tải lên xong, nên thứ tự tạo không phải
      // thứ tự thời gian.
      const personAppearances = filterParams.group
        ? await PersonAppearanceModel.find(filter)
            .sort({ "appearances.start_time": -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean()
        : await this.personAppearanceRepository.findAll(filter, page, limit);
      const rows = personAppearances.map((pa: any) => pa.toObject?.() ?? pa);

      return { total, personAppearances: await this.enrichRows(rows) };
  };

  /** Lịch sử xuất hiện GOM THEO NGƯỜI VÀ NGÀY: mỗi người một dòng cho MỖI NGÀY họ
   *  xuất hiện — người quen theo hồ sơ, người lạ theo nhãn "Stranger N" mà máy AI
   *  gán theo khuôn mặt.
   *
   *  Theo ngày chứ không gộp mọi ngày (người dùng yêu cầu 1/10/2026): xem lịch sử
   *  là để biết hôm đó ai đã đến, mấy lượt, lúc nào. Gộp nhiều ngày thì một người
   *  đến ba hôm chỉ còn một dòng với "lần gần nhất", mất hẳn chuyện họ đã đến hôm
   *  nào. Nhãn người lạ vẫn giữ nguyên giữa các ngày, nên vẫn nhận ra người quay lại.
   *
   *  Trước đây mỗi LƯỢT xuất hiện là một dòng, nên một nhân viên trực gian hàng
   *  đứng trước camera cả ngày chiếm 168 dòng — người dùng phàn nàn ngày 1/10/2026
   *  là danh sách toàn người lạ. Chi tiết từng lượt nằm trong phần mở rộng của mỗi
   *  dòng (danh sách phẳng với ?group=<_id>).
   *
   *  Xếp theo lần xuất hiện GẦN NHẤT, mới nhất lên đầu. */
  listPersonGroups = async (filterParams: any, page: number, limit: number) => {
      const placeholders = await this.placeholderIds();
      const filter = await this.buildFilter(filterParams, placeholders);

      const groupKeyExpr = {
        $cond: [
          { $in: ["$person_id", placeholders] },
          {
            $cond: [
              { $regexMatch: { input: { $ifNull: ["$display_name", ""] }, regex: STRANGER_LABEL.source } },
              { $concat: ["s:", "$display_name"] },
              "u:",
            ],
          },
          { $concat: ["p:", { $toString: "$person_id" }] },
        ],
      };
      const keyWithDay = { $concat: [groupKeyExpr, "|", dayOf("$appearances.start_time")] };

      const [res] = await PersonAppearanceModel.aggregate([
        { $match: filter },
        {
          $project: {
            _key: keyWithDay,
            day: dayOf("$appearances.start_time"),
            person_id: 1,
            display_name: 1,
            "person_info.full_name": 1,
            video_id: 1,
            start: "$appearances.start_time",
            behaviors: { $ifNull: ["$appearances.behaviors", []] },
            face: { $arrayElemAt: [{ $ifNull: ["$face_image_urls", []] }, 0] },
            dur: {
              $max: [0, { $ifNull: [{ $subtract: ["$appearances.end_time", "$appearances.start_time"] }, 0] }],
            },
          },
        },
        { $sort: { start: -1, _id: -1 } },
        {
          $group: {
            _id: "$_key",
            count: { $sum: 1 },
            day: { $first: "$day" },
            last_seen: { $max: "$start" },
            first_seen: { $min: "$start" },
            total_ms: { $sum: "$dur" },
            person_id: { $first: "$person_id" },
            display_name: { $first: "$display_name" },
            snap_name: { $first: "$person_info.full_name" },
            faces: { $push: "$face" },
            video_ids: { $addToSet: "$video_id" },
            behaviors: { $push: "$behaviors" },
          },
        },
        // Ngày mới nhất lên đầu; trong một ngày, người vừa thấy gần nhất lên đầu.
        { $sort: { day: -1, last_seen: -1, _id: 1 } },
        {
          $facet: {
            total: [{ $count: "n" }],
            items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
            // Mỗi ngày bao nhiêu người, bao nhiêu lượt — cho dòng tiêu đề ngày.
            days: [{ $group: { _id: "$day", people: { $sum: 1 }, appearances: { $sum: "$count" } } }],
          },
        },
      ]);
      const total = res?.total?.[0]?.n ?? 0;
      const items: any[] = res?.items ?? [];
      const pageDays = new Set(items.map((g) => g.day));
      const days = (res?.days ?? [])
        .filter((d: any) => pageDays.has(d._id))
        .map((d: any) => ({ day: d._id, people: d.people, appearances: d.appearances }));

      const [peopleNow, videosNow] = await Promise.all([
        PersonModel.find({ _id: { $in: idsOf(items.filter((g) => g._id.startsWith("p:")).map((g) => g.person_id)) } })
          .select("person_code full_name position_id")
          .populate("position_id", "position_code position_name")
          .lean(),
        VideoModel.find({ _id: { $in: idsOf(items.flatMap((g) => g.video_ids)) } }).select("camera").lean(),
      ]);
      const personById = new Map(peopleNow.map((p: any) => [String(p._id), p]));
      const videoById = new Map(videosNow.map((v: any) => [String(v._id), v]));
      const cameraOf = await this.liveCameras(videosNow);

      const groups = items.map((g) => {
        const who = String(g._id).split("|")[0];
        const known = who.startsWith("p:");
        const person: any = known ? personById.get(String(g.person_id)) : null;
        const position: any = person?.position_id;
        const hasPosition = position && typeof position === "object" && position.position_name;

        // Các camera đã thấy người này, không trùng.
        const cams = new Map<string, any>();
        for (const vid of g.video_ids) {
          const v = videoById.get(String(vid));
          if (!v) continue;
          const c = cameraOf(v);
          const k = String(c.camera_id ?? c.camera_code);
          if (!cams.has(k)) cams.set(k, c);
        }

        // Hành vi, không trùng; giữ mức nghiêm trọng CAO NHẤT từng gặp.
        const beh = new Map<string, any>();
        for (const list of g.behaviors) {
          for (const b of list || []) {
            const name = b?.behavior_name;
            if (!name) continue;
            const level = b?.severity?.level ?? 0;
            const prev = beh.get(name);
            if (!prev || level > prev.level) beh.set(name, { behavior_name: name, level });
          }
        }

        return {
          _id: g._id,
          kind: known ? "known" : who === "u:" ? "unlabeled" : "stranger",
          day: g.day,
          person_id: known ? g.person_id : null,
          // Hồ sơ đã bị xoá thì lấy tên trong bản chụp, không để trống.
          display_name: known ? person?.full_name ?? g.display_name ?? g.snap_name ?? null : who === "u:" ? null : who.slice(2),
          person_code: person?.person_code ?? null,
          position_display: hasPosition ? `${position.position_code} - ${position.position_name}` : "",
          count: g.count,
          first_seen: g.first_seen,
          last_seen: g.last_seen,
          total_seconds: Math.round(g.total_ms / 1000),
          // Vài khuôn mặt GẦN NHẤT — đủ để nhận ra người, không kéo cả trăm ảnh.
          faces: (g.faces as (string | null)[]).filter(Boolean).slice(0, 4),
          face_count: (g.faces as (string | null)[]).filter(Boolean).length,
          cameras: [...cams.values()],
          behaviors: [...beh.values()],
        };
      });

      return { total, groups, days };
  };

  /** Máy AI báo: nhãn người lạ A đã được GỘP vào nhãn B (cùng một người), hoặc
   *  được CHUYỂN sang người quen vừa ghi danh. Đổi lại các bản ghi đã lưu.
   *
   *  Làm lần lượt đúng thứ tự gửi lên: A→B rồi B→C phải ra C. */
  /**
   * Tính lại "Người trong video" (videos.person_ids) từ CHÍNH lịch sử xuất hiện.
   *
   * person_ids được ghi một lần lúc tải video lên. Lịch sử đổi tên sau đó (người lạ
   * thành Người cũ, gom về nhân sự khi nhận diện lại) thì cột "Người trong video" ở
   * Danh sách video vẫn giữ người lạ cũ — lỗi người dùng báo ngày 2/10/2026.
   * Trang Danh sách video cũng tự tính person_ids theo đúng cách này khi sửa tay.
   * Video không còn lượt xuất hiện nào thì để nguyên.
   */
  capNhatNguoiTrongVideo = async (videoIds?: any[]) => {
      const match: any = videoIds ? { video_id: { $in: videoIds.map((v) => new Types.ObjectId(String(v))) } } : {};
      const nhom = await PersonAppearanceModel.aggregate([
        { $match: match },
        { $group: { _id: "$video_id", ids: { $addToSet: "$person_id" } } },
      ]);
      let doi = 0;
      for (const g of nhom) {
        if (!g._id) continue;
        const r = await VideoModel.updateOne({ _id: g._id }, { $set: { person_ids: g.ids.filter(Boolean) } });
        doi += r.modifiedCount;
      }
      return { videos: nhom.length, updated: doi };
  };

  syncStrangers = async (changes: { from: string; to: string; kind: "merge" | "promote" }[]) => {
      const placeholders = await this.placeholderIds();
      const results: any[] = [];
      for (const c of changes) {
        const where = { person_id: { $in: placeholders }, display_name: c.from };
        const videoCuaNhan = c.kind === "promote" ? await PersonAppearanceModel.distinct("video_id", where) : [];
        if (c.kind === "merge") {
          const r = await PersonAppearanceModel.updateMany(where, { $set: { display_name: c.to } });
          results.push({ ...c, updated: r.modifiedCount });
          continue;
        }
        const person: any = await PersonModel.findOne({ full_name: c.to, _id: { $nin: placeholders } }).lean();
        if (!person) {
          // Có trong kho khuôn mặt mà không còn trong CSDL: để nguyên là người lạ.
          results.push({ ...c, updated: 0, skipped: "person not found" });
          continue;
        }
        const r = await PersonAppearanceModel.updateMany(where, {
          $set: {
            person_id: person._id,
            display_name: person.full_name,
            person_info: {
              person_code: person.person_code,
              full_name: person.full_name,
              position_id: person.position_id ?? null,
              latest_image_version: person.latest_image_version,
              person_last_update_at: person.updated_at,
            },
          },
        });
        if (videoCuaNhan.length) await this.capNhatNguoiTrongVideo(videoCuaNhan);
        results.push({ ...c, updated: r.modifiedCount });
      }
      return results;
  };

  /** Đổi từng LƯỢT (theo _id) sang một người đã biết — kết quả rà soát video. */
  doiLuotSangNguoi = async (ids: string[], fullName: string) => {
      const placeholders = await this.placeholderIds();
      const person: any = await PersonModel.findOne({ full_name: fullName, _id: { $nin: placeholders } }).lean();
      if (!person || !ids.length) return 0;
      const where = { _id: { $in: ids.map((i) => new Types.ObjectId(i)) }, person_id: { $in: placeholders } };
      const videos = await PersonAppearanceModel.distinct("video_id", where);
      const r = await PersonAppearanceModel.updateMany(where, {
        $set: {
          person_id: person._id,
          display_name: person.full_name,
          person_info: {
            person_code: person.person_code,
            full_name: person.full_name,
            position_id: person.position_id ?? null,
            latest_image_version: person.latest_image_version,
            person_last_update_at: person.updated_at,
          },
        },
      });
      if (videos.length) await this.capNhatNguoiTrongVideo(videos);
      return r.modifiedCount;
  };

  getPersonAppearanceById = async (id: string) => {
      const personAppearance = await this.personAppearanceRepository.findById(id);

      return { personAppearance };
  };

  createPersonAppearance = async (userId: any, personAppearanceData: z.infer<typeof CreatePersonAppearanceSchema>) => {

    const { video_id, person_id, capture_image_url, face_image_urls, display_name, appearances, video_scanned_at } = personAppearanceData;

    const rawPersonInfo = person_id ? await PersonModel.findById(person_id) : undefined;

    const person_info = rawPersonInfo ? {
      person_code: rawPersonInfo.person_code,
      full_name: rawPersonInfo.full_name,
      position_id: rawPersonInfo.position_id,
      latest_image_version: rawPersonInfo.latest_image_version,
      person_last_update_at: rawPersonInfo.updated_at,
    } : undefined;

    const video = await VideoModel.findById(video_id).lean();
    if (!video) throw new Error("Invalid video_id");

    const location_id = video.camera.location?.location_id;

    let convertedAppearances: IAppearance = {} as IAppearance;

    // Kiểm tra appearances tồn tại và có đủ thông tin bắt buộc
    if (!appearances || !appearances.start_time || !appearances.end_time) {
      throw new Error("appearances with start_time and end_time are required");
    }

    const enrichedBehaviors: IBehaviorInPersonAppearance[] = [];

    // Xử lý behaviors nếu có
    for (const behavior_id of appearances.behaviors || []) {
      if (!behavior_id) continue;

      const behavior = await BehaviorModel.findById(behavior_id).lean();
      if (!behavior) continue;

      const abnormalSetting = await AbnormalSettingModel.findOne({
        behavior_id: behavior_id,
        location_id: location_id,
      }).lean();

      let severityDetail;

      if (abnormalSetting?.severity_id) {
        severityDetail = await SeverityModel.findById(abnormalSetting.severity_id).lean();
      } else {
        severityDetail = await SeverityModel.findOne({ level: 0 }).lean();
      }

      enrichedBehaviors.push({
        behavior_id: behavior._id,
        behavior_code: behavior.behavior_code,
        behavior_name: behavior.behavior_name,
        behavior_last_update_at: behavior.updated_at,
        severity: severityDetail
          ? {
              severity_id: severityDetail._id,
              severity_code: severityDetail.severity_code,
              severity_name: severityDetail.severity_name,
              level: severityDetail.level,
              severity_last_update_at: severityDetail.updated_at,
            }
          : undefined,
      });
    }

    // Gán trực tiếp object appearance
    convertedAppearances = {
      start_time: new Date(appearances.start_time),
      end_time: new Date(appearances.end_time),
      behaviors: enrichedBehaviors,
    };

    return await this.personAppearanceRepository.create({
        video_id: new Types.ObjectId(video_id),
        person_id: new Types.ObjectId(person_id),
        capture_image_url: capture_image_url,
        face_image_urls: face_image_urls ?? [],
        display_name: display_name ?? null,
        video_scanned_at: video_scanned_at ? new Date(video_scanned_at) : null,
        person_info: person_info,
        appearances: convertedAppearances,
        created_by: userId,
    });
  };

  createManyPersonAppearances = async (userId: any, dataArray: any) => {
      const results = [];
  
      for (const data of dataArray) {
        try {
          const result = await this.createPersonAppearance(userId, data);
          results.push(result);
        } catch (error) {
          console.error('❌ Error saving appearance for:', data.person_info?.full_name, error);
        }
      }
  
      return results;
    }

  updatePersonAppearance = async (userId: any, id: string, personAppearanceData: z.infer<typeof UpdatePersonAppearanceSchema>) => {
    const updateData: any = {};
    
    if (personAppearanceData.person_id) {
      const rawPersonInfo = await PersonModel.findById(personAppearanceData.person_id);

      const person_info = rawPersonInfo ? {
        person_code: rawPersonInfo.person_code,
        full_name: rawPersonInfo.full_name,
        position_id: rawPersonInfo.position_id,
        latest_image_version: rawPersonInfo.latest_image_version,
        person_last_update_at: rawPersonInfo.updated_at,
      } : undefined;

      updateData.person_info = person_info;
      updateData.person_id = new Types.ObjectId(personAppearanceData.person_id);
    }

    if (personAppearanceData.capture_image_url) {
      updateData.capture_image_url = personAppearanceData.capture_image_url;
    }

    if (personAppearanceData.appearances) {
      const currentPersonAppearance = await this.personAppearanceRepository.findById(id);
      if (!currentPersonAppearance) throw new Error("Person appearance not found");

      const video = await VideoModel.findById(personAppearanceData.video_id).lean();
      if (!video) throw new Error("Invalid video_id");

      const location_id = video.camera.location?.location_id;

      // Lấy appearance hiện tại
      const currentAppearance = currentPersonAppearance.appearances as IAppearance;

      // Khởi tạo với giá trị hiện tại
      const updatedAppearance: IAppearance = {
        start_time: currentAppearance?.start_time,
        end_time: currentAppearance?.end_time,
        behaviors: currentAppearance?.behaviors || []
      };

      // Cập nhật start_time nếu có
      if (personAppearanceData.appearances.start_time !== undefined) {
        updatedAppearance.start_time = new Date(personAppearanceData.appearances.start_time);
      }

      // Cập nhật end_time nếu có
      if (personAppearanceData.appearances.end_time !== undefined) {
        updatedAppearance.end_time = new Date(personAppearanceData.appearances.end_time);
      }

      // Cập nhật behaviors nếu có
      if (personAppearanceData.appearances.behaviors !== undefined && Array.isArray(personAppearanceData.appearances.behaviors)) {
        const enrichedBehaviors: IBehaviorInPersonAppearance[] = [];

        for (const behavior_id of personAppearanceData.appearances.behaviors) {
          if (!behavior_id) continue;
      
          const behavior = await BehaviorModel.findById(behavior_id).lean();
          if (!behavior) continue;
      
          const abnormalSetting = await AbnormalSettingModel.findOne({
            behavior_id: behavior_id,
            location_id: location_id,
          }).lean();

          let severityDetail;

          if (abnormalSetting?.severity_id) {
            severityDetail = await SeverityModel.findById(abnormalSetting.severity_id).lean();
          } else {
            severityDetail = await SeverityModel.findOne({ level: 0 }).lean();
          }
      
          enrichedBehaviors.push({
            behavior_id: behavior._id,
            behavior_code: behavior.behavior_code,
            behavior_name: behavior.behavior_name,
            behavior_last_update_at: behavior.updated_at,
            severity: severityDetail
              ? {
                  severity_id: severityDetail._id,
                  severity_code: severityDetail.severity_code,
                  severity_name: severityDetail.severity_name,
                  level: severityDetail.level,
                  severity_last_update_at: severityDetail.updated_at,
                }
              : undefined,
          });
        }
        
        updatedAppearance.behaviors = enrichedBehaviors;
      }
      
      // Lưu appearance như một object
      updateData.appearances = updatedAppearance;
    }

    return await this.personAppearanceRepository.updateById(id, {
        ...updateData,
        updated_by: userId,
    });
  }

  deletePersonAppearance = async (id: string) => {
    const personAppearance = await this.personAppearanceRepository.findById(id);

      if (!personAppearance) {
        throw new NotFoundError("Person appearance not found");
      }

      return await this.personAppearanceRepository.deleteById(id);
  }

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "person_appearances") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.personAppearanceRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.personAppearanceRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.personAppearanceRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.personAppearanceRepository.aggregate([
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
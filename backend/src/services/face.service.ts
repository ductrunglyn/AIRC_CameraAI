import fs from "fs";
import { Types } from "mongoose";
import cloudinary from "../config/cloudinary.config";
import { PersonModel } from "../models/person.model";
import { ImageModel } from "../models/image.model";
import { ImageService } from "./image.service";
import { FaceStatus } from "../enums/face.enum";
import UnprocessableEntityError from "../errors/unprocessable-entity.error";
import NotFoundError from "../errors/not-found.error";
import { logger } from "../config/logger";

// AI Server giữ model nhận diện và kho đặc trưng; backend chỉ chuyển tiếp.
const AI_SERVER_URL = process.env.AI_SERVER_URL || "http://127.0.0.1:1102";

async function callAi(path: string, init?: RequestInit) {
  let res: Response;
  try {
    res = await fetch(`${AI_SERVER_URL}${path}`, init);
  } catch (error) {
    console.error(`Lỗi gọi AI Server ${path}:`, error);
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
  return res.json();
}

/* ----------------------------------------------------------------------------
 * TÁCH KHUÔN MẶT CHẠY NỀN
 *
 * Trước 29/9/2026, quay xong phải chờ máy chủ tách khuôn mặt xong mới bấm Đóng
 * được — mỗi người cả chục giây tới cả phút, thêm mười người liền là ngồi chờ
 * mười lần. Giờ quay xong là trả lời ngay; việc tách xếp hàng chạy ở đây.
 *
 *   - NỐI TIẾP, từng người một: mười video cùng đổ về mà chạy song song thì
 *     tranh nhau YOLO và CPU với camera đang nhận diện thật.
 *   - Trong lúc chờ/đang tách, người đó ở trạng thái PROCESSING và KHÔNG duyệt
 *     được — ảnh chưa có đủ, duyệt lúc đó là train trên dữ liệu thiếu.
 *   - Hỏng thì trả về đúng trạng thái trước đó và ghi lý do vào face_error, để
 *     trang Huấn luyện khuôn mặt hiện ra cho admin quay lại. Một người đã nằm
 *     trong model mà quay bổ sung hỏng thì vẫn nằm trong model.
 *
 * Hàng đợi nằm trong bộ nhớ. Backend khởi động lại giữa chừng thì việc dở dang
 * mất — khoiPhucTachMatDoDang() lúc khởi động trả những người kẹt về chỗ cũ kèm
 * lời nhắn, thay vì để họ treo mãi ở "đang xử lý".
 * -------------------------------------------------------------------------- */

let hangDoiTachMat: Promise<void> = Promise.resolve();
// personId -> số việc còn trong hàng, và đã có lượt nào thành công chưa.
const viecCuaNguoi = new Map<string, { con: number; thanhCong: boolean }>();

async function vaoHangCho(person: { _id: any; face_status?: string }) {
  const set: any = { face_status: FaceStatus.PROCESSING, face_error: "" };
  // Người đã có việc trong hàng thì trạng thái "trước đó" đã được ghi rồi —
  // ghi lại lúc này sẽ ghi đè bằng chính PROCESSING.
  if (person.face_status !== FaceStatus.PROCESSING) set.face_prev_status = person.face_status || FaceStatus.NONE;
  await PersonModel.updateOne({ _id: person._id }, { $set: set });
}

/** Xếp một việc tách mặt vào hàng. `viec` trả về { video_url } khi xong. */
function xepHangTachMat(personId: string, viec: () => Promise<{ video_url?: string }>) {
  const dem = viecCuaNguoi.get(personId) ?? { con: 0, thanhCong: false };
  dem.con += 1;
  viecCuaNguoi.set(personId, dem);

  // Không bao giờ được để promise này reject: server.ts thoát cả tiến trình khi
  // gặp unhandledRejection.
  hangDoiTachMat = hangDoiTachMat.then(async () => {
    let ketQua: { video_url?: string } | null = null;
    let loi = "";
    try {
      ketQua = await viec();
    } catch (e: any) {
      loi = e?.message || String(e);
    }

    dem.con -= 1;
    if (!loi) dem.thanhCong = true;
    const conViec = dem.con > 0;
    if (!conViec) viecCuaNguoi.delete(personId);

    try {
      const set: any = {};
      if (ketQua?.video_url) set.face_video_url = ketQua.video_url;
      if (loi) {
        logger.warn(`Tách khuôn mặt nền thất bại (person ${personId}): ${loi}`);
        set.face_error = loi;
      } else {
        set.face_error = "";
      }
      if (!conViec) {
        if (dem.thanhCong) {
          set.face_status = FaceStatus.PENDING;
        } else {
          const p = await PersonModel.findById(personId).select("face_prev_status").lean();
          set.face_status = p?.face_prev_status || FaceStatus.NONE;
        }
      }
      await PersonModel.updateOne({ _id: new Types.ObjectId(personId) }, { $set: set });
      if (!conViec && dem.thanhCong && TU_DONG_TRAIN) await tuDongTrain(personId);
    } catch (e: any) {
      logger.error(`Không cập nhật được trạng thái khuôn mặt (person ${personId}): ${e?.message || e}`);
    }
  });

  return { status: "processing", queued: [...viecCuaNguoi.values()].reduce((s, d) => s + d.con, 0) };
}

/**
 * TỰ DUYỆT + TRAIN khi tách mặt thành công (2/10/2026).
 *
 * Trước đây thêm một người phải qua 2 trang, 5 bước: Thêm → Quay → Đóng → sang
 * trang Huấn luyện → tích chọn → Duyệt → Train. Bước duyệt tay không còn thêm
 * được gì: tách mặt đã tự gom mặt theo người và đối chiếu với kho (face_capture
 * .extract_faces) — video lẫn người khác, không rõ ai là người cần thêm, hay mặt
 * thuộc về một người KHÁC đã có, đều bị từ chối trước khi tới đây. Tách xong là
 * train luôn; quay xong vài giây sau camera đã nhận ra người đó.
 *
 * Chỉ áp cho đường QUAY/VIDEO (có tách mặt). Ảnh tải lên không qua bước gom cụm
 * nên vẫn chờ duyệt tay. Tắt bằng FACE_AUTO_TRAIN=false.
 *
 * Train hỏng thì để ở "đã duyệt" kèm lý do — trang Huấn luyện hiện ra, bấm Train
 * lại là xong, không phải quay lại.
 */
const TU_DONG_TRAIN = String(process.env.FACE_AUTO_TRAIN ?? "true").toLowerCase() !== "false";

async function tuDongTrain(personId: string) {
  const _id = new Types.ObjectId(personId);
  const duyet = await PersonModel.updateOne(
    { _id, face_status: FaceStatus.PENDING },
    { $set: { face_status: FaceStatus.APPROVED } }
  );
  if (!duyet.modifiedCount) return;
  try {
    await callAi("/face/enroll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ person_id: personId }),
    });
    await PersonModel.updateOne(
      { _id },
      { $set: { face_status: FaceStatus.TRAINED, face_trained_at: new Date(), face_error: "" } }
    );
    logger.info(`Đã tự duyệt và train khuôn mặt (person ${personId}).`);
    // Người này có thể từng bị ghi là "Người lạ N" — gom lại ngay thay vì chờ 5 phút.
    callAi("/strangers/consolidate", { method: "POST" }).catch(() => {});
  } catch (e: any) {
    const loi = e?.message || String(e);
    logger.warn(`Tự train khuôn mặt thất bại (person ${personId}): ${loi}`);
    await PersonModel.updateOne(
      { _id },
      { $set: { face_error: `Đã tách mặt và duyệt nhưng train chưa được: ${loi}. Bấm Train ở trang Huấn luyện.` } }
    );
  }
}

/** Gọi một lần lúc backend khởi động — xem ghi chú hàng đợi ở trên. */
export async function khoiPhucTachMatDoDang() {
  try {
    const ket = await PersonModel.find({ face_status: FaceStatus.PROCESSING }).select("_id face_prev_status").lean();
    for (const p of ket) {
      await PersonModel.updateOne(
        { _id: p._id },
        {
          $set: {
            face_status: p.face_prev_status || FaceStatus.NONE,
            face_error: "Bị gián đoạn vì máy chủ khởi động lại khi đang tách khuôn mặt. Hãy quay lại cho người này.",
          },
        }
      );
    }
    if (ket.length) logger.warn(`Trả ${ket.length} người kẹt ở trạng thái đang tách khuôn mặt về chỗ cũ.`);
  } catch (e: any) {
    logger.error(`Không khôi phục được việc tách khuôn mặt dở dang: ${e?.message || e}`);
  }
}

/**
 * Hồ sơ GIỮ CHỖ — "Unknown"/"Guest" là chỗ máy AI gắn người lạ vào, một phần của
 * cách hệ thống ghi lịch sử, không phải người cần quản trị khuôn mặt. Không hiện ở
 * trang Huấn luyện, không duyệt, không train được (2/10/2026: có người đã bấm
 * Duyệt cho "Unknown" — bấm Train tiếp là dạy model một "người" tên Unknown).
 */
const MA_GIU_CHO = ["UNKNOWN", "GUEST"];

export class FaceService {
  private readonly imageService = new ImageService();

  /** Model đang biết những ai, mỗi người bao nhiêu mẫu đặc trưng. */
  /** Model đang biết những ai — kèm số NHÂN SỰ và số NGƯỜI CŨ (người lạ đã duyệt
   *  vào nhận diện). Cả hai nằm chung một kho khuôn mặt. */
  /** Tâm đặc trưng từng người quen cho app điện thoại (chỉ đọc, xem main.py /face/centroids). */
  getMobileBank = async () => callAi("/face/centroids");

  getStatus = async () => {
    const st: any = await callAi("/face/status");
    const ten: string[] = (st?.people ?? []).map((p: any) => String(p.name ?? ""));
    const nguoiCu = ten.filter((t) => /^Nguoi Cu \d+$/i.test(t)).length;
    return { ...st, staff_count: ten.length - nguoiCu, returning_count: nguoiCu };
  };

  /**
   * Danh sách người kèm dữ liệu khuôn mặt, cho trang quản trị duyệt.
   * Trả kèm số ảnh và ảnh xem trước để người duyệt nhìn được thứ mình đang duyệt.
   */
  getEnrollments = async (status?: string) => {
    const filter: any = { person_code: { $nin: MA_GIU_CHO } };
    if (status) filter.face_status = status;

    const people = await PersonModel.find(filter)
      .select("person_code full_name gender face_status face_error face_video_url face_trained_at latest_image_version enroll_source needs_review")
      .sort({ _id: -1 })
      .lean();

    const ids = people.map((p) => String(p._id));
    // images.person_id lưu dạng chuỗi chứ không phải ObjectId — khớp theo chuỗi.
    const images = await ImageModel.find({ person_id: { $in: ids } })
      .select("person_id image_url version created_at")
      .sort({ _id: -1 })
      .lean();

    const byPerson = new Map<string, any[]>();
    for (const img of images) {
      const key = String(img.person_id);
      if (!byPerson.has(key)) byPerson.set(key, []);
      byPerson.get(key)!.push(img);
    }

    // Xếp theo VIỆC CẦN LÀM, không theo ngày tạo (yêu cầu 2/10/2026): người chờ
    // duyệt hoặc đang có lỗi lên đầu, rồi đã duyệt chưa train, đang tách mặt, chưa
    // có dữ liệu, cuối cùng là người đã nằm trong model. Trước đây xếp mới nhất
    // trước, người chờ duyệt lẫn giữa mười người đã train — không biết ai chưa duyệt.
    // Cùng nhóm thì giữ thứ tự mới nhất trước (sort ổn định).
    const UU_TIEN: Record<string, number> = {
      [FaceStatus.PENDING]: 0,
      [FaceStatus.APPROVED]: 1,
      [FaceStatus.PROCESSING]: 2,
      [FaceStatus.NONE]: 3,
      [FaceStatus.TRAINED]: 4,
    };
    const hang = (p: any) => (p.face_error ? -1 : UU_TIEN[p.face_status || FaceStatus.NONE] ?? 3);

    return people
      .map((p) => {
        const own = byPerson.get(String(p._id)) ?? [];
        return {
          ...p,
          face_status: p.face_status || FaceStatus.NONE,
          image_count: own.length,
          preview_images: own.slice(0, 8).map((i) => i.image_url),
        };
      })
      .sort((a, b) => hang(a) - hang(b));
  };

  /** Duyệt / bỏ duyệt hàng loạt. Chỉ đổi cờ, KHÔNG train — train là nút riêng. */
  setApproval = async (personIds: string[], approved: boolean) => {
    if (!personIds?.length) throw new UnprocessableEntityError("Chưa chọn người nào.");

    const ids = personIds.map((id) => new Types.ObjectId(id));
    const next = approved ? FaceStatus.APPROVED : FaceStatus.PENDING;

    // Người đã nằm trong model rồi thì không kéo ngược về "chờ duyệt" — muốn gỡ
    // ra khỏi model phải dùng chức năng Gỡ, không phải bỏ tick ở đây. Người đang
    // tách mặt nền cũng không duyệt được: ảnh chưa về đủ.
    const res = await PersonModel.updateMany(
      { _id: { $in: ids }, person_code: { $nin: MA_GIU_CHO }, face_status: { $nin: [FaceStatus.TRAINED, FaceStatus.PROCESSING] } },
      { $set: { face_status: next } }
    );
    return { matched: res.matchedCount, modified: res.modifiedCount, face_status: next };
  };

  /**
   * TRAIN THÊM: chỉ tính đặc trưng cho ảnh mới của những người ĐÃ DUYỆT.
   * Đặc trưng của người cũ lấy từ kho, không tính lại — mất khoảng 0,4 giây.
   */
  enrollApproved = async (personIds?: string[]) => {
    const filter: any = { face_status: FaceStatus.APPROVED, person_code: { $nin: MA_GIU_CHO } };
    if (personIds?.length) filter._id = { $in: personIds.map((id) => new Types.ObjectId(id)) };

    const people = await PersonModel.find(filter).select("_id full_name").lean();
    if (!people.length) throw new UnprocessableEntityError("Không có người nào đã duyệt để train.");

    const results: any[] = [];
    for (const person of people) {
      try {
        const result: any = await callAi("/face/enroll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ person_id: String(person._id) }),
        });
        await PersonModel.updateOne(
          { _id: person._id },
          { $set: { face_status: FaceStatus.TRAINED, face_trained_at: new Date() } }
        );
        results.push({ person: person.full_name, ok: true, ...result });
      } catch (e: any) {
        // Một người lỗi thì vẫn train tiếp những người còn lại, và giữ nguyên
        // trạng thái "đã duyệt" để lần sau bấm lại.
        results.push({ person: person.full_name, ok: false, detail: e?.message ?? String(e) });
      }
    }
    return { total: people.length, trained: results.filter((r) => r.ok).length, results };
  };

  /** TRAIN LẠI TOÀN BỘ: tính lại đặc trưng cho mọi ảnh của mọi người. Chậm. */
  retrainAll = async (dropLegacy = false) => {
    const result: any = await callAi("/face/retrain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drop_legacy: dropLegacy }),
    });
    // Ai có mặt trong model sau lượt train lại thì coi như đã vào model.
    const names: string[] = (result?.detail ?? []).filter((d: any) => !d.skipped).map((d: any) => d.person);
    if (names.length) {
      await PersonModel.updateMany(
        { full_name: { $in: names } },
        { $set: { face_status: FaceStatus.TRAINED, face_trained_at: new Date() } }
      );
    }
    return result;
  };

  /** Gỡ một người khỏi model. */
  forget = async (personId: string) => {
    const person = await PersonModel.findById(personId).lean();
    if (!person) throw new NotFoundError("Không tìm thấy người này.");

    const result = await callAi("/face/forget", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: person.full_name }),
    });
    await PersonModel.updateOne(
      { _id: person._id },
      { $set: { face_status: FaceStatus.PENDING, face_trained_at: null } }
    );
    return result;
  };

  /**
   * Nhận video quay khuôn mặt: đẩy lên Cloudinary, nhờ AI Server tách khuôn mặt
   * bằng YOLO thành ảnh huấn luyện, rồi đưa người này vào hàng chờ duyệt.
   *
   * Video là ĐẦU VÀO THẬT để huấn luyện; mấy ảnh 5 góc chụp ở giao diện chỉ để
   * xác nhận đoạn quay đã đủ đa dạng góc mặt.
   */
  /**
   * Nhận ẢNH tải lên cho một người rồi đưa họ vào hàng chờ duyệt.
   *
   * Dùng khi người đó không có mặt trước camera — admin thêm từ xa bằng ảnh sẵn có.
   * Khác đường video ở chỗ không cần YOLO tách mặt: ảnh vào thẳng bộ ảnh của người
   * đó, và `enroll_person` bên AI Server sẽ đọc từ đúng bộ đó lúc train.
   */
  ingestImages = async (personId: string, files: Express.Multer.File[]) => {
    const person = await PersonModel.findById(personId).lean();
    if (!person) throw new NotFoundError("Không tìm thấy người này.");
    if (!files?.length) throw new UnprocessableEntityError("Chưa chọn ảnh nào.");

    // version 0 = để imageService tự chọn version kế tiếp, không ghi đè bộ ảnh cũ.
    const result = await this.imageService.uploadImage(personId, 0, files);

    await PersonModel.updateOne({ _id: person._id }, { $set: { face_status: FaceStatus.PENDING, face_error: "" } });

    return { images: result.uploaded?.length ?? files.length, version: result.version };
  };

  /** Nhận file xong là trả lời ngay; tải lên Cloudinary + tách mặt chạy nền. */
  ingestVideo = async (personId: string, filePath: string) => {
    const person = await PersonModel.findById(personId).lean();
    if (!person) {
      fs.promises.unlink(filePath).catch(() => {});
      throw new NotFoundError("Không tìm thấy người này.");
    }

    await vaoHangCho(person);
    return xepHangTachMat(personId, async () => {
      let videoUrl: string;
      let sourceUrl: string;
      let publicId: string;
      try {
        const uploaded = await cloudinary.uploader.upload(filePath, {
          resource_type: "video",
          folder: "face_enrollment",
        });
        // f_auto để trình duyệt phát cho mượt, nhưng gửi cho AI Server thì dùng URL
        // GỐC: f_auto tự đổi định dạng theo Accept header, mà requests của Python
        // không gửi header đó nên OpenCV có thể nhận về thứ nó không giải mã được.
        sourceUrl = uploaded.secure_url;
        videoUrl = sourceUrl.replace("/upload/", "/upload/f_auto/");
        publicId = uploaded.public_id;
      } finally {
        // Bản trên Cloudinary mới là bản giữ lại; file tạm luôn phải dọn, kể cả khi lỗi.
        fs.promises.unlink(filePath).catch(() => {});
      }

      try {
        await callAi("/face/from_video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ person_id: personId, video_url: sourceUrl }),
        });
      } catch (e) {
        // Không tách được mặt thì video này không được ai trỏ tới nữa — để lại là
        // rác chiếm dung lượng Cloudinary. Xoá đúng cái vừa tải lên, không gì khác.
        await cloudinary.uploader.destroy(publicId, { resource_type: "video" }).catch(() => {});
        throw e;
      }
      return { video_url: videoUrl };
    });
  };

  /**
   * Bắt đầu phiên quay có xem trước: AI Server mở camera, vừa ghi khung hình gốc
   * ra file vừa đẩy bản nén vào Redis để trình duyệt xem trực tiếp.
   *
   * khung_doc: chỉ quay dải dọc 9:16 ở giữa khung — người đứng cạnh người được
   * thêm không lọt vào video. Giống hệt cách webcam trình duyệt cắt khung.
   */
  startRecording = async (personId: string, connectionString: string) => {
    const person = await PersonModel.findById(personId).lean();
    if (!person) throw new NotFoundError("Không tìm thấy người này.");
    return callAi("/face/record/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ person_id: personId, connection_string: connectionString, khung_doc: true }),
    });
  };

  /**
   * Mở camera hệ thống để XEM TRƯỚC ngay khi mở hộp thoại — admin nhắc người đứng
   * vào giữa trước khi bấm quay. Chưa ghi gì; bấm quay thì gọi beginRecording.
   */
  openPreview = async (personId: string, connectionString: string) => {
    const person = await PersonModel.findById(personId).lean();
    if (!person) throw new NotFoundError("Không tìm thấy người này.");
    return callAi("/face/record/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ person_id: personId, connection_string: connectionString, khung_doc: true }),
    });
  };

  beginRecording = async (personId: string) =>
    callAi("/face/record/begin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ person_id: personId }),
    });

  recordingStatus = async () => callAi("/face/record/status");

  /** Dừng phiên quay. save=false là huỷ (quá giờ hoặc người dùng bấm huỷ). */
  /** giuXem: dừng ghi nhưng giữ camera mở để hình xem trước chạy tiếp. */
  stopRecording = async (personId: string, save = true, giuXem = false) => {
    // defer: AI Server chỉ dừng camera và giữ file, trả mã phiếu ngay. Tách mặt
    // gọi sau trong hàng đợi nền bằng mã phiếu đó.
    const result: any = await callAi("/face/record/stop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ save, defer: save, giu_xem: giuXem }),
    });
    if (!save || result?.status !== "ok" || !result?.token) return result;

    const person = await PersonModel.findById(personId).lean();
    if (!person) throw new NotFoundError("Không tìm thấy người này.");

    await vaoHangCho(person);
    const queued = xepHangTachMat(personId, async () => {
      const done: any = await callAi("/face/record/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: result.token, person_id: personId }),
      });
      return { video_url: done?.video_url };
    });
    return { ...queued, frames: result.frames };
  };

  /** Quay trực tiếp từ một camera của hệ thống (CAM002, camera RTSP…). */
  captureFromCamera = async (personId: string, connectionString: string, seconds = 8) => {
    const person = await PersonModel.findById(personId).lean();
    if (!person) throw new NotFoundError("Không tìm thấy người này.");

    const result: any = await callAi("/face/from_camera", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ person_id: personId, connection_string: connectionString, seconds }),
    });

    await PersonModel.updateOne(
      { _id: person._id },
      { $set: { face_status: FaceStatus.PENDING, face_video_url: result?.video_url ?? "" } }
    );
    return result;
  };

  /**
   * Đánh dấu một người vừa có dữ liệu khuôn mặt mới -> quay lại hàng chờ duyệt.
   * Gọi sau khi upload xong ảnh/video ở màn hình thêm người.
   */
  markPending = async (personId: string, videoUrl?: string) => {
    const update: any = { face_status: FaceStatus.PENDING };
    if (videoUrl) update.face_video_url = videoUrl;

    const person = await PersonModel.findByIdAndUpdate(personId, { $set: update }, { new: true }).lean();
    if (!person) throw new NotFoundError("Không tìm thấy người này.");
    return person;
  };
}

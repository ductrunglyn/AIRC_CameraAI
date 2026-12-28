import fs from "fs";
import path from "path";
import { Types } from "mongoose";
import { PersonModel } from "../models/person.model";
import { PersonAppearanceModel } from "../models/person-appearance.model";
import { VideoModel } from "../models/video.model";
import { CameraModel } from "../models/camera.model";
import { ImageModel } from "../models/image.model";
import { StrangerProfileModel, StrangerStatus } from "../models/stranger-profile.model";
import { FaceStatus } from "../enums/face.enum";
import { EnrollSource } from "../enums/enroll.enum";
import { Gender } from "../enums/gender.enum";
import { PersonService } from "./person.service";
import { PersonAppearanceService } from "./person-appearance.service";
import { withGeneratedCode } from "../utils/code-generator";
import { CreatePersonSchema } from "../validation/person.validation";
import BadRequestError from "../errors/bad-request.error";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import UnprocessableEntityError from "../errors/unprocessable-entity.error";
import { logger } from "../config/logger";

/* ----------------------------------------------------------------------------
 * DUYỆT NGƯỜI LẠ (2/10/2026) — tab "Người lạ" của trang Huấn luyện khuôn mặt.
 *
 *   Người lạ 14 (chưa huấn luyện, mã tạm do camera gắn)
 *     → quản trị viên xem ảnh mẫu + video
 *     → Thêm vào nhận diện: làm "Người cũ N" (không cần nhập gì) hoặc nhân sự đủ
 *       thông tin  |  Từ chối  |  Để chờ thêm dữ liệu
 *     → huấn luyện vào CÙNG kho khuôn mặt với nhân sự
 *     → đổi tên toàn bộ lịch sử của Người lạ 14, rồi nhận diện lại các người lạ
 *       khác trong lịch sử: ai thật ra cũng là người này thì gom về luôn.
 *
 * KHÔNG BAO GIỜ tự đưa người lạ vào huấn luyện: chỉ chạy khi quản trị viên bấm.
 *
 * Ảnh huấn luyện là ảnh mặt trong lịch sử xuất hiện (mỗi lượt người lạ giữ vài
 * tấm, cắt từ khung hình ngay lúc quay — xem STRANGER_FACE_CROPS ở
 * modules/storage/person_data.py). Máy AI chấm và chọn tối đa 30 tấm tốt, khác
 * nhau, đúng người (modules/storage/stranger_samples.py).
 * -------------------------------------------------------------------------- */

const AI_SERVER_URL = process.env.AI_SERVER_URL || "http://127.0.0.1:1102";
const STRANGER_LABEL = /^Stranger [0-9]+$/;
const MA_GIU_CHO = ["UNKNOWN", "GUEST"];
const TOI_THIEU = Number(process.env.STRANGER_SAMPLES_MIN ?? 6);
const TEN_NGUOI_CU = /^Nguoi Cu (\d+)$/i;
// Làm mới hồ sơ định kỳ: chấm ảnh mặt mới của người lạ. Ảnh đã chấm được nhớ
// theo URL ở máy AI nên lượt sau chỉ tốn cho ảnh mới.
const CHU_KY_MS = Number(process.env.STRANGER_REFRESH_MINUTES ?? 10) * 60 * 1000;

async function goiAi(path: string, body: any) {
  let res: Response;
  try {
    res = await fetch(`${AI_SERVER_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new UnprocessableEntityError("Không kết nối được máy chủ AI.");
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new UnprocessableEntityError(data?.detail || `Máy chủ AI trả về mã ${res.status}`);
  return data;
}

/** "https://res.cloudinary.com/x/image/upload/v123/face_crops/abc.jpg" -> "face_crops/abc" */
const publicIdTuUrl = (url: string) => {
  const sau = url.split("/upload/")[1] ?? url;
  return sau.replace(/^v\d+\//, "").replace(/\.[a-z0-9]+$/i, "");
};

const giuCho = async (): Promise<Types.ObjectId[]> =>
  PersonModel.find({ person_code: { $in: MA_GIU_CHO } }).distinct("_id");

let dangLamMoi: Promise<any> | null = null;

// Rà soát lịch sử bằng video — trạng thái để trang Huấn luyện hiện tiến độ.
const raSoat = {
  running: false,
  total_videos: 0,
  done_videos: 0,
  rows: 0,
  relabeled: 0,
  added_crops: 0,
  unreadable: 0,
  started_at: null as Date | null,
  finished_at: null as Date | null,
  last: [] as { label: string; at: string; to: string; votes: string }[],
};
// Mỗi chu kỳ 10 phút chỉ rà tối đa chừng này video, để chu kỳ không kéo dài; bấm
// "Rà soát toàn bộ" thì chạy hết một mạch.
const VIDEO_MOI_CHU_KY = Number(process.env.STRANGER_AUDIT_VIDEOS_PER_CYCLE ?? 10);
// Có sửa từng lượt / tách cả những nhãn quản trị viên ĐÃ TỪ CHỐI không. Tắt mặc
// định: chỉ bật khi quản trị viên đồng ý (đặt STRANGER_REMATCH_REJECTED=true).
const XET_NHAN_TU_CHOI = String(process.env.STRANGER_REMATCH_REJECTED ?? "false").toLowerCase() === "true";

export class StrangerReviewService {
  private readonly personService = new PersonService();
  private readonly appearanceService = new PersonAppearanceService();

  /** Gom lịch sử theo nhãn người lạ: số lượt, mốc thời gian, ảnh mặt, video. */
  private gomLichSu = async (chiNhan?: string[]) => {
    const placeholders = await giuCho();
    const match: any = { person_id: { $in: placeholders }, display_name: { $regex: STRANGER_LABEL } };
    if (chiNhan) match.display_name = { $in: chiNhan };
    return PersonAppearanceModel.aggregate([
      { $match: match },
      { $sort: { "appearances.start_time": -1 } },
      {
        $group: {
          _id: "$display_name",
          appearances: { $sum: 1 },
          first_seen: { $min: "$appearances.start_time" },
          last_seen: { $max: "$appearances.start_time" },
          crops: { $push: "$face_image_urls" },
          videos: { $addToSet: "$video_id" },
        },
      },
    ]).then((rows) =>
      rows.map((r: any) => ({
        ...r,
        // Mới nhất trước — ảnh đại diện là ảnh gần đây nhất.
        crops: Array.from(new Set<string>((r.crops ?? []).flat().filter(Boolean))),
      }))
    );
  };

  /** Chấm (lại) ảnh mẫu cho những người lạ có ảnh mới. Chạy nối tiếp, không chồng. */
  refresh = async (force = false) => {
    if (dangLamMoi) return dangLamMoi;
    dangLamMoi = (async () => {
      const nhom = await this.gomLichSu();
      const hoSo = new Map((await StrangerProfileModel.find().lean()).map((p: any) => [p.label, p]));
      let daCham = 0;
      for (const g of nhom) {
        const p: any = hoSo.get(g._id);
        if (p?.status === StrangerStatus.PROMOTED) continue;
        if (!force && p && p.evaluated_count === g.crops.length) continue;
        let kq: any;
        try {
          kq = (await goiAi("/strangers/samples", { labels: { [g._id]: g.crops } })).results?.[g._id];
        } catch (e: any) {
          logger.warn(`Duyệt người lạ: không chấm được ảnh của ${g._id}: ${e?.message || e}`);
          break; // máy AI không trả lời — thử lại ở chu kỳ sau
        }
        if (!kq) continue;
        const du = (kq.good ?? 0) >= TOI_THIEU;
        let status: string = p?.status ?? StrangerStatus.COLLECTING;
        if (status === StrangerStatus.COLLECTING || status === StrangerStatus.PENDING) {
          status = du ? StrangerStatus.PENDING : StrangerStatus.COLLECTING;
        } else if (status === StrangerStatus.HELD && du && kq.good > (p?.held_good_count ?? 0)) {
          status = StrangerStatus.PENDING; // để chờ thêm dữ liệu — giờ đã có thêm
        }
        await StrangerProfileModel.updateOne(
          { label: g._id },
          {
            $set: {
              samples: kq.selected ?? [],
              good_count: kq.good ?? 0,
              evaluated_count: g.crops.length,
              rejected_reasons: kq.rejected ?? {},
              status,
            },
          },
          { upsert: true }
        );
        daCham++;
      }
      // Nhận diện lại người lạ trong lịch sử bằng kho khuôn mặt hiện tại — chạy MỖI
      // chu kỳ, không chỉ lúc bấm duyệt, và so với MỌI người trong model (nhân sự +
      // người cũ): ai đi qua mà camera chốt nhầm thành người lạ thì ảnh đã lưu vẫn
      // được model nhận ra, và lượt đó về đúng người trong vòng 10 phút.
      const gop = await this.nhanDienLai(null, null);
      // Nhãn bị trộn nhiều người thì tách; sổ người lạ ở máy AI lấy lại bộ mẫu theo
      // đúng các ảnh đã lưu (sau khi các lượt nhầm đã về người quen ở bước trên).
      const tach = await this.tachNhan();
      // Người lạ trùng người lạ khác (camera cấp hai nhãn cho một người) thì gộp.
      const gopLa = await this.gopNguoiLa();
      return { profiles: nhom.length, evaluated: daCham, merged: gop, split: tach, merged_strangers: gopLa };
    })().finally(() => {
      dangLamMoi = null;
    });
    return dangLamMoi;
  };

  /** Chạy nền định kỳ — gọi một lần lúc backend khởi động. */
  static batDauDinhKy() {
    const sv = new StrangerReviewService();
    const chay = () =>
      sv
        .raSoatVideo(VIDEO_MOI_CHU_KY)
        .catch((e) => logger.warn(`Rà soát video: ${e?.message || e}`))
        .then(() => sv.refresh())
        .then(
        (r) => r?.evaluated && logger.info(`Duyệt người lạ: đã chấm ảnh cho ${r.evaluated}/${r.profiles} người lạ.`),
        (e) => logger.warn(`Duyệt người lạ: làm mới thất bại: ${e?.message || e}`)
      );
    setTimeout(chay, 60 * 1000); // chờ máy AI nạp xong mô hình
    setInterval(chay, CHU_KY_MS).unref();
  }

  trangThaiRaSoat = async () => {
    const placeholders = await giuCho();
    const conLai = await PersonAppearanceModel.countDocuments({ person_id: { $in: placeholders }, video_scanned_at: null });
    return { ...raSoat, remaining_rows: conLai };
  };

  /** Bấm "Rà soát toàn bộ": chạy nền hết mọi lượt chưa rà, trả lời ngay. */
  batDauRaSoatToanBo = async () => {
    if (!raSoat.running) {
      this.raSoatVideo(Infinity)
        .then(() => this.refresh(true))
        .catch((e) => logger.warn(`Rà soát video toàn bộ: ${e?.message || e}`));
    }
    return this.trangThaiRaSoat();
  };

  /**
   * RÀ SOÁT LỊCH SỬ BẰNG VIDEO: mọi lượt "người lạ" chưa rà (mọi ngày) — máy AI đọc
   * đúng đoạn người đó xuất hiện, nhận diện TỪNG khuôn mặt bằng model đang dùng, bỏ
   * phiếu (modules/storage/video_audit.py). Nhận ra là nhân sự/người cũ thì đổi
   * lượt đó sang người đó. Không nhận ra mà người lạ đó còn thiếu ảnh huấn luyện
   * (dưới 6 ảnh tốt) thì tách thêm vài ảnh mặt từ chính đoạn video, gắn vào lượt.
   *
   * Mỗi lượt chỉ rà MỘT lần (video_scanned_at). Lượt mới đã được máy AI nhận diện
   * lại ngay lúc quay xong nên không phải đọc lại video từ Cloudinary.
   */
  raSoatVideo = async (toiDaVideo: number) => {
    if (raSoat.running) return raSoat;
    raSoat.running = true;
    try {
      const placeholders = await giuCho();
      const rows: any[] = await PersonAppearanceModel.find(
        { person_id: { $in: placeholders }, video_scanned_at: null },
        { video_id: 1, display_name: 1, face_image_urls: 1, appearances: 1 }
      ).lean();
      const theoVideo = new Map<string, any[]>();
      for (const r of rows) {
        const k = String(r.video_id ?? "");
        if (!theoVideo.has(k)) theoVideo.set(k, []);
        theoVideo.get(k)!.push(r);
      }
      const hoSo = new Map((await StrangerProfileModel.find({}, { label: 1, good_count: 1 }).lean()).map((p: any) => [p.label, p]));
      const dsVideo = Array.from(theoVideo.keys()).slice(0, toiDaVideo === Infinity ? undefined : toiDaVideo);
      if (toiDaVideo === Infinity || !raSoat.started_at) {
        Object.assign(raSoat, { total_videos: dsVideo.length, done_videos: 0, rows: 0, relabeled: 0, added_crops: 0, unreadable: 0, started_at: new Date(), finished_at: null, last: [] });
      } else {
        raSoat.total_videos += dsVideo.length;
      }

      for (const vid of dsVideo) {
        const luot = theoVideo.get(vid)!;
        const danhDau = async (ids: any[], note: string) =>
          PersonAppearanceModel.updateMany({ _id: { $in: ids } }, { $set: { video_scanned_at: new Date(), video_scan_note: note } });
        const video: any = vid ? await VideoModel.findById(vid, { video_url: 1, start_time: 1, end_time: 1 }).lean() : null;
        if (!video?.video_url || !video.start_time) {
          await danhDau(luot.map((r) => r._id), "không còn video");
          raSoat.unreadable++;
          raSoat.done_videos++;
          continue;
        }
        const goc = new Date(video.start_time).getTime();
        const thuc = video.end_time ? (new Date(video.end_time).getTime() - goc) / 1000 : 0;
        const payload = luot.map((r) => {
          const nhan = STRANGER_LABEL.test(r.display_name ?? "") ? r.display_name : null;
          const thieu = !nhan || (hoSo.get(nhan)?.good_count ?? 0) < TOI_THIEU;
          return {
            id: String(r._id),
            tu: (new Date(r.appearances?.start_time ?? goc).getTime() - goc) / 1000,
            den: (new Date(r.appearances?.end_time ?? r.appearances?.start_time ?? goc).getTime() - goc) / 1000,
            anh: r.face_image_urls ?? [],
            // Chỉ người lạ CÓ NHÃN mới vào tab Duyệt — chỉ họ mới cần thêm ảnh.
            them_anh: nhan && thieu ? 5 : 0,
          };
        });
        let kq: any;
        try {
          kq = await goiAi("/strangers/scan_video", { video_url: video.video_url, real_seconds: thuc, rows: payload });
        } catch (e: any) {
          logger.warn(`Rà soát video ${vid}: ${e?.message || e}`);
          break; // máy AI không trả lời — để chu kỳ sau
        }
        if (!kq?.ok) {
          await danhDau(luot.map((r) => r._id), kq?.ly_do || "không đọc được video");
          raSoat.unreadable++;
          raSoat.done_videos++;
          continue;
        }
        for (const r of luot) {
          const x = kq.luot?.[String(r._id)];
          raSoat.rows++;
          if (!x) {
            await danhDau([r._id], "không rà được");
            continue;
          }
          if (x.doc_loi) {
            // Đọc video lỗi — KHÔNG đánh dấu đã rà, để chu kỳ sau thử lại (tối đa 3 lần).
            const r2: any = await PersonAppearanceModel.findOneAndUpdate(
              { _id: r._id },
              { $inc: { video_scan_tries: 1 } },
              { new: true, projection: { video_scan_tries: 1 } }
            ).lean();
            if ((r2?.video_scan_tries ?? 0) >= 3) await danhDau([r._id], "đọc video lỗi 3 lần");
            continue;
          }
          let note = `${x.faces}/${x.total_faces} khuôn mặt`;
          if (x.decision) {
            const n = await this.appearanceService.doiLuotSangNguoi([String(r._id)], x.decision.name);
            if (n) {
              raSoat.relabeled++;
              note += ` → ${x.decision.name} (${x.decision.votes}/${x.decision.faces}, ${x.decision.score})`;
              raSoat.last.unshift({
                label: r.display_name ?? "",
                at: new Date(r.appearances?.start_time ?? goc).toISOString(),
                to: x.decision.name,
                votes: `${x.decision.votes}/${x.decision.faces}`,
              });
              raSoat.last = raSoat.last.slice(0, 50);
              logger.info(`Rà soát video: lượt ${r.display_name ?? "?"} lúc ${r.appearances?.start_time?.toISOString?.() ?? ""} → ${x.decision.name}`);
            }
          } else if (x.extra_urls?.length) {
            await PersonAppearanceModel.updateOne({ _id: r._id }, { $push: { face_image_urls: { $each: x.extra_urls } } });
            raSoat.added_crops += x.extra_urls.length;
            note += `, tách thêm ${x.extra_urls.length} ảnh`;
          } else if (x.ghi_chu) {
            note += `, ${x.ghi_chu}`;
          }
          await danhDau([r._id], note);
        }
        raSoat.done_videos++;
      }
    } finally {
      raSoat.running = false;
      raSoat.finished_at = new Date();
    }
    return raSoat;
  };

  /** Hai nhãn người lạ là một người (camera cấp nhãn mới vì khung hình lúc chốt
   *  xấu)? So tâm ẢNH ĐÃ LƯU ở máy AI; gộp nhãn mới vào nhãn cũ. */
  /**
   * Tách nhãn người lạ bị trộn nhiều người (10/11/2026 — "Người lạ 43" chứa 4
   * người). Máy AI gom các LƯỢT của mỗi nhãn theo liên kết trung bình; nhóm nào
   * chắc chắn là người khác (< 0,30) được cấp nhãn mới. Đồng thời đặt lại bộ mẫu
   * của sổ người lạ theo đúng ảnh đã lưu. Xem modules/storage/stranger_split.py.
   */
  private tachNhan = async () => {
    const placeholders = await giuCho();
    const hoSo = new Map((await StrangerProfileModel.find().lean()).map((p: any) => [p.label, p]));
    const rows: any[] = await PersonAppearanceModel.find({
      person_id: { $in: placeholders },
      display_name: { $regex: STRANGER_LABEL },
      "face_image_urls.0": { $exists: true },
    })
      .sort({ "appearances.start_time": 1 })
      .select("_id display_name face_image_urls")
      .lean();
    const labels: Record<string, { id: string; anh: string[] }[]> = {};
    for (const r of rows) {
      const p: any = hoSo.get(r.display_name);
      if (p?.status === StrangerStatus.PROMOTED) continue;
      if (p?.status === StrangerStatus.REJECTED && !XET_NHAN_TU_CHOI) continue;
      (labels[r.display_name] ??= []).push({ id: String(r._id), anh: r.face_image_urls });
    }
    if (!Object.keys(labels).length) return [];
    let tach: { from: string; to: string; ids: string[] }[] = [];
    try {
      tach = (await goiAi("/strangers/resync", { labels })).splits ?? [];
    } catch (e: any) {
      logger.warn(`Tách người lạ: ${e?.message || e}`);
      return [];
    }
    for (const t of tach) {
      const r = await PersonAppearanceModel.updateMany(
        {
          _id: { $in: t.ids.map((i) => new Types.ObjectId(i)) },
          person_id: { $in: placeholders },
          display_name: t.from,
        },
        { $set: { display_name: t.to } }
      );
      // Nhãn cũ bớt ảnh — chấm lại ảnh mẫu ở lượt sau.
      await StrangerProfileModel.updateOne({ label: t.from }, { $set: { evaluated_count: -1 } });
      // Tách từ nhãn ĐÃ TỪ CHỐI thì nhãn mới cũng là đã từ chối — không đưa lại vào
      // hàng chờ duyệt thứ quản trị viên đã gạt đi.
      if ((hoSo.get(t.from) as any)?.status === StrangerStatus.REJECTED) {
        await StrangerProfileModel.updateOne(
          { label: t.to },
          { $set: { status: StrangerStatus.REJECTED } },
          { upsert: true }
        );
      }
      logger.info(`Tách người lạ: ${r.modifiedCount} lượt của ${t.from} → ${t.to}`);
    }
    return tach;
  };

  private gopNguoiLa = async () => {
    const nhom = await this.gomLichSu();
    const hoSo = new Map((await StrangerProfileModel.find().lean()).map((p: any) => [p.label, p]));
    const labels: Record<string, string[]> = {};
    for (const g of nhom) {
      const p: any = hoSo.get(g._id);
      if (p?.status === StrangerStatus.PROMOTED || p?.status === StrangerStatus.REJECTED) continue;
      if (g.crops.length) labels[g._id] = g.crops.slice(0, 30);
    }
    if (Object.keys(labels).length < 2) return [];
    let gop: { from: string; to: string; score: number }[] = [];
    try {
      gop = (await goiAi("/strangers/cluster", { labels })).merges ?? [];
    } catch (e: any) {
      logger.warn(`Gộp người lạ: ${e?.message || e}`);
      return [];
    }
    for (const g of gop) {
      await this.appearanceService.syncStrangers([{ from: g.from, to: g.to, kind: "merge" }]);
      await goiAi("/strangers/promote", { label: g.from, name: g.to }).catch(() => {});
      await StrangerProfileModel.deleteOne({ label: g.from });
      // Nhãn giữ lại có thêm ảnh — chấm lại ở lượt sau.
      await StrangerProfileModel.updateOne({ label: g.to }, { $set: { evaluated_count: -1 } });
      logger.info(`Gộp người lạ: ${g.from} → ${g.to} (${g.score})`);
    }
    return gop;
  };

  /** Danh sách cho tab Người lạ. */
  list = async () => {
    const [nhom, hoSo] = await Promise.all([this.gomLichSu(), StrangerProfileModel.find().lean()]);
    const theoNhan = new Map(hoSo.map((p: any) => [p.label, p]));

    // Camera của từng người lạ, tra theo video (mã camera đọc từ bản ghi camera
    // HIỆN TẠI — mã có thể đã dồn lại sau khi xoá camera).
    const tatCaVideo = Array.from(new Set(nhom.flatMap((g: any) => g.videos.map(String))));
    const videos = await VideoModel.find({ _id: { $in: tatCaVideo } }, { "camera.camera_id": 1, "camera.camera_code": 1 }).lean();
    const cams = new Map(
      (await CameraModel.find({}, { camera_code: 1, camera_name: 1 }).lean()).map((c: any) => [String(c._id), c])
    );
    const camCuaVideo = new Map(
      videos.map((v: any) => {
        const c = cams.get(String(v.camera?.camera_id));
        return [String(v._id), c?.camera_code ?? v.camera?.camera_code ?? null];
      })
    );

    const rows: any[] = nhom.map((g: any) => {
      const p: any = theoNhan.get(g._id) ?? {};
      return {
        label: g._id,
        status: p.status ?? StrangerStatus.COLLECTING,
        appearances: g.appearances,
        first_seen: g.first_seen,
        last_seen: g.last_seen,
        cameras: Array.from(new Set(g.videos.map((v: any) => camCuaVideo.get(String(v))).filter(Boolean))).sort(),
        avatar: (p.samples?.[0]?.url as string) ?? g.crops[0] ?? null,
        samples: (p.samples ?? []).map((s: any) => s.url),
        good_count: p.good_count ?? 0,
        total_crops: g.crops.length,
        evaluated: p.evaluated_count === g.crops.length,
        rejected_reasons: p.rejected_reasons ?? {},
      };
    });

    // Người lạ đã thành người đã biết: lịch sử đã mang tên mới nên không còn nhóm
    // nào theo nhãn cũ — vẫn hiện để quản trị viên thấy đã làm gì.
    const daThanh = hoSo.filter((p: any) => p.status === StrangerStatus.PROMOTED && !nhom.some((g: any) => g._id === p.label));
    for (const p of daThanh as any[]) {
      rows.push({
        label: p.label,
        status: p.status,
        appearances: 0,
        first_seen: null,
        last_seen: p.promoted_at,
        cameras: [],
        avatar: p.samples?.[0]?.url ?? null,
        samples: (p.samples ?? []).map((s: any) => s.url),
        good_count: p.good_count ?? 0,
        total_crops: p.evaluated_count ?? 0,
        evaluated: true,
        rejected_reasons: {},
        promoted_name: p.promoted_name,
        promoted_kind: p.promoted_kind,
        promoted_person_id: p.promoted_person_id,
      });
    }

    // Việc cần làm lên đầu: chờ duyệt, để chờ, đang thu thập, từ chối, đã xong.
    const thuTu: Record<string, number> = { pending: 0, held: 1, collecting: 2, rejected: 3, promoted: 4 };
    rows.sort(
      (a, b) =>
        (thuTu[a.status] ?? 9) - (thuTu[b.status] ?? 9) ||
        b.good_count - a.good_count ||
        new Date(b.last_seen ?? 0).getTime() - new Date(a.last_seen ?? 0).getTime()
    );
    return rows;
  };

  /** Để chờ / đưa lại về chờ duyệt. */
  setStatus = async (label: string, status: string) => {
    // "Từ chối" đã bỏ (10/11/2026) — thay bằng xoá hẳn (xoa()).
    const choPhep = [StrangerStatus.HELD, StrangerStatus.PENDING] as string[];
    if (!choPhep.includes(status)) throw new BadRequestError("Trạng thái không hợp lệ.");
    const p: any = await StrangerProfileModel.findOne({ label }).lean();
    if (!p) throw new NotFoundError("Không tìm thấy người lạ này.");
    if (p.status === StrangerStatus.PROMOTED) throw new ConflictError("Người lạ này đã được thêm vào nhận diện.");
    if (status === StrangerStatus.PENDING && (p.good_count ?? 0) < TOI_THIEU) {
      // "Bỏ từ chối" khi chưa đủ ảnh thì về đang thu thập, không phải chờ duyệt.
      status = StrangerStatus.COLLECTING;
    }
    await StrangerProfileModel.updateOne(
      { label },
      { $set: { status, held_good_count: status === StrangerStatus.HELD ? p.good_count ?? 0 : 0 } }
    );
    return { label, status };
  };

  /**
   * XOÁ HẲN một người lạ (10/11/2026 — thay cho "Từ chối"): xoá mọi lượt xuất hiện
   * mang nhãn này, hồ sơ duyệt, và gỡ khỏi sổ người lạ ở máy AI. Lần sau camera gặp
   * lại khuôn mặt đó thì cấp nhãn mới.
   *
   * Trước khi xoá, các lượt được sao lưu ra state/da_xoa_nguoi_la/ (khôi phục tay
   * được). Ảnh mặt / ảnh khung trên Cloudinary KHÔNG bị xoá — xoá trên Cloudinary
   * là vĩnh viễn.
   */
  xoa = async (label: string) => {
    if (!STRANGER_LABEL.test(label)) throw new BadRequestError("Chỉ xoá được người lạ.");
    const p: any = await StrangerProfileModel.findOne({ label }).lean();
    if (p?.status === StrangerStatus.PROMOTED) throw new ConflictError("Người lạ này đã được thêm vào nhận diện.");
    const placeholders = await giuCho();
    const where = { person_id: { $in: placeholders }, display_name: label };
    const rows = await PersonAppearanceModel.find(where).lean();
    if (!rows.length && !p) throw new NotFoundError("Không tìm thấy người lạ này.");

    const thuMuc = path.resolve(__dirname, "../../../state/da_xoa_nguoi_la");
    fs.mkdirSync(thuMuc, { recursive: true });
    const tep = path.join(thuMuc, `${label.replace(/\s+/g, "_")}-${Date.now()}.json`);
    fs.writeFileSync(tep, JSON.stringify({ label, deleted_at: new Date(), profile: p ?? null, appearances: rows }, null, 1));

    const videos = Array.from(new Set(rows.map((r: any) => String(r.video_id)).filter(Boolean)));
    const r = await PersonAppearanceModel.deleteMany(where);
    if (videos.length) await this.appearanceService.capNhatNguoiTrongVideo(videos);
    await StrangerProfileModel.deleteOne({ label });
    await goiAi("/strangers/forget", { label }).catch((e: any) => logger.warn(`Xoá người lạ: máy AI chưa gỡ được ${label}: ${e?.message || e}`));
    logger.info(`Xoá người lạ: ${label} — ${r.deletedCount} lượt (sao lưu ${tep}).`);
    return { label, deleted: r.deletedCount, backup: tep };
  };

  /** Số kế tiếp cho "Người cũ N" — không dùng lại số của người đã bị xoá. */
  private soNguoiCuKeTiep = async () => {
    const ten = [
      ...(await PersonModel.find({ full_name: { $regex: TEN_NGUOI_CU } }, { full_name: 1 }).lean()).map((p: any) => p.full_name),
      ...(await StrangerProfileModel.find({ promoted_kind: "returning" }, { promoted_name: 1 }).lean()).map((p: any) => p.promoted_name),
    ];
    return 1 + Math.max(0, ...ten.map((t: string) => Number(TEN_NGUOI_CU.exec(t ?? "")?.[1] ?? 0)));
  };

  /**
   * Thêm người lạ vào nhận diện.
   *   mode "returning": thành "Người cũ N" (lưu "Nguoi Cu N" — tên đi vào kho khuôn
   *                     mặt và được vẽ bằng cv2.putText nên phải không dấu).
   *   mode "person":    thành nhân sự với thông tin quản trị viên nhập.
   */
  promote = async (userId: any, label: string, mode: string, info: any) => {
    if (!STRANGER_LABEL.test(label)) throw new BadRequestError("Mã người lạ không hợp lệ.");
    if (mode !== "returning" && mode !== "person") throw new BadRequestError("Cách thêm không hợp lệ.");

    await this.refresh(); // có ảnh mới từ lần chấm trước thì chấm luôn
    const p: any = await StrangerProfileModel.findOne({ label }).lean();
    if (!p) throw new NotFoundError("Không tìm thấy người lạ này.");
    if (p.status === StrangerStatus.PROMOTED) throw new ConflictError("Người lạ này đã được thêm vào nhận diện.");
    if (p.status === StrangerStatus.REJECTED) throw new ConflictError("Người lạ này đã bị từ chối — bỏ từ chối trước.");
    const mau: string[] = (p.samples ?? []).map((s: any) => s.url);
    if (mau.length < TOI_THIEU) {
      throw new UnprocessableEntityError(`Mới có ${mau.length} ảnh tốt, cần ít nhất ${TOI_THIEU} ảnh để huấn luyện.`);
    }

    // 1) Hồ sơ người.
    let person: any;
    if (mode === "returning") {
      const n = await this.soNguoiCuKeTiep();
      person = await withGeneratedCode(PersonModel, "person_code", "PER", (code) =>
        PersonModel.create({
          person_code: code,
          full_name: `Nguoi Cu ${n}`,
          gender: Gender.OTHER,
          enroll_source: EnrollSource.STRANGER,
          created_by: userId ?? null,
        })
      );
    } else {
      const data = CreatePersonSchema.parse(info ?? {});
      // Kho khuôn mặt gắn nhãn theo HỌ TÊN — trùng tên là hai người bị gộp làm một.
      if (await PersonModel.exists({ full_name: data.full_name })) {
        throw new ConflictError(`Đã có người tên "${data.full_name}". Hãy đặt tên khác (vd. thêm chữ đệm).`);
      }
      person = await this.personService.createPerson(userId, data);
      await PersonModel.updateOne({ _id: person._id }, { $set: { enroll_source: EnrollSource.STRANGER } });
    }
    const personId = String(person._id);
    const ten = person.full_name as string;

    // 2) Ảnh huấn luyện = ảnh mẫu đã chọn. Trỏ thẳng vào ảnh lịch sử, không chép.
    try {
      await ImageModel.insertMany(
        mau.map((url) => ({ person_id: personId, version: 1, public_id: publicIdTuUrl(url), image_url: url }))
      );
      await PersonModel.updateOne(
        { _id: person._id },
        { $set: { latest_image_version: 1, face_status: FaceStatus.APPROVED, face_error: "" } }
      );

      // 3) Huấn luyện vào cùng kho khuôn mặt.
      await goiAi("/face/enroll", { person_id: personId });
      await PersonModel.updateOne(
        { _id: person._id },
        { $set: { face_status: FaceStatus.TRAINED, face_trained_at: new Date() } }
      );
    } catch (e: any) {
      // Hỏng giữa chừng thì dọn sạch — người lạ vẫn ở nguyên chỗ cũ để bấm lại.
      await ImageModel.deleteMany({ person_id: personId });
      await PersonModel.deleteOne({ _id: person._id });
      throw new UnprocessableEntityError(`Huấn luyện không thành công: ${e?.message || e}`);
    }

    // 4) Đổi tên lịch sử của chính người lạ này.
    const doiTen = await this.appearanceService.syncStrangers([{ from: label, to: ten, kind: "promote" }]);
    await goiAi("/strangers/promote", { label, name: ten }).catch(() => {});
    await StrangerProfileModel.updateOne(
      { label },
      {
        $set: {
          status: StrangerStatus.PROMOTED,
          promoted_person_id: person._id,
          promoted_kind: mode,
          promoted_name: ten,
          promoted_at: new Date(),
        },
      }
    );

    // 5) Nhận diện lại các người lạ khác trong lịch sử bằng kho vừa cập nhật.
    const gop = await this.nhanDienLai(label, ten);

    logger.info(`Duyệt người lạ: ${label} → ${ten} (${mode}); gom thêm ${gop.length} nhãn.`);
    return {
      person: { _id: personId, person_code: person.person_code, full_name: ten },
      samples: mau.length,
      relabeled: doiTen?.[0]?.updated ?? 0,
      merged: gop,
    };
  };

  /**
   * Lượt người lạ nào trong lịch sử thật ra là một người đã có trong model? Đổi về.
   *   boQua:  nhãn vừa duyệt (đã đổi tên rồi)
   *   chiTen: chỉ đổi về người này (null = mọi người trong model)
   *
   * Quyết định THEO TỪNG LƯỢT, bằng chính các ảnh mặt của lượt đó (10/11/2026 —
   * xem modules/storage/appearance_rematch.py). Trước đây bỏ phiếu theo cả nhãn,
   * đòi quá nửa số ảnh của MỌI lượt cùng nhãn: nhãn bị trộn nhiều người (Người lạ
   * 43 chứa 4 người) thì lượt của Pham Van Son không bao giờ được đổi.
   * Nhãn mà MỌI lượt đều ra cùng một người thì coi như nhãn đó là người ấy (báo
   * sổ người lạ ở máy AI, đánh dấu hồ sơ "gom khi nhận diện lại") như trước.
   */
  private nhanDienLai = async (boQua: string | null, chiTen: string | null) => {
    const placeholders = await giuCho();
    const hoSo = new Map((await StrangerProfileModel.find().lean()).map((p: any) => [p.label, p]));
    const rows: any[] = (
      await PersonAppearanceModel.find({
        person_id: { $in: placeholders },
        display_name: { $regex: STRANGER_LABEL },
        "face_image_urls.0": { $exists: true },
      })
        .select("_id display_name face_image_urls")
        .lean()
    ).filter((r: any) => {
      const p: any = hoSo.get(r.display_name);
      // Nhãn ĐÃ TỪ CHỐI chỉ xét khi bật XET_NHAN_TU_CHOI (10/11/2026): "từ chối" là không đưa người lạ đó vào
      // nhận diện, không phải "lượt của nhân sự lẫn trong nhãn này phải mang tên người
      // lạ mãi". Người lạ 43 bị từ chối nhưng chứa 2 lượt của Pham Van Son và 1 lượt
      // của Người cũ 5. Chỉ lượt khớp rõ một người quen mới bị đổi.
      if (p?.status === StrangerStatus.REJECTED && !XET_NHAN_TU_CHOI) return false;
      return r.display_name !== boQua && p?.status !== StrangerStatus.PROMOTED;
    });
    if (!rows.length) return [];

    let khop: Record<string, { name: string; score: number; votes: number; faces: number }> = {};
    try {
      khop =
        (await goiAi("/strangers/rematch_rows", {
          rows: rows.map((r) => ({ id: String(r._id), anh: r.face_image_urls })),
        })).matches ?? {};
    } catch (e: any) {
      logger.warn(`Duyệt người lạ: không nhận diện lại được lịch sử: ${e?.message || e}`);
      return [];
    }

    // (nhãn, người) -> các lượt
    const nhom = new Map<string, { label: string; name: string; ids: string[]; diem: number[] }>();
    const soLuotNhan = new Map<string, number>();
    for (const r of rows) soLuotNhan.set(r.display_name, (soLuotNhan.get(r.display_name) ?? 0) + 1);
    for (const r of rows) {
      const m = khop[String(r._id)];
      if (!m || (chiTen && m.name !== chiTen)) continue;
      const k = `${r.display_name}\u0000${m.name}`;
      const g = nhom.get(k) ?? { label: r.display_name as string, name: m.name, ids: [] as string[], diem: [] as number[] };
      g.ids.push(String(r._id));
      g.diem.push(m.score);
      nhom.set(k, g);
    }

    const gop: { label: string; name: string; score: number; updated: number }[] = [];
    for (const g of nhom.values()) {
      const updated = await this.appearanceService.doiLuotSangNguoi(g.ids, g.name);
      if (!updated) continue; // có trong kho mà không còn trong CSDL
      const score = Math.round((g.diem.reduce((a, b) => a + b, 0) / g.diem.length) * 1000) / 1000;
      gop.push({ label: g.label, name: g.name, score, updated });
      if (updated === soLuotNhan.get(g.label) && hoSo.get(g.label)?.status !== StrangerStatus.REJECTED) {
        // Cả nhãn là người này.
        const nguoi: any = await PersonModel.findOne({ full_name: g.name, person_code: { $nin: MA_GIU_CHO } }).select("_id").lean();
        await goiAi("/strangers/promote", { label: g.label, name: g.name }).catch(() => {});
        await StrangerProfileModel.updateOne(
          { label: g.label },
          {
            $set: {
              status: StrangerStatus.PROMOTED,
              promoted_kind: "merged",
              promoted_person_id: nguoi?._id ?? null,
              promoted_name: g.name,
              promoted_at: new Date(),
            },
          },
          { upsert: true }
        );
      } else {
        // Nhãn còn lượt khác: bớt ảnh của người này — chấm lại ảnh mẫu ở lượt sau.
        await StrangerProfileModel.updateOne({ label: g.label }, { $set: { evaluated_count: -1 } });
      }
      logger.info(`Duyệt người lạ: nhận diện lại ${updated}/${soLuotNhan.get(g.label)} lượt của ${g.label} → ${g.name} (${score}).`);
    }
    return gop;
  };
}

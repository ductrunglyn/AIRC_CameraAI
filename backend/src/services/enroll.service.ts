import UnprocessableEntityError from "../errors/unprocessable-entity.error";
import { PersonModel } from "../models/person.model";
import { EnrollSource } from "../enums/enroll.enum";

// Máy trạng thái ghi danh không chạm nằm ở AI Server (nó cần khung hình từ
// camera). Backend chỉ chuyển tiếp, đúng như cách đang làm với /face/*.
const AI_SERVER_URL = process.env.AI_SERVER_URL || "http://127.0.0.1:1102";

async function callAi(path: string, init?: RequestInit) {
  let res: Response;
  try {
    res = await fetch(`${AI_SERVER_URL}${path}`, init);
  } catch (error) {
    console.error(`Lỗi gọi AI Server ${path}:`, error);
    throw new UnprocessableEntityError(
      "Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn."
    );
  }
  if (!res.ok) {
    let detail = `AI Server trả về mã ${res.status}`;
    try {
      const body: any = await res.json();
      if (body?.detail) {
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      /* body không phải JSON */
    }
    throw new UnprocessableEntityError(detail);
  }
  return res.json();
}

export class EnrollService {
  status = async () => callAi("/enroll/status");

  history = async (limit = 50) => callAi(`/enroll/history?limit=${limit}`);

  audio = async (cameraCode: string, connectionString?: string) => {
    const q = connectionString
      ? `?connection_string=${encodeURIComponent(connectionString)}`
      : "";
    return callAi(`/enroll/audio/${encodeURIComponent(cameraCode)}${q}`);
  };

  calibrate = async () => callAi("/enroll/calibrate");

  arm = async (body: any) =>
    callAi("/enroll/arm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });

  cancel = async () => callAi("/enroll/cancel", { method: "POST" });

  identity = async (body: any) =>
    callAi("/enroll/identity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });

  answer = async (value: boolean) =>
    callAi("/enroll/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value }),
    });

  /** Hồ sơ do luồng tự động tạo ra và còn thiếu thông tin.
   *
   *  Câu hỏi trang quản trị cần trả lời là "ai đang chờ tôi bổ sung", nên lọc
   *  ngay ở CSDL thay vì tải cả danh sách nhân sự về rồi lọc ở trình duyệt.
   */
  pendingReview = async () =>
    PersonModel.find({ enroll_source: EnrollSource.AUTO })
      .select(
        "person_code full_name birth_date gender email phone_number address position_id face_status needs_review enroll_session_id created_at"
      )
      .sort({ created_at: -1 })
      .lean();

  /** Đánh dấu đã bổ sung xong thông tin cho một hồ sơ. */
  clearReview = async (personId: string) => {
    const updated = await PersonModel.findByIdAndUpdate(
      personId,
      { needs_review: false },
      { new: true }
    ).lean();
    if (!updated) throw new UnprocessableEntityError("Không tìm thấy hồ sơ nhân sự.");
    return updated;
  };
}

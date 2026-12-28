import { Types } from "mongoose";
import { object, string, TypeOf, array, number, boolean, enum as zEnum } from "zod";

// Person Schema
const PersonSchema = object({
  person_code: string().optional(),
  full_name: string().optional(),
  position_id: string().optional(),
  latest_image_version: number().optional(),
  person_last_updated_at: string().datetime().optional(),
});

// Severity Schema
const SeveritySchema = object({
  severity_id: string().optional(),
  severity_code: string().optional(),
  severity_name: string().optional(),
  level: number().optional(),
  severity_last_updated_at: string().datetime().optional(),
});

// Behavior Schema
const BehaviorSchema = object({
  behavior_id: string().optional(),
  behavior_code: string().optional(),
  behavior_name: string().optional(),
  behavior_last_updated_at: string().datetime().optional(),
  severity: SeveritySchema.optional(),
});

// Appearance Schema
const AppearanceSchema = object({
  start_time: string().datetime().optional(),
  end_time: string().datetime().optional(),
  behaviors: array(string()).optional(),
});

// Person Appearance Create Schema
export const CreatePersonAppearanceSchema = object({
  video_id: string().optional(),
  person_id: string().optional(),
  capture_image_url: string().optional(),
  // Danh sách ảnh KHUÔN MẶT đã cắt sẵn của đúng người này trong lượt xuất hiện.
  //
  // PHẢI khai ở đây. zod `object()` cắt bỏ mọi khoá không khai báo, nên trước đây
  // phía AI gửi lên đầy đủ mà backend im lặng vứt đi — model và interface đã có
  // trường này, chỉ thiếu đúng hai dòng khai báo, và trong CSDL nó luôn rỗng.
  face_image_urls: array(string()).optional(),
  // Tên theo vết ("Stranger 1"). Hồ sơ vẫn trỏ về bản ghi giữ chỗ Unknown, nhãn
  // này chỉ để phân biệt hai người lạ khác nhau trên trang lịch sử.
  display_name: string().nullable().optional(),
  // Máy AI đã nhận diện lại lượt này bằng mọi khuôn mặt của nó lúc vừa quay xong.
  video_scanned_at: string().nullable().optional(),
  person_info: PersonSchema.optional(),
  appearances: AppearanceSchema.optional(),
});

export const UpdatePersonAppearanceSchema = CreatePersonAppearanceSchema;

// Máy AI báo thay đổi nhãn người lạ (modules/storage/stranger_sync.py). `from`
// chỉ được là nhãn người lạ — endpoint này không đổi tên được bản ghi người quen.
export const StrangerSyncSchema = object({
  changes: array(
    object({
      from: string().regex(/^Stranger [0-9]+$/),
      to: string().min(1).max(200),
      kind: zEnum(["merge", "promote"]),
    })
  ).max(5000),
});

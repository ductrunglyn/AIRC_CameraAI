/**
 * Hồ sơ nhân sự này từ đâu ra.
 *
 *   MANUAL  người dùng tự nhập ở trang Nhân sự
 *   AUTO    luồng ghi danh không chạm tạo ra: người đó đứng trước camera, quản trị
 *           viên duyệt bằng cử chỉ, hệ thống chỉ hỏi tên và ngày sinh nên các
 *           trường còn lại còn trống và cần bổ sung sau.
 *   STRANGER người lạ quen mặt được duyệt ở tab Người lạ thành "Người cũ N" (hoặc
 *           thành nhân sự kèm thông tin). Ảnh huấn luyện lấy từ lịch sử xuất hiện.
 */
export enum EnrollSource {
    MANUAL = "manual",
    AUTO = "auto",
    STRANGER = "stranger",
}

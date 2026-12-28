/**
 * Vòng đời dữ liệu khuôn mặt của một người, dùng cho trang quản trị training.
 *
 *   NONE       chưa có ảnh/video khuôn mặt nào
 *   PROCESSING vừa quay xong, máy chủ đang tách khuôn mặt ở chế độ nền (chưa
 *              duyệt được — ảnh chưa có đủ). Xong thì thành PENDING; hỏng thì
 *              trả về trạng thái trước đó kèm face_error.
 *   PENDING    đã có dữ liệu, ĐANG CHỜ DUYỆT (chấm đỏ)
 *   APPROVED   đã duyệt, chờ bấm "Train thêm" (chấm xanh)
 *   TRAINED    đã nạp vào model, nhận diện được
 */
export enum FaceStatus {
    NONE = "none",
    PROCESSING = "processing",
    PENDING = "pending",
    APPROVED = "approved",
    TRAINED = "trained",
}

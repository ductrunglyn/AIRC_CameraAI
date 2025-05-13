export enum TestRequestPriority {
    NORMAL = "Thường",
    LEVEL_1 = "Chăm sóc cấp 1",
    EMERGENCY = "Cấp cứu",
}

export enum TestRequestStatus {
    NOTPROCESSED = "Chưa xử lý",
    WAITINGFORSAMPLING = "Chờ lấy mẫu",
    WAITINGFORTESTING = "Chờ xét nghiệm",
    COMPLETED = "Hoàn thành",
    SENT = "Đã gửi",
    CANCELED = "Đã hủy",
}

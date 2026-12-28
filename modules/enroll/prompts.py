"""Lời thoại của luồng ghi danh.

Gom hết vào một chỗ để sửa câu chữ không phải mở máy trạng thái ra, và để đọc một
lượt là thấy được toàn bộ trải nghiệm nghe.

BA QUY TẮC KHI VIẾT LỜI THOẠI Ở ĐÂY

Nói việc phải làm, không nói hệ thống đang làm gì. "Mời anh chị nhìn thẳng vào
camera" chứ không phải "Hệ thống đang thu thập góc chính diện".

Câu ngắn. Người nghe đang phải vừa nghe vừa xoay đầu, không nhớ nổi câu dài.

Câu hỏi phải nêu rõ cách trả lời. Người đứng trước camera không biết mình được
phép nói gì — nếu không liệt kê thì họ sẽ im lặng chờ.
"""

# --- Đánh thức và ra lệnh -------------------------------------------------
WAKE_ACK = "Xin chào {name}. Tôi đang nghe."
NOT_ADMIN = "Xin lỗi, chỉ quản trị viên mới dùng được chức năng này."
CMD_HELP = "Anh giơ bàn tay mở để bắt đầu thêm người mới, hoặc nắm tay để thoát."

# --- Đọc yêu cầu trước khi quay ------------------------------------------
BRIEFING = (
    "Bắt đầu thêm người mới. "
    "Xin nghe kỹ ba yêu cầu sau. "
    "Thứ nhất, chỉ một người được đứng trước camera. "
    "Mọi người khác xin lùi ra xa ít nhất ba mét. "
    "Thứ hai, người được thêm mới đứng cách camera khoảng một mét, "
    "mặt hướng thẳng vào ống kính. "
    "Thứ ba, xin bỏ khẩu trang, mũ và kính râm. "
    "Mời quản trị viên bước ra khỏi khung hình, "
    "và mời người được thêm mới bước vào."
)

# --- Căn vị trí ------------------------------------------------------------
STAGING_WAIT = "Tôi chưa thấy ai trong khung hình. Mời anh chị bước vào trước camera."
STAGING_CROWDED = "Tôi thấy {count} người trong khung hình. Xin chỉ để lại một người, những người khác lùi ra xa."
STAGING_TOO_FAR = "Xin bước lại gần camera hơn một chút."
STAGING_TOO_CLOSE = "Xin lùi ra xa camera một chút."
STAGING_OFF_CENTER = "Xin dịch vào giữa khung hình."
STAGING_READY = "Tốt. Anh chị đứng yên như vậy."

# --- Quay video ------------------------------------------------------------
CAPTURE_START = (
    "Bắt đầu quay. Mời anh chị từ từ quay mặt theo hướng tôi đọc. "
    "Trước tiên, xin nhìn thẳng vào camera."
)
CAPTURE_ASK = "Bây giờ xin {direction}."
CAPTURE_GOT = "Được rồi."
CAPTURE_OK = "Quay xong. Đã đủ năm góc mặt."
# Dừng ở số góc tối thiểu: nói con số thật, đừng nói "đủ" cho êm tai — người
# nghe cần biết hệ thống lấy được bao nhiêu để còn quyết định chụp thêm hay không.
CAPTURE_ENOUGH = "Quay xong. Đã lấy được {count} góc mặt, đủ để nhận diện."
CAPTURE_FAIL = (
    "Chưa đủ năm góc mặt trong thời gian cho phép. "
    "Chúng ta sẽ quay lại từ đầu."
)
CAPTURE_LOST = "Tôi không còn thấy khuôn mặt. Mời anh chị quay lại trước camera."
CAPTURE_CROWDED = "Có thêm người trong khung hình. Tạm dừng quay."

# --- Lấy tên và ngày sinh --------------------------------------------------
IDENTITY_CHOICE = (
    "Tiếp theo tôi cần tên và ngày sinh. "
    "Có hai cách. "
    "Cách một, giơ căn cước công dân lên sát camera. "
    "Cách hai, đọc trực tiếp cho tôi nghe. "
    "Xin chọn cách một hay cách hai."
)
IDENTITY_CARD_ASK = "Mời anh chị giơ mặt trước căn cước lên sát camera và giữ yên."
IDENTITY_CARD_FAIL = "Tôi chưa đọc được thẻ. Xin đưa gần hơn và giữ thẳng."
IDENTITY_SPEAK_NAME = "Xin đọc họ và tên đầy đủ."
IDENTITY_SPEAK_DOB = "Xin đọc ngày tháng năm sinh."

# --- Xác nhận --------------------------------------------------------------
CONFIRM_READBACK = "Tôi nghe được tên {name}, sinh ngày {dob}. Đúng chưa? Xin trả lời đúng hoặc sai."
CONFIRM_RETRY = "Vậy chúng ta làm lại phần này."
CONFIRM_OK = "Đã ghi nhận."

# --- Duyệt và huấn luyện ---------------------------------------------------
APPROVE_ASK = (
    "Mời quản trị viên bước lại vào khung hình. "
    "Có huấn luyện người này vào hệ thống không? "
    "Xin giơ ngón cái lên để đồng ý, hoặc nắm tay để bỏ qua."
)
APPROVE_NEED_ADMIN = "Tôi cần thấy quản trị viên trong khung hình để duyệt."
APPROVE_DENIED = "Đã bỏ qua. Không huấn luyện người này."
TRAIN_START = "Đang huấn luyện. Xin chờ một lát."
TRAIN_DONE = "Huấn luyện xong. Bây giờ tôi thử nhận diện."
TRAIN_FAIL = "Huấn luyện không thành công. {reason}"

# --- Kết thúc và lỗi -------------------------------------------------------
VERIFY_OK = "Nhận diện thành công."
VERIFY_FAIL = "Tôi chưa nhận ra. Có thể cần thêm ảnh cho người này."
CANCELLED = "Đã huỷ. Quay lại chế độ giám sát bình thường."
TIMEOUT = "Hết thời gian chờ. Đã huỷ phiên thêm người mới."
NO_AUDIO = "Camera này chưa có loa và micro."

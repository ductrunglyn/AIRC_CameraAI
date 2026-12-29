"""Kho câu chữ của phần chào hỏi. CHỈ có dữ liệu — cách chọn nằm ở greeting.py.

Một câu chào = MỞ ĐẦU + VẾ SAU, mỗi vế chọn độc lập, nên 6 mở đầu x 20 vế sau đã là
120 câu. Muốn thêm câu thì thêm một dòng vào đúng danh sách bên dưới rồi khởi động
lại máy chủ AI; tests/test_greeting_phrases.py sẽ bắt lỗi gõ sai chỗ trống.

Chỗ trống dùng được:
    {greet}  "Chào buổi sáng" / "Good morning"
    {who}    "anh Trung" / "Mr. Trung" (nhóm thì là "anh Trung, chị Lan và bạn Sơn")
    {h}      xưng hô không kèm tên: "anh", "cô", "bạn"; nhóm là "mọi người".
             CHỈ có ở tiếng Việt.

Giữ câu NGẮN: người ta vừa đi vừa nghe, quá 5–6 giây là đã đi khỏi. Không hứa hẹn
hay nhận xét điều hệ thống không biết ("hôm nay trông anh mệt"), và không đọc thông
tin riêng của ai ra loa (tuổi, ngày sinh, giờ đến).

VẾ SAU tiếng Việt không có {h} là câu thân mật ("Cố lên nhé!"): hệ thống tự bỏ qua
khi nói với thầy, cô, quý vị. Câu nào nói được với cả thầy cô thì phải có {h}.
"""

# ==========================  MỞ ĐẦU  ==========================
#
# Khoá là hoàn cảnh gặp:
#   dau_ngay   lần đầu gặp trong ngày
#   gap_lai    đã chào hôm nay rồi, giờ gặp lại — câu ngắn hơn
#   lau_ngay   nhiều ngày rồi mới gặp lại

OPENERS = {
    "vi": {
        "dau_ngay": [
            "{greet} {who}!",
            "Xin chào {who}!",
            "{greet} {who}, rất vui được gặp {h}!",
            "Chào {who}, thật vui khi thấy {h}!",
            "Chào mừng {who} đã đến!",
        ],
        "gap_lai": [
            "Chào mừng {who} quay lại!",
            "Lại gặp {who} rồi!",
            "Xin chào {who} lần nữa!",
            "Rất vui được gặp lại {who}!",
            "Chào {who}, {h} quay lại rồi!",
        ],
        "lau_ngay": [
            "Lâu rồi mới gặp {who}!",
            "{greet} {who}, lâu quá không gặp {h}!",
            "Chào mừng {who} trở lại sau nhiều ngày!",
            "Thật vui khi được gặp lại {who} sau mấy hôm vắng!",
        ],
    },
    "en": {
        "dau_ngay": [
            "{greet}, {who}!",
            "Hello, {who}!",
            "Hi, {who}!",
            "{greet}, {who}. Nice to see you!",
            "Hello {who}, great to see you today!",
            "Welcome, {who}!",
        ],
        "gap_lai": [
            "Welcome back, {who}!",
            "Hello again, {who}!",
            "Good to see you again, {who}!",
            "Nice to see you again, {who}!",
            "Hi again, {who}!",
            "Hi {who}, welcome back!",
        ],
        "lau_ngay": [
            "It's been a while, {who}!",
            "Long time no see, {who}!",
            "{greet}, {who}. It's great to have you back!",
            "Welcome back, {who}. It's been a few days!",
        ],
    },
}

# Xưng hô trang trọng (thầy, cô, quý vị...) dùng RIÊNG bộ này thay cho bộ trên:
# "Kính chào bạn Nam" nghe sai, mà "Lại gặp thầy Sơn rồi!" thì suồng sã.
OPENERS_FORMAL_VI = {
    "dau_ngay": [
        "{greet} {who}!",
        "Kính chào {who}!",
        "Xin kính chào {who}, rất hân hạnh được gặp {h}!",
        "{greet} {who}, rất vui được gặp {h}!",
        "Chào mừng {who} đã đến!",
    ],
    "gap_lai": [
        "Kính chào {who}, rất vui được gặp lại {h}!",
        "Chào mừng {who} quay lại!",
        "Rất vui được gặp lại {who}!",
        "Xin kính chào {who} lần nữa!",
    ],
    "lau_ngay": [
        "Kính chào {who}, đã lâu mới được gặp lại {h}!",
        "Chào mừng {who} trở lại sau nhiều ngày!",
        "{greet} {who}, rất vui được gặp lại {h} sau nhiều ngày!",
    ],
}

# Không đọc tên: người lạ, và "Người cũ N" (quen mặt nhưng chưa có tên thật).
OPENERS_NO_NAME = {
    "vi": {
        "nguoi_la": [
            "{greet}!",
            "Xin chào!",
            "Xin chào, chào mừng bạn đã đến!",
            "{greet}, rất vui được gặp bạn!",
            "Chào bạn, thật vui khi thấy bạn!",
            "{greet}, chào mừng bạn ghé thăm!",
        ],
        "nguoi_cu": [
            "{greet}, rất vui được gặp lại bạn!",
            "Xin chào, chào mừng bạn quay lại!",
            "Chào bạn, lại gặp bạn rồi!",
            "Thật vui khi thấy bạn trở lại!",
        ],
    },
    "en": {
        "nguoi_la": [
            "{greet}!",
            "Hello there!",
            "Hi, welcome!",
            "Hello and welcome!",
            "{greet}, and welcome!",
            "Welcome! Nice to see you.",
            "Hi there!",
        ],
        "nguoi_cu": [
            "Welcome back!",
            "Hello again!",
            "{greet}! Nice to see you again.",
            "Hi, good to see you again!",
            "Hello, welcome back!",
        ],
    },
}

OPENERS_GROUP = {
    "vi": {
        "dau_ngay": [
            "{greet} {who}!",
            "Xin chào {who}!",
            "Chào mừng {who} đã đến!",
            "{greet} {who}, rất vui được gặp mọi người!",
        ],
        "gap_lai": [
            "Chào mừng {who} quay lại!",
            "Xin chào {who} lần nữa!",
            "Rất vui được gặp lại {who}!",
        ],
    },
    "en": {
        "dau_ngay": [
            "{greet}, {who}!",
            "Hello, {who}!",
            "Welcome, {who}!",
            "{greet}, {who}. Great to see you all!",
        ],
        "gap_lai": [
            "Welcome back, {who}!",
            "Hello again, {who}!",
            "Good to see you all again, {who}!",
        ],
    },
}


# ==========================  VẾ SAU  ==========================

# Dùng được cả ngày.
TAILS_ANY = {
    "vi": [
        "Chúc {h} một ngày thật nhiều niềm vui!",
        "Chúc {h} mọi việc suôn sẻ!",
        "Chúc {h} thật nhiều sức khoẻ!",
        "Chúc {h} gặp nhiều may mắn hôm nay!",
        "Chúc {h} luôn vui vẻ!",
        "Mong {h} có thật nhiều tin vui!",
        "Chúc {h} có thêm nhiều ý tưởng hay!",
    ],
    "en": [
        "Wishing you all the best today!",
        "Hope everything goes smoothly for you.",
        "May today bring you some good news!",
        "Hope you are doing well.",
        "Have a great time here!",
        "Wishing you plenty of good ideas today!",
        "Hope something makes you smile today!",
    ],
}

TAILS_PERIOD = {
    "vi": {
        "morning": [
            "Chúc {h} một ngày mới tốt lành!",
            "Chúc {h} một ngày làm việc thật hiệu quả!",
            "Chúc {h} một buổi sáng tràn đầy năng lượng!",
            "Chúc {h} ngày mới thật nhiều hứng khởi!",
            "Chúc {h} khởi đầu ngày mới thật suôn sẻ!",
            "Mong hôm nay là một ngày đẹp của {h}!",
        ],
        "noon": [
            "Chúc {h} một bữa trưa thật ngon miệng!",
            "Chúc {h} nghỉ trưa thật thoải mái!",
            "Nghỉ ngơi một chút để lấy lại sức nhé!",
            "Chúc {h} buổi trưa vui vẻ!",
            "Mong buổi sáng của {h} đã thật suôn sẻ!",
        ],
        "afternoon": [
            "Chúc {h} một buổi chiều làm việc hiệu quả!",
            "Chúc {h} buổi chiều nhiều niềm vui!",
            "Chúc {h} một buổi chiều thật thuận lợi!",
            "Nhớ nghỉ giải lao một chút nhé!",
            "Mong hôm nay của {h} đang diễn ra thật tốt!",
        ],
        "evening": [
            "Chúc {h} một buổi tối vui vẻ!",
            "Chúc {h} buổi tối an lành!",
            "Chúc {h} một buổi tối thật thư giãn!",
            "Nhớ nghỉ ngơi sớm nhé!",
            "Mong {h} đã có một ngày thật vui!",
        ],
    },
    "en": {
        "morning": [
            "Have a wonderful day ahead!",
            "Wishing you a productive day!",
            "Have a bright and energetic morning!",
            "Hope your morning is off to a great start.",
            "A new day, a fresh start!",
            "Enjoy your morning!",
            "Let's make it a good one today!",
        ],
        "noon": [
            "Enjoy your lunch!",
            "Have a relaxing midday break!",
            "Time to recharge a little!",
            "Hope your morning went well.",
            "Have a pleasant lunch break!",
        ],
        "afternoon": [
            "Have a productive afternoon!",
            "Hope your day is going well.",
            "Enjoy the rest of your day!",
            "Wishing you a smooth afternoon!",
            "Remember to take a short break!",
            "Have a lovely afternoon!",
        ],
        "evening": [
            "Have a relaxing evening!",
            "Hope you had a great day.",
            "Enjoy your evening!",
            "Wishing you a peaceful evening!",
            "Get some good rest tonight!",
        ],
    },
}

# Chỉ nói với người đã có tên trong hệ thống: khách ghé qua mà nghe "cảm ơn vì một
# ngày làm việc" thì không hiểu gì.
TAILS_KNOWN = {
    "vi": {
        "morning": ["Hôm nay cùng làm việc thật vui nhé!"],
        "afternoon": ["Cố lên nhé!", "Chúc {h} hoàn thành tốt công việc hôm nay!"],
        "evening": ["Cảm ơn {h} vì một ngày nhiều cố gắng!", "Đừng làm việc muộn quá nhé!"],
    },
    "en": {
        "morning": ["Looking forward to a great day with you!"],
        "afternoon": ["Keep up the great work!", "You're doing great!"],
        "evening": ["Thank you for your hard work today!", "Don't work too late!"],
    },
}

# Theo thứ trong tuần: 0 = thứ Hai ... 6 = Chủ nhật. Ngày không có thì bỏ qua.
TAILS_WEEKDAY = {
    "vi": {
        0: ["Chúc {h} một tuần mới thật thuận lợi!", "Chúc {h} đầu tuần nhiều năng lượng!"],
        2: ["Đã nửa tuần rồi, chúc {h} giữ vững phong độ!"],
        4: ["Thứ Sáu rồi, chúc {h} cuối tuần vui vẻ!", "Sắp cuối tuần rồi, cố lên nhé!"],
        5: ["Chúc {h} cuối tuần vui vẻ!", "Chúc {h} một ngày thứ Bảy thật thư thái!"],
        6: ["Chúc {h} một ngày Chủ nhật an lành!", "Chúc {h} cuối tuần vui vẻ!"],
    },
    "en": {
        0: ["Have a great start to the week!", "Wishing you a wonderful week ahead!"],
        2: ["Halfway through the week already. Keep it up!"],
        4: ["Happy Friday!", "Almost the weekend. Enjoy your Friday!"],
        5: ["Have a lovely weekend!", "Enjoy your Saturday!"],
        6: ["Have a peaceful Sunday!", "Enjoy your weekend!"],
    },
}

# Đi với "gặp lại trong ngày": rất ngắn, và một nửa số lần không có vế sau.
TAILS_AGAIN = {
    "vi": [
        "Chúc {h} tiếp tục một ngày vui vẻ!",
        "Mong mọi việc của {h} vẫn suôn sẻ!",
        "Cố lên nhé!",
        "Nhớ uống nước nhé!",
        "Chúc {h} làm việc hiệu quả!",
    ],
    "en": [
        "Hope your day is going well.",
        "Keep up the great work!",
        "Enjoy the rest of your day!",
        "Don't forget to drink some water!",
        "Hope it's all going smoothly.",
    ],
}

# Thêm cho người lạ / khách, và cho nhóm.
TAILS_GUEST = {
    "vi": [
        "Rất vui khi bạn ghé qua!",
        "Cảm ơn bạn đã đến!",
        "Cứ thoải mái như ở nhà nhé!",
        "Chúc bạn có khoảng thời gian thú vị ở đây!",
        "Cần hỗ trợ gì bạn cứ hỏi nhé!",
    ],
    "en": [
        "Thanks for stopping by!",
        "We're glad you're here.",
        "Please make yourself at home.",
        "Enjoy your visit!",
        "If you need any help, just ask!",
        "It's a pleasure to have you here.",
    ],
}
TAILS_GROUP = {
    "vi": [
        "Chúc {h} có một ngày thật vui bên nhau!",
        "Chúc {h} làm việc cùng nhau thật ăn ý!",
        "Được gặp {h} cùng lúc thế này thật vui!",
    ],
    "en": [
        "What a great team!",
        "Have a great day together!",
        "It's lovely to see you together.",
        "Wishing you all a wonderful time!",
    ],
}


# ==========================  NGÀY ĐẶC BIỆT  ==========================
#
# "tu"/"den" là (tháng, ngày) dương lịch, tính cả hai đầu. "ai" giới hạn người nghe:
#   None   ai cũng được          "nu"   chỉ nữ          "thay_co"   thầy, cô
# "luon" = True: đúng ngày thì lần gặp đầu trong ngày luôn dùng lời chúc này.

OCCASIONS = [
    {"tu": (1, 1), "den": (1, 1), "ai": None, "luon": True,
     "vi": ["Chúc mừng năm mới!", "Chúc {h} năm mới an khang, thịnh vượng!"],
     "en": ["Happy New Year!", "Happy New Year! Wishing you a wonderful year ahead!"]},
    {"tu": (1, 2), "den": (1, 7), "ai": None, "luon": False,
     "vi": ["Chúc {h} năm mới nhiều niềm vui!", "Chúc mừng năm mới!"],
     "en": ["Happy New Year!", "Wishing you a great year ahead!"]},
    {"tu": (3, 8), "den": (3, 8), "ai": "nu", "luon": True,
     "vi": ["Chúc mừng ngày Quốc tế Phụ nữ!", "Chúc {h} ngày mùng Tám tháng Ba thật vui!"],
     "en": ["Happy International Women's Day!"]},
    {"tu": (10, 20), "den": (10, 20), "ai": "nu", "luon": True,
     "vi": ["Chúc mừng ngày Phụ nữ Việt Nam!", "Chúc {h} ngày Hai mươi tháng Mười thật vui!"],
     "en": ["Happy Vietnamese Women's Day!"]},
    {"tu": (11, 20), "den": (11, 20), "ai": "thay_co", "luon": True,
     "vi": ["Chúc mừng {h} nhân ngày Nhà giáo Việt Nam!"],
     "en": ["Happy Vietnamese Teachers' Day!"]},
    {"tu": (12, 24), "den": (12, 25), "ai": None, "luon": True,
     "vi": ["Chúc {h} Giáng sinh an lành!", "Chúc {h} Giáng sinh vui vẻ!"],
     "en": ["Merry Christmas!", "Wishing you a merry Christmas!"]},
    {"tu": (12, 28), "den": (12, 31), "ai": None, "luon": False,
     "vi": ["Chúc {h} những ngày cuối năm thật vui!", "Chúc {h} khép lại năm cũ thật trọn vẹn!"],
     "en": ["Enjoy the last days of the year!", "Wishing you a wonderful end to the year!"]},
]

# Mùng Một Tết theo dương lịch (giờ Việt Nam). Hết bảng thì thôi không chúc Tết —
# im lặng còn hơn chúc sai ngày. Thêm năm mới thì tra lịch Việt Nam, đừng lấy lịch
# Trung Quốc: có năm hai lịch lệch nhau một ngày (2030 chẳng hạn).
TET = {2027: (2, 6), 2028: (1, 26), 2029: (2, 13)}
TET_TRUOC = 7      # số ngày trước mùng Một bắt đầu chúc "sắp Tết"
TET_SAU = 9        # chúc mừng năm mới tới hết mùng Mười
OCCASION_TET = {
    "truoc": {"vi": ["Chúc {h} chuẩn bị đón Tết thật vui!", "Tết sắp đến rồi, chúc {h} thật nhiều niềm vui!"],
              "en": ["Tet is almost here. Enjoy the season!", "Wishing you a joyful Tet season!"]},
    "sau": {"vi": ["Chúc mừng năm mới!", "Chúc {h} năm mới an khang, thịnh vượng!",
                   "Chúc {h} năm mới dồi dào sức khoẻ!"],
            "en": ["Happy Lunar New Year!", "Happy Lunar New Year! Wishing you good health and happiness!"]},
}

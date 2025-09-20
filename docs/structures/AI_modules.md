# ConsoleApp: `C#`

## 1. Folder Structure

```
modules/
├── multi_task/                  # Chứa các mô hình AI và xử lý multi-task
│   ├── ...                      # Các thư mục con cho từng mô hình AI và file bổ trợ
│   └── multi_task_model_v3.py   # Mô hình multi-task chính
├── storage/                     # Xử lý kết quả từ mô hình, quản lý metadata và lưu trữ
│   ├── id_assignment.py         # Xử lý trùng lặp ID cho người lạ
│   ├── person_data.py           # Quản lý metadata liên quan đến nhận diện người
│   └── main.py                  # Pipeline chính: nhận diện, lưu video và metadata
└── .env                         # Biến môi trường (Cloudinary, API base URL)

```

## 2. Giải thích chi tiết

1. **multi_task/:** Chứa các mô hình AI và logic xử lý multi-task
   - **multi_task_model_v3.py:** Điều phối đầu vào, đầu ra và kết hợp giữa các mô hình AI, bao gồm nhận diện khuôn mặt và nhận diện hành vi.
   - **Các mục còn lại:** Thư mục con hoặc file bổ trợ, chứa cấu trúc mô hình AI, weights, và các thành phần hỗ trợ cho multi-task.
2. **storage/:** Chịu trách nhiệm xử lý kết quả từ mô hình, quản lý metadata và lưu trữ dữ liệu.
   - **id_assignment.py**: Tính toán và đối chiếu bounding box giữa các frame để theo dõi người lạ, xác định đó là cùng một người hay một người mới.
   - **person_data.py**: Truy vấn và quản lý thông tin nhận diện (người, hành vi) để tạo metadata phục vụ lưu trữ và truy xuất.
   - **main.py**: Pipeline chính, tiếp nhận dữ liệu từ multi-task model, xử lý luồng stream và lưu trữ video kèm metadata.
3. **.env:** Chứa các biến môi trường, bao gồm cấu hình Cloudinary và API base URL.

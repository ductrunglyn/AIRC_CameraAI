import torch

def check_cuda():
    # Kiểm tra xem CUDA có khả dụng không
    if torch.cuda.is_available():
        print("CUDA is available!")
        
        # In ra số lượng thiết bị CUDA
        num_cuda_devices = torch.cuda.device_count()
        print(f"Number of CUDA devices: {num_cuda_devices}")
        
        # In thông tin về từng thiết bị CUDA
        for i in range(num_cuda_devices):
            print(f"Device {i}: {torch.cuda.get_device_name(i)}")
        
        # Kiểm tra thiết bị hiện tại
        current_device = torch.cuda.current_device()
        print(f"Current CUDA device: {current_device}")
    else:
        print("CUDA is not available.")

# Gọi hàm kiểm tra CUDA
check_cuda()

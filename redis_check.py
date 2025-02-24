import redis

# Kết nối với Redis (mặc định Redis chạy trên localhost và cổng 6379)
client = redis.StrictRedis(host='localhost')

# Kiểm tra kết nối
try:
    # Lệnh PING trả về PONG nếu kết nối thành công
    response = client.ping()
    print("Kết nối Redis thành công: ", response)
    
    # Thử set và get giá trị
    client.set('name', 'Redis Test')
    value = client.get('name')
    print("Giá trị của 'name' là: ", value.decode('utf-8'))  # decode từ bytes sang string
except redis.ConnectionError:
    print("Không thể kết nối với Redis.")

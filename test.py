import requests
import time

start_time_1 = time.time()
url = "http://localhost:8080/api/severities"

payload = {
    "severity_code" :"SEV099",
    "severity_name": "Not thingggg",
    "level": 0,
    "description": "lord"
}

headers = {
    "Content-Type": "application/json"  # Thông báo gửi JSON
}
end_time_1 = time.time()

start_time_2 = time.time()
response = requests.post(url, json=payload, headers=headers)
end_time_2 = time.time()

start_time_3 = time.time()
if response.status_code == 200 or response.status_code == 201:
    print(response.json())
else:
    print("Lỗi:", response.status_code)
end_time_3 = time.time()

print(f"Time taken for first request: {end_time_1 - start_time_1} seconds")
print(f"Time taken for second request: {end_time_2 - start_time_2} seconds")
print(f"Time taken for third request: {end_time_3 - start_time_3} seconds")
print(f"Total time taken: {end_time_3 - start_time_1} seconds")


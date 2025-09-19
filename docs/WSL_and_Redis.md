<div align="center">
  <div style="font-size: 36px;"><b>Install Redis Server for Smart Camera</b></div>
  <div style="font-size: 14px;">EN | <a href="WSL_and_Redis.vi.md">VN</a></div>
</div>

---

# 🐧 For Linux

📌 Update the package list to ensure you get the latest version

```bash
sudo apt update
```

📌 Install Redis Server without manual confirmation (`-y` automatically agrees)
```bash
sudo apt install redis-server -y
```

📌 Run Redis in daemon mode so it can run continuously in the background
```bash
sudo redis-server --daemonize yes
```
📌 Verify that Redis is running
```bash
redis-cli ping
```
✅ If successful, it will return `PONG`

---
<p></p>
<p></p>
<p></p>

# 🪟 For Windows
#### 1️⃣ Install Ubuntu: Open `Microsoft Store`, search for `Ubuntu`, then download and install the version `Ubuntu 20.04.6 LTS`.
<p align="center">
  <img src="image/ubuntu.png" alt="Ubuntu" />
 </p>

#### 2️⃣ Enable `Windows Subsystem for Linux`: Open `Start Menu`, search for `Turn Windows features on or off`, scroll down and check `Windows Subsystem for Linux`, then click OK to finish.

<p align="center">
  <img src="image/WSL.png" alt="WSL" />
</p>

#### 3️⃣ Create a user account in WSL: Launch the installed `Ubuntu`, wait for the setup process to finish, then enter `username` and `password` to create a new user.
<p align="center">
  <img src="image/create_ubuntu_account.png" alt="Create Ubuntu account" />
</p>

## ⚠️ On the first run of the project on Windows, open a WSL terminal and execute the following commands to start and verify Redis.

📌 Update the package list to ensure you get the latest version

```bash
sudo apt update
```

📌 Install Redis Server without manual confirmation (`-y` automatically agrees)
```bash
sudo apt install redis-server -y
```

📌 Run Redis in daemon mode so it can run continuously in the background
```bash
sudo redis-server --daemonize yes
```
📌 Verify that Redis is running
```bash
redis-cli ping
```
✅ If successful, it will return `PONG`






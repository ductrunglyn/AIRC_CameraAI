<div align="center">
  <div style="font-size: 36px;"><b>Smart Camera System</b></div>
  <div style="font-size: 14px;">EN | <a href="docs/README.vi.md">VN</a></div>
</div>

---

# 📖 Introduction
📌 **Smart Camera** is an intelligent surveillance solution leveraging AI technology to enhance security and management efficiency.  
The system ingests data from cameras, performs real-time analysis, and provides results through an intuitive web interface.

🔑 **Key Features**
- **Face Recognition:** Identify and distinguish individuals, supporting access control and attendance management.  
- **Abnormal Behavior Detection:** Define abnormal behaviors for each area and detect them in real time.  
- **Centralized Data Management:** Store video and metadata, enabling fast and accurate queries.  
- **Real-time Visualization:** Display live camera streams and statistical dashboards.  

🛠️ **Technology Stack**
- **Backend:** Express.js + TypeScript, FastAPI (Python + Uvicorn)  
- **Frontend:** React + TypeScript  
- **AI & Image Processing:** OpenCV, Facenet, Mediapipe Pose, LSTM, ...  
- **Real-time Processing:** Redis (data streaming and caching)  
- **Storage:** Cloudinary (media storage and management)  
- **Database:** MongoDB  

---

# 🏗️ System Architecture

### 📊 Workflow Diagram

<p align="center">
  <img src="./docs/image/work_flow.png" alt="System Workflow" />
</p>

### 🔄 Smart Camera System Workflow
1. **Cameras** send image/video data to the system.  
2. **Multi-task Model** processes the data for face recognition and behavior analysis.  
3. After processing:
   - Data is written to **Redis** for real-time visualization on the interface.  
   - Video files are saved and uploaded to **Cloudinary**.  
4. **Cloudinary** returns a **URL**, which along with other **outputs** (metadata, AI results) is converted into **JSON** format.  
5. All metadata and media URLs are stored in **MongoDB** for querying and management.  
6. **Frontend** retrieves data from Redis and MongoDB to display live streams and statistical reports.  

---

# 📂 Project Structure
```
/CameraAnNinh
├── backend/                   # Backend (Express.js + TypeScript)
├── frontend/                  # Frontend (React + TypeScript)
├── modules/                   # AI processing (Python + Uvicorn)
├── scripts/                   # Environment setup & test scripts
├── docs/                      # Project documentation
├── main.py                    # Entry point for AI module
├── requirements.txt           # Python dependencies
├── env.config.json            # Environment configuration
└── README.md                  # Project information & usage guide
```

# ⚙️ Installation


### 📋 Requirements

| Technology       | Version / Notes                                    |
|:------------------|:----------------------------------------------------------|
| Python        | [**3.9** ](https://www.python.org/downloads/)                                                 |
| Node.js       | [**≥20.17.0**](https://nodejs.org/en/download)                                              |
| Redis Server  | [Installation Guide](docs/WSL_and_Redis.md) |
| MongoDB       | Local instance or [MongoDB Atlas](https://www.mongodb.com/products/platform/atlas-database)                                 |
| Cloudinary    | [Sign up](https://cloudinary.com/) and configure API Key & Secret                          |

### 📥 Clone the repository

```bash
git clone https://github.com/ductrunglyn/CameraAnNinh.git
cd CameraAnNinh
```

### 🛠️ Install dependencies

- Backend:
```bash
cd backend && npm i
```

- Frontend:
```bash
cd frontend && npm i
```
- AI modules: 
```bash
pip install -r requirements.txt
```


# ▶️ Running the Application

⚠️ **Note**: Each service (Backend, Frontend, AI modules) must be run in **a separate terminal**. In addition, you need to open an extra terminal for **WSL**.

### 🚀 Development

- Backend: 
```bash
cd backend && npm run dev
```

- Frontend:
```bash
cd frontend && npm run dev
```

- AI modules:
```bash
uvicorn main:app --reload
```

### 📦 Deployment
- Backend: 
```bash
cd backend && npm run bulid && npm run start
```

- Frontend:
```bash
cd frontend && npm run bulid && npm run start
```

- AI modules:
```bash
uvicorn main:app
```

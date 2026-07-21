<h1 align="center">
  Smart Camera System  
  <div>EN | <a href="docs/doc_version/README.vi.md">VN</a></div>
</h1>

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
| Redis Server  | [Installation Guide](docs/doc_version/WSL_and_Redis.md) |
| MongoDB       | Local instance or [MongoDB Atlas](https://www.mongodb.com/products/platform/atlas-database)                                 |
| Cloudinary    | [Sign up](https://cloudinary.com/) and configure API Key & Secret                          |

### 📥 Clone the repository

```bash
git clone https://github.com/ductrunglyn/2026_SmartCameraSystem.git
cd 2026_SmartCameraSystem
```

### 📦 Download required assets from Google Drive

Model weights and `.env` files are **not stored in this repository** (GitHub size limits + security).
Download them from the project's Google Drive, then place each file into the folder listed below.

📁 **Google Drive:** https://drive.google.com/drive/folders/19uR8EupAvYZlarqMfwiA6V-ev5VwSscj

#### 1. Model weights — **required**

Easiest way — extract the bundle from the repository root, and every file lands in the right place:

```bash
tar -xzf SmartCamera_models.tar.gz -C .
```

Or place each file manually:

| File to download | Destination folder in repo | Used for |
|:---|:---|:---|
| `20180402-114759.pb` (92 MB) | `modules/multi_task/FaceRecognitionAIRC/Models/` | FaceNet embeddings |
| `best_10k_img.pt` (22 MB) | `modules/multi_task/Face_And_Person/best_weight/` | YOLO person + face detection |
| `AIRC_Face.pkl` (3.8 MB) | `modules/multi_task/FaceRecognitionAIRC/Models/` | Face identity classifier |
| `epoch=394-step=17774.ckpt` (212 KB) | `modules/multi_task/HumanActionRecognition/models/` | LSTM action recognition |

> Paths are defined in [`modules/multi_task/config.py`](modules/multi_task/config.py). Other weights
> (`yolov8m.pt`, `last_10k_img.pt`, `yolov8n-face.pt`, …) are **optional** — only needed for retraining.

#### 2. Environment files — **required**

| File to download | Destination folder in repo | Contains |
|:---|:---|:---|
| `.env` (backend) | `backend/` | `MONGO_DB_URL`, `PORT`, `JWT_*`, `FE_BASE_URL` |
| `.env` (frontend) | `frontend/` | `NEXT_PUBLIC_API_BASE_URL`, `PORT`, `NODE_ENV` |
| `.env` (AI modules) | `modules/` | `NEXT_PUBLIC_API_BASE_URL`, `CLOUDINARY_*` |
| `env.config.json` | *(repository root)* | Combined configuration |

> ⚠️ **Never commit these files or share them publicly** — they hold real database passwords, JWT
> secrets and Cloudinary API secrets. They are already listed in `.gitignore`. Keep the Drive folder
> **private**. If you don't have them, recreate from `backend/.env.example` and `frontend/.env.example`.

**Key settings to check after copying:**
- `AI_SERVER_URL` in `backend/.env` must match the port uvicorn runs on (default `http://127.0.0.1:1102`).
- `NEXT_PUBLIC_API_BASE_URL` in `frontend/.env` is used by the **browser** — when accessing from an
  external network, set it to the server's **public** IP/domain (not `localhost` or a LAN IP).

#### 3. `videos/` — not needed

Contains clips the system records at runtime (`segment_*.mp4`). The folder is recreated automatically.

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
uvicorn main:app --reload --port 1102
```

> ⚠️ The port **must match** `AI_SERVER_URL` used by the backend (default `http://127.0.0.1:1102`),
> otherwise camera check/start/stream will fail with a Bad Gateway error.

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
uvicorn main:app --port 1102
```

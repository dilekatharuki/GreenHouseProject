# Smart Micro-Greenhouse Monitoring Dashboard

A full-stack IoT system for real-time monitoring, AI-powered prediction, and analysis of greenhouse environmental conditions. The ESP32 microcontroller runs on-device (Edge AI) machine learning models and streams sensor data to AWS DynamoDB. A FastAPI backend exposes REST APIs consumed by a React dashboard.

---

## System Architecture

```
┌─────────────────────────────────────────────────────┐
│  ESP32 Firmware  (Arduino C++)                      │
│  ├─ DHT22        → Air Temperature + Humidity       │
│  ├─ Capacitive   → Soil Moisture (raw ADC 0-4095)   │
│  ├─ DS18B20      → Soil Temperature                 │
│  ├─ LDR GPIO 32  → Light Intensity (%)              │
│  ├─ edge_models.h → On-device Random Forest         │
│  │    ├─ 6-horizon soil moisture forecast (3 hrs)   │
│  │    └─ Anomaly detection (z-score + thresholds)   │
│  └─ MQTT (TLS 8883) → AWS IoT Core → DynamoDB      │
└─────────────────────────────────────────────────────┘
                         │
                   AWS IoT Core
                   Rule: StoreGreenhouseReadings
                   Topic: greenhouse/data
                         │
                   AWS DynamoDB
                   Table: GreenhouseReadings
                   Region: ap-southeast-2
                   Device: greenhouse-esp32
                         │
             ┌───────────┴───────────┐
             │ Real-time readings    │ Historical queries
             │ AWS API Gateway       │ boto3 direct
             │ /readings             │ (time-range queries)
             └───────────┬───────────┘
┌─────────────────────────────────────────────────────┐
│  Backend  (FastAPI + Python)  port 8000             │
│  ├─ /api/v1/sensors/*         Sensor history        │
│  ├─ /api/v1/dashboard/*       Overview, trends,     │
│  │                            predictive insights,  │
│  │                            alerts, stability     │
│  ├─ /api/v1/analytics/*       Statistics, clusters  │
│  ├─ /api/v1/chatbot/*         AI chatbot (Groq)     │
│  └─ /api/v1/auth/*            JWT login/signup      │
│                                                     │
│  ML Models (backend/app/ml/)                        │
│  ├─ predictor.py              Reads Edge AI fields  │
│  │                            from DynamoDB — no    │
│  │                            server-side inference │
│  ├─ anomaly_detector.py       IsolationForest       │
│  ├─ cluster_analyzer.py       KMeans clustering     │
│  └─ export_edge_models.py     Trains + exports 6    │
│                               RF models → C header  │
└─────────────────────────────────────────────────────┘
                         │
┌─────────────────────────────────────────────────────┐
│  Frontend  (React 18 + TypeScript + Vite)  port 5173│
│  ├─ Dashboard     Gauge cards, trend charts,        │
│  │                Predictive Insights (Edge AI),     │
│  │                Plant Health Score, Alerts         │
│  ├─ Sensors       Live readings table, comparison   │
│  │                chart with dual Y-axis, Min/Avg/Max│
│  ├─ Trends        Multi-sensor area charts          │
│  ├─ Alerts        Active alert log                  │
│  ├─ Chatbot       AI assistant (Groq)               │
│  └─ Settings      User preferences                  │
└─────────────────────────────────────────────────────┘
```

---

## Technology Stack

| Layer | Technology |
|---|---|
| Microcontroller | ESP32, Arduino C++, ArduinoJson, DHT, OneWire |
| Edge AI | m2cgen — Random Forest → pure C (no dependencies) |
| Cloud | AWS DynamoDB, AWS IoT Core (MQTT) |
| Backend | Python 3.11, FastAPI, Uvicorn, boto3, pandas, scikit-learn |
| Auth | JWT (python-jose), bcrypt, MongoDB (users collection) |
| AI Chatbot | Groq API, LangChain |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Charts | Recharts |
| State | TanStack React Query |

---

## Project Structure

```
GreenHouseProject/
├── esp32Firemware/
│   ├── updated_arduino_code/
│   │   ├── updated_arduino_code.ino   # Main firmware (flash this)
│   │   └── edge_models.h              # Auto-generated Edge AI header
│   └── edge_models.h                  # Copy (root-level)
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── sensors.py             # Sensor history endpoints
│   │   │   ├── dashboard.py           # Dashboard + predictive insights
│   │   │   ├── analytics.py           # Statistics + clustering
│   │   │   └── chatbot.py             # AI chatbot
│   │   ├── services/
│   │   │   ├── data_service.py        # DynamoDB read layer
│   │   │   ├── analytics_service.py   # Health score, alerts, stability
│   │   │   └── chatbot_service.py     # Groq-powered assistant
│   │   ├── ml/
│   │   │   ├── predictor.py           # Reads Edge AI forecast from DB
│   │   │   ├── export_edge_models.py  # Train + export RF → edge_models.h
│   │   │   ├── train_anomaly_model.py
│   │   │   ├── train_dryness_model.py
│   │   │   └── train_cluster_model.py
│   │   ├── config.py                  # Settings (env vars)
│   │   └── main.py
│   ├── requirements.txt
│   ├── run_server.py
│   └── .env                           # Secret keys (not committed)
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Sensors.tsx
│   │   │   ├── Trends.tsx
│   │   │   ├── Alerts.tsx
│   │   │   ├── Chatbot.tsx
│   │   │   └── Settings.tsx
│   │   ├── components/
│   │   │   ├── Layout.tsx
│   │   │   ├── CircularGauge.tsx      # Semicircle gauge (soil/temp/humidity)
│   │   │   └── LightGauge.tsx         # Linear bar gauge for light
│   │   ├── hooks/useGreenhouse.ts     # React Query hooks
│   │   └── services/greenhouse.service.ts
│   ├── package.json
│   └── vite.config.ts
│
├── Data/
│   └── final_greenhouse_dataset.csv   # Historical sensor data (43k rows)
├── output/
│   └── cleaned_dataset.csv
└── preprocessing/
    └── preprocess.py
```

---

## Edge AI — How It Works

The `edge_models.h` file is **auto-generated** by `backend/app/ml/export_edge_models.py`. It contains 6 Random Forest models converted to pure C (via m2cgen) — one per forecast horizon:

| Function | Predicts |
|---|---|
| `rf_predict_sm_30min(input)` | Soil moisture % in 30 min |
| `rf_predict_sm_60min(input)` | Soil moisture % in 60 min |
| `rf_predict_sm_90min(input)` | Soil moisture % in 90 min |
| `rf_predict_sm_120min(input)` | Soil moisture % in 120 min |
| `rf_predict_sm_150min(input)` | Soil moisture % in 150 min |
| `rf_predict_sm_180min(input)` | Soil moisture % in 180 min |

The ESP32 calls `edgePredict_DrynessMulti(...)` → fills `float edge_forecast[6]` → serialises into the JSON payload sent to DynamoDB. The backend `predictor.py` reads these fields directly — **no server-side ML inference**.

To regenerate the header after retraining:
```bash
cd backend
venv\Scripts\python app\ml\export_edge_models.py
```
Then reflash `esp32Firemware/updated_arduino_code/updated_arduino_code.ino` via Arduino IDE.

---

## Setup & Running

### 1. Backend

```bash
cd backend

# Create venv and install deps
python -m venv venv
venv\Scripts\pip install -r requirements.txt

# Create .env
copy .env.example .env   # then fill in your keys
```

**`.env` required keys:**
```
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=ap-southeast-2
DYNAMODB_TABLE_NAME=GreenhouseReadings
DYNAMODB_DEVICE_ID=greenhouse-esp32
MONGODB_URI=mongodb+srv://...   # for user auth
JWT_SECRET_KEY=...
GROQ_API_KEY=...
```

```bash
# Start backend
venv\Scripts\python run_server.py
# or
venv\Scripts\uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

API docs: http://localhost:8000/docs

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Dashboard: http://localhost:5173

### 3. ESP32

1. Open `esp32Firemware/updated_arduino_code/updated_arduino_code.ino` in Arduino IDE
2. Both `updated_arduino_code.ino` and `edge_models.h` must be in the same folder
3. Set your WiFi credentials and AWS IoT Core endpoint in the sketch (`awsEndpoint`)
4. Select board: **ESP32 Dev Module**, flash

---

## Sensor Wiring

| Sensor | ESP32 Pin |
|---|---|
| DHT22 (Temp + Humidity) | GPIO 4 |
| Soil Moisture (ADC) | GPIO 34 |
| DS18B20 Soil Temp (OneWire) | GPIO 5 |
| LDR Light (ADC) | GPIO 32 |

---

## DynamoDB JSON Payload (per reading)

```json
{
  "deviceId": "greenhouse-esp32",
  "timestamp": "2026-04-20T10:30:00Z",
  "soilMoisture": 2100,
  "temperature": 27.5,
  "humidity": 68.0,
  "soilTemperature": 24.3,
  "lightPercent": 45.0,
  "moisture_status": "optimal",
  "plant_health_score": 82,
  "edge_dryness_30min_pct": 52.4,
  "edge_fc_60": 51.1,
  "edge_fc_90": 49.8,
  "edge_fc_120": 48.5,
  "edge_fc_150": 47.2,
  "edge_fc_180": 46.0,
  "edge_dry_risk": false,
  "edge_anomaly_label": "Normal",
  "edge_anomaly_zscore": 0.84
}
```

---

## Dashboard Features

- **Gauge cards** — Soil Moisture, Air Temperature, Humidity, Light Intensity, Soil Temperature with colour-coded zones and live status badges
- **Predictive Insights** — 3-hour soil moisture forecast chart powered by on-device Edge AI (30 / 60 / 90 / 120 / 150 / 180 min horizons), dry risk alert, recommended action
- **Plant Health Score** — composite score from all 5 sensors
- **Environmental Stability Score** — variance-based stability metric over 24 h / 7 d / 30 d
- **Alerts & Notifications** — real-time threshold alerts (soil moisture, temperature, humidity)
- **Chatbot** — Groq-powered AI assistant with live sensor context

├── preprocessing/             # Data preprocessing
│   └── preprocess.py
└── docs/                      # Documentation
```

## 🚀 Quick Start

### Prerequisites
- Python 3.8+
- Node.js 16+
- npm or yarn

### Backend Setup

1. **Navigate to backend directory**
   ```bash
   cd backend
   ```

2. **Create virtual environment**
   ```bash
   python -m venv venv
   
   # Windows
   venv\Scripts\activate
   
   # Linux/Mac
   source venv/bin/activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure environment**
   ```bash
   # Copy example env file
   cp .env.example .env
   
   # Edit .env and add your API keys
   # OPENAI_API_KEY=your_key_here (optional for AI features)
   ```

5. **Run the backend**
   ```powershell
   venv\Scripts\python run_server.py
   ```

6. **Access API documentation**
   - Swagger UI: http://localhost:8000/api/v1/docs
   - ReDoc: http://localhost:8000/api/v1/redoc

### Frontend Setup (Next Step)

The frontend will be created using Create React App with TypeScript.

```bash
cd frontend
npx create-react-app . --template typescript
npm install recharts react-router-dom axios react-query tailwindcss
```

## 📊 API Endpoints

### Sensors
- `GET /api/v1/sensors/current` - Latest sensor readings
- `GET /api/v1/sensors/history` - Historical data
- `GET /api/v1/sensors/comparison` - Compare sensors
- `GET /api/v1/sensors/statistics` - Sensor statistics

### Dashboard
- `GET /api/v1/dashboard/overview` - Complete dashboard data
- `GET /api/v1/dashboard/trends` - Environmental trends
- `GET /api/v1/dashboard/alerts` - Active alerts
- `GET /api/v1/dashboard/recommendations` - Actionable recommendations

### Analytics
- `GET /api/v1/analytics/plant-health` - Plant health score
- `GET /api/v1/analytics/stress-timeline` - Stress events
- `GET /api/v1/analytics/predictions` - Predictive insights
- `GET /api/v1/analytics/anomalies` - Anomaly detection

### Chatbot
- `POST /api/v1/chatbot/chat` - Send message, get AI response
- `GET /api/v1/chatbot/suggested-questions` - Get question suggestions
- `GET /api/v1/chatbot/capabilities` - Chatbot capabilities

## 🎨 Design System

Based on Assignment 1 Figma prototype:
- **Primary Color**: Green (#2E7D32)
- **Status Colors**:
  - Green: Optimal
  - Yellow/Orange: Warning
  - Red: Critical
- **Typography**: Open Sans / Inter
- **Component Library**: Material-UI / Shadcn

## 🤖 AI Chatbot Features

The chatbot can:
- Answer questions about current sensor readings
- Explain environmental trends and patterns
- Provide plant care recommendations
- Identify anomalies and stress conditions
- Compare historical data
- Predict future environmental conditions
- Guide users through the dashboard

**Example Questions:**
- "What's the current soil moisture?"
- "Should I water my plants today?"
- "Why is my plant health score low?"
- "What caused the temperature spike yesterday?"
- "Is my greenhouse environment stable?"

## 🔧 Configuration

### Environment Variables (.env)

```env
# Application
ENVIRONMENT=development
DEBUG=True
API_PREFIX=/api/v1

# Database
DATABASE_URL=sqlite:///./greenhouse.db

# AI (Optional - for chatbot features)
OPENAI_API_KEY=your_openai_key
# OR
GOOGLE_API_KEY=your_google_key

# CORS
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173

# Server
HOST=0.0.0.0
PORT=8000
```

## 📈 Data Flow

1. **Data Collection**: Sensor data stored in `output/cleaned_dataset.csv`
2. **Backend Processing**: FastAPI loads and processes data
3. **Analytics Engine**: Calculates health scores, predictions, alerts
4. **API Layer**: Exposes data via RESTful endpoints
5. **Frontend**: Fetches and visualizes data
6. **AI Agent**: Provides conversational interface

## 🧪 Testing

```bash
# Backend tests (to be implemented)
cd backend
pytest

# Frontend tests
cd frontend
npm test
```

## 🚢 Deployment

### Backend Deployment Options
- **Railway**: Deploy with one click
- **Render**: Free tier available
- **Heroku**: Easy Python deployment
- **DigitalOcean App Platform**

### Frontend Deployment
- **Vercel**: Recommended for React
- **Netlify**: Great for static sites
- **GitHub Pages**: Free hosting

## 📚 Documentation

- [Assignment 1 - UX Design Report](./docs/Assignment1.pdf)
- [API Documentation](http://localhost:8000/api/v1/docs)
- [Dataset Description](./Data/README.md)

## 👥 Team Members

- **IT22915818** - Dilshan B.A.T - Home Dashboard & Soil Moisture
- **IT22356772** - Kaushalya L.B.S - Plant Health & Temperature
- **IT22916594** - Gunawardena D.T - Sensors Monitoring & Humidity
- **IT22334060** - Kuruppuarachchi A.C - Trends, Alerts & Settings

## 📝 License

This project is created for academic purposes (SLIIT IT4031 Assignment).

## 🤝 Contributing

1. Create feature branch
2. Make changes
3. Test thoroughly
4. Submit pull request

## 🐛 Known Issues

- Chatbot requires OpenAI/Google API key for full functionality
- Mock responses provided when LLM not configured
- Historical predictions use simplified linear models

## 🔮 Future Enhancements

- Machine learning models for better predictions
- Multi-greenhouse support
- Mobile app (React Native)
- Automated control system integration
- Historical data export
- Custom alert configurations

---

**Status**: ✅ Backend Complete | 🔄 Frontend In Progress | 🤖 AI Integration Ready

# API & MQTT Topics Documentation

## REST API Endpoints

### Authentication API (`/api/v1/auth`)

| Method | Endpoint | Request Payload | Response | Description |
|--------|----------|-----------------|----------|-------------|
| **POST** | `/signup` | `{ "name": string, "email": string, "password": string }` | `{ "access_token": string, "token_type": "bearer", "user": {...} }` | Register a new user account |
| **POST** | `/login` | `{ "email": string, "password": string }` | `{ "access_token": string, "token_type": "bearer", "user": {...} }` | Authenticate user and get JWT token |
| **GET** | `/me` | Headers: `Authorization: Bearer <token>` | `{ "id": string, "name": string, "email": string, "created_at": datetime }` | Get current user profile |
| **PUT** | `/me` | `{ "name": string, "email": string }` | `{ "id": string, "name": string, "email": string }` | Update user profile |
| **PUT** | `/me/password` | `{ "current_password": string, "new_password": string }` | `{ "detail": "Password changed successfully" }` | Change user password |
| **PUT** | `/me/notifications` | `{ "critical_alerts": bool, "warning_alerts": bool, ... }` | User object with updated notifications | Update notification preferences |
| **PUT** | `/me/thresholds` | `{ "soil_moisture_min": number, "temperature_max": number, ... }` | User object with updated thresholds | Update alert thresholds |

---

### Sensor Data API (`/api/v1/sensors`)

| Method | Endpoint | Query Parameters | Response | Description |
|--------|----------|------------------|----------|-------------|
| **GET** | `/current` | — | `{ "timestamp": ISO8601, "sensors": { "soil_moisture": {...}, "temperature": {...}, ... } }` | Get latest readings from all sensors |
| **GET** | `/history` | `days=7` (default) | `{ "readings": [{timestamp, soilMoisture, temperature, ...}], "count": number }` | Get historical sensor data for specified period |
| **GET** | `/comparison` | `days=7`, `sensors=soil_moisture,temperature` | `{ "comparison": {sensor_name: [readings]}, "stats": {...} }` | Compare multiple sensors over time period |
| **GET** | `/statistics` | `days=7`, `sensor=soil_moisture` | `{ "sensor": string, "min": number, "max": number, "avg": number, "std": number }` | Get sensor statistics (min, max, avg, std dev) |
| **GET** | `/export` | `format=csv\|json`, `days=7\|30\|all` | CSV/JSON file download | Export sensor data as CSV or JSON file |

**Example Response for `/current`:**
```json
{
  "timestamp": "2026-05-01T14:32:15Z",
  "sensors": {
    "soil_moisture": {
      "value": 1850,
      "status": "optimal",
      "unit": "%"
    },
    "temperature": {
      "value": 28.5,
      "status": "normal",
      "unit": "°C"
    },
    "humidity": {
      "value": 65.3,
      "status": "normal",
      "unit": "%"
    }
  }
}
```

---

### Dashboard API (`/api/v1/dashboard`)

| Method | Endpoint | Query Parameters | Response | Description |
|--------|----------|------------------|----------|-------------|
| **GET** | `/overview` | — | `{ "current_readings": {...}, "environmental_trends": {...}, "plant_health": {...}, "alerts": [...], ... }` | Complete dashboard data — all metrics, trends, alerts, health score |
| **GET** | `/alerts` | `active_only=true`, `limit=10` | `{ "total": number, "alerts": [{type, sensor, message, value, action}] }` | Get current or historical alerts |
| **GET** | `/recommendations` | — | `{ "recommendations": [{category, priority, action, reason}] }` | Get actionable recommendations based on sensor data |
| **GET** | `/environmental-stability` | `period=7d\|24h\|30d` | `{ "stability_score": 0-100, "interpretation": "Stable"\|"Moderately Stable"\|"Unstable", "breakdown": {...} }` | Calculate environmental stability score |

---

### Analytics API (`/api/v1/analytics`)

| Method | Endpoint | Query Parameters | Response | Description |
|--------|----------|------------------|----------|-------------|
| **GET** | `/plant-health` | — | `{ "score": 0-100, "factors": {...}, "status": string }` | Calculate plant health score from all metrics |
| **GET** | `/stress-timeline` | `days=7` (1-30) | `{ "total_stress_events": number, "timeline": {date: [events]}, "summary": {...} }` | Get stress events grouped by day (last 7 days default) |
| **GET** | `/predictions` | — | `{ "status": "dry_soon"\|"low"\|"stable", "forecast": [...], "chart_points": [...] }` | Get dryness predictions from Edge AI models (6 forecast horizons) |
| **GET** | `/correlations` | `period=7d` | `{ "correlations": [{variable1, variable2, correlation_coefficient}] }` | Analyze correlations between environmental variables |
| **GET** | `/anomalies` | `sensor=null`, `sensitivity=1.5` (1.0-3.0) | `{ "anomalies": [{timestamp, sensor, value, zscore, label}], "count": number }` | Detect anomalies using IsolationForest ML model |
| **GET** | `/optimal-ranges` | — | `{ "soil_moisture": {min, optimal, max}, "temperature": {...}, ... }` | Get learned optimal ranges for each sensor |
| **GET** | `/behavior-clusters` | — | `{ "clusters": number, "cluster_centers": [...], "cluster_labels": [...] }` | Get KMeans clustering of sensor behavior patterns |

**Example Response for `/predictions`:**
```json
{
  "status": "stable",
  "forecast": [
    {"horizon_min": 30, "dryness_pct": 38.3},
    {"horizon_min": 60, "dryness_pct": 40.1},
    {"horizon_min": 90, "dryness_pct": 41.5},
    {"horizon_min": 120, "dryness_pct": 43.2},
    {"horizon_min": 150, "dryness_pct": 45.0},
    {"horizon_min": 180, "dryness_pct": 46.7}
  ],
  "chart_points": [...]
}
```

---

### Chatbot API (`/api/v1/chatbot`)

| Method | Endpoint | Request Payload | Response | Description |
|--------|----------|-----------------|----------|-------------|
| **POST** | `/chat` | `{ "message": string, "session_id": string\|null }` | `{ "response": string, "session_id": string, "data": {...}, "suggested_questions": [strings] }` | Ask AI chatbot questions about greenhouse data |
| **GET** | `/suggested-questions` | — | `{ "questions": [string, string, ...] }` | Get suggested questions user can ask the chatbot |
| **GET** | `/capabilities` | — | `{ "capabilities": [string, ...], "models_used": [...] }` | Get chatbot capabilities and available query types |
| **DELETE** | `/session/{session_id}` | — | `{ "detail": "Session deleted" }` | Clear chatbot session history |

---

## MQTT Topics

### Data Publishing (ESP32 → AWS IoT Core)

| Topic | Payload | Frequency | Description |
|-------|---------|-----------|-------------|
| **`greenhouse/data`** | See payload structure below | Every 5 minutes | ESP32 publishes complete sensor readings + Edge AI predictions |

**Payload Structure (JSON):**
```json
{
  "deviceId": "greenhouse-esp32",
  "timestamp": "2026-05-01T14:32:15Z",
  "temperature": 28.5,
  "humidity": 65.3,
  "soilMoisture": 1850,
  "soilTemperature": 26.4,
  "lightPercent": 45.2,
  "moisture_status": "optimal",
  "temperature_status": "normal",
  "light_condition": "moderate",
  "plant_health_score": 82,
  "stress_level": "low",
  "alert_level": "normal",
  "recommendation": "Continue current watering schedule",
  "edge_dryness_30min_pct": 38.3,
  "edge_fc_60": 40.1,
  "edge_fc_90": 41.5,
  "edge_fc_120": 43.2,
  "edge_fc_150": 45.0,
  "edge_fc_180": 46.7,
  "edge_dry_risk": false,
  "edge_anomaly_label": "Normal",
  "edge_anomaly_zscore": 0.42
}
```

**Field Descriptions:**
- `deviceId` — Registered IoT thing name
- `timestamp` — ISO 8601 UTC timestamp of reading
- **Sensor values:** `temperature` (°C), `humidity` (%), `soilMoisture` (raw ADC 0-4095), `soilTemperature` (°C), `lightPercent` (0-100)
- **Status fields:** computed by ESP32 firmware based on sensor values
- **Edge AI predictions:** 6 dryness forecasts (30/60/90/120/150/180 min ahead), anomaly detection output

### AWS IoT Core Rule

**Rule Name:** `StoreGreenhouseReadings`  
**Topic Pattern:** `greenhouse/data`  
**SQL Query:** `SELECT * FROM 'greenhouse/data'`  
**Action:** Direct write to DynamoDB table `GreenhouseReadings`

---

## Authentication

All endpoints except `/auth/signup` and `/auth/login` require JWT token in header:

```
Authorization: Bearer <access_token>
```

**Token Details:**
- **Type:** JWT (HS256)
- **Expiry:** 24 hours (configurable via `JWT_EXPIRE_MINUTES`)
- **Payload:** `{ "sub": user_id, "exp": expiry_timestamp }`

---

## Error Responses

All endpoints return standard error format:

```json
{
  "detail": "Error message describing what went wrong"
}
```

**Common HTTP Status Codes:**
- `200` — Success
- `201` — Created (signup)
- `400` — Bad request (invalid input)
- `401` — Unauthorized (missing/invalid token)
- `404` — Not found (resource doesn't exist)
- `500` — Server error

---

## Data Flow Architecture

```
ESP32 (Edge Processing)
    ↓
MQTT Publish → greenhouse/data
    ↓
AWS IoT Core (Topic Rule)
    ↓
DynamoDB (Raw Storage)
    ↓
Backend (FastAPI)
    ├─ Reads latest via API Gateway: /readings
    ├─ Historical queries via boto3
    └─ Serves React Frontend
    ↓
Frontend (React 18)
    ├─ Dashboard (overview)
    ├─ Sensors (live/historical)
    ├─ Analytics (predictions, clusters)
    ├─ Alerts (active/history)
    └─ Chatbot (LLM queries)
```

---

## Rate Limiting & Performance

- **Latest readings (`/sensors/current`)** — cached for 3 seconds (to avoid hammering API Gateway)
- **Historical queries** — 5-minute cache on time-range queries
- **MQTT publish rate** — ESP32 publishes every ~5 minutes
- **Max concurrent connections** — No explicit limit (AWS IoT Core handles scaling)


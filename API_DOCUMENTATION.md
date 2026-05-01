# Smart Micro-Greenhouse Dashboard — API & MQTT Topics

Complete reference guide for all REST API endpoints and MQTT topics used in the system.

---

## 1. MQTT Topics (ESP32 → AWS IoT Core)

| Protocol | Topic | Payload | Description |
|---|---|---|---|
| **MQTT TLS 8883** | `greenhouse/data` | JSON object (sensor + Edge AI fields) | ESP32 publishes complete sensor readings + Edge AI predictions every 30–60 seconds |
| | | `{ deviceId, timestamp, temperature, humidity, soilMoisture, soilTemperature, lightPercent, edge_dryness_30min_pct, edge_fc_60..180, edge_anomaly_label, edge_anomaly_zscore, ... }` | Full payload with all raw + computed fields |

**AWS IoT Core Configuration:**
- Endpoint: `a1qfh7lowtmso-ats.iot.ap-southeast-2.amazonaws.com`
- Region: `ap-southeast-2`
- Registered Thing: `greenhouse-esp32`
- Routing Rule: `StoreGreenhouseReadings` → DynamoDB `GreenhouseReadings` table (no Lambda processing)

---

## 2. AWS API Gateway (Real-time Readings)

| Method | Endpoint | Query/Body | Response | Description |
|---|---|---|---|---|
| **GET** | `/readings` | None | `[ { deviceId, timestamp, temperature, humidity, soilMoisture, ... } ]` | Fetch latest sensor reading via AWS API Gateway (returns array, sorted newest-first) |

**Endpoint URL:** `https://ooe38qd7ok.execute-api.ap-southeast-2.amazonaws.com/readings`

---

## 3. Backend REST API — `/api/v1/` Prefix

### Authentication Endpoints

| Method | Endpoint | Request Body | Response | Description |
|---|---|---|---|---|
| **POST** | `/auth/signup` | `{ name, email, password }` | `{ access_token, token_type, user: { id, name, email } }` | Register new user account |
| **POST** | `/auth/login` | `{ email, password }` | `{ access_token, token_type, user: { id, name, email } }` | Login and receive JWT token |
| **GET** | `/auth/me` | Header: `Authorization: Bearer {token}` | `{ id, name, email, notifications, thresholds, created_at }` | Get current user profile |
| **PUT** | `/auth/me` | `{ name, email }` | `{ id, name, email, ... }` | Update user profile |
| **PUT** | `/auth/me/password` | `{ current_password, new_password }` | `{ message: "Password updated" }` | Change password |
| **PUT** | `/auth/me/notifications` | `{ critical_alerts, warning_alerts, daily_summary, weekly_report, recommended_actions }` | `{ message: "Saved" }` | Update notification preferences |
| **PUT** | `/auth/me/thresholds` | `{ soil_moisture_min, temperature_max, humidity_min, humidity_max, light_min }` | `{ message: "Saved" }` | Update alert thresholds |

### Dashboard Endpoints

| Method | Endpoint | Query Parameters | Response | Description |
|---|---|---|---|---|
| **GET** | `/dashboard/overview` | None | `{ current_readings, environmental_trends, plant_health, stress_timeline, predictive_insights, alerts, recommendations }` | Complete dashboard overview — all key metrics in one call |
| **GET** | `/dashboard/environmental-stability` | `period: "24h\|7d\|30d"` (default: 7d) | `{ stability_score: 0–100, interpretation: "Stable\|Moderately Stable\|Unstable", breakdown: { ... } }` | Environmental stability score based on variance |
| **GET** | `/dashboard/trends` | `period: "24h\|7d\|30d"`, `granularity: "1hour\|1day"` | `[ { timestamp, temperature, humidity, soilMoisture, lightPercent } ]` | Historical trends for line charts |
| **GET** | `/dashboard/alerts` | `active_only: true\|false` (default: true), `limit: 1–100` (default: 10) | `{ total, alerts: [ { type, sensor, message, value, threshold, action } ] }` | Environmental alerts — current or historical |
| **GET** | `/dashboard/predictive-insights` | None | `{ dryness_forecast: { 30min, 60min, 90min, 120min, 150min, 180min }, status, recommendation }` | Edge AI dryness predictions (6 forecasts) |
| **GET** | `/dashboard/recommendations` | None | `[ { category, priority: "high\|medium\|low", action, reason } ]` | Actionable recommendations based on current state |

### Sensors Endpoints

| Method | Endpoint | Query Parameters | Response | Description |
|---|---|---|---|---|
| **GET** | `/sensors/current` | None | `{ timestamp, soilMoisture, temperature, humidity, lightPercent, soilTemperature, plant_health_score, stress_level, alert_level, recommendation, edge_* }` | Current (latest) sensor reading |
| **GET** | `/sensors/history` | `sensor: "temperature\|humidity\|soilMoisture\|..."` (optional), `hours: 1–720` (default: 24), `interval: "1min\|5min\|1hour\|1day"` (default: 5min) | `[ { timestamp, value, status } ]` | Historical sensor readings with optional aggregation |
| **GET** | `/sensors/comparison` | `sensors: "temp,humidity,soilMoisture"` (required, comma-separated), `hours: 1–720` (default: 24) | `{ sensors: { temperature: [...], humidity: [...], ... } }` | Multi-sensor comparison data for dual-axis charts |
| **GET** | `/sensors/statistics` | `sensor: "temperature\|humidity\|..."` (required), `period: "24h\|7d\|30d"` (default: 24h) | `{ min, max, avg, median, std_dev, count, sensor, period }` | Statistical summary (Min/Avg/Max/StdDev) |
| **GET** | `/sensors/export` | `format: "csv\|json"` (default: csv), `days: "1\|7\|30\|all"` (default: 7) | File download (CSV or JSON) | Download sensor data as CSV or JSON file |

### Analytics Endpoints

| Method | Endpoint | Query Parameters | Response | Description |
|---|---|---|---|---|
| **GET** | `/analytics/plant-health` | None | `{ health_score: 0–100, factors: { soil_moisture, temperature, humidity, light }, interpretation, critical_issues: [ ... ] }` | Comprehensive plant health assessment |
| **GET** | `/analytics/stress-timeline` | `days: 1–30` (default: 7) | `{ period: "Last X days", timeline: { "2026-05-01": [ { timestamp, stressors, severity } ] }, summary: { days_with_stress, days_analyzed } }` | Timeline of stress events by day |
| **GET** | `/analytics/predictions` | None | `{ dryness_forecast, anomaly_risk, recommendations }` | ML-based predictive insights |
| **GET** | `/analytics/correlations` | `period: "7d\|30d\|90d"` (default: 7d) | `{ period, correlations: { "temperature-humidity": 0.85, ... } }` | Correlation matrix between sensors |
| **GET** | `/analytics/anomalies` | `sensor: "temperature\|humidity\|..."` (optional), `sensitivity: 1.0–3.0` (default: 1.5) | `{ anomalies: [ { timestamp, sensor, value, z_score, label } ] }` | Detected anomalies using Isolation Forest + z-score |
| **GET** | `/analytics/optimal-ranges` | None | `{ soilMoisture: { min, max, optimal }, temperature: { ... }, ... }` | Learned optimal ranges for each sensor |
| **GET** | `/analytics/learned-thresholds` | None | `{ low_threshold, normal_min, normal_max, high_threshold }` for each sensor | Thresholds learned from historical data |
| **GET** | `/analytics/behavior-clusters` | None | `{ clusters: [ { id, size, characteristics } ], optimal_cluster_id }` | KMeans clusters of greenhouse behavior patterns |

### Chatbot Endpoints

| Method | Endpoint | Request Body | Response | Description |
|---|---|---|---|---|
| **POST** | `/chatbot/chat` | `{ question: "...", session_id: "..." }` | `{ answer, session_id, sources: [ ... ], confidence }` | Ask greenhouse AI chatbot (powered by Groq LLM) |
| **GET** | `/chatbot/suggested-questions` | None | `[ "Why is soil moisture low?", "How can I improve plant health?", ... ]` | Get suggested questions for the chatbot |
| **DELETE** | `/chatbot/session/{session_id}` | None | `{ message: "Session ended" }` | End a chatbot session |
| **GET** | `/chatbot/capabilities` | None | `{ capabilities: [ "Diagnose issues", "Recommend actions", ... ], supported_languages: [ "en", ... ] }` | List chatbot capabilities |

---

## 4. Request / Response Examples

### MQTT Publish (ESP32 → AWS IoT Core)

**Topic:** `greenhouse/data`

**Payload:**
```json
{
  "deviceId": "greenhouse-esp32",
  "timestamp": "2026-05-01T10:30:45Z",
  "temperature": 28.5,
  "humidity": 65.3,
  "soilMoisture": 1850,
  "soilTemperature": 25.2,
  "lightPercent": 45.0,
  "edge_dryness_30min_pct": 42.1,
  "edge_fc_60": 40.5,
  "edge_fc_90": 38.2,
  "edge_fc_120": 35.8,
  "edge_fc_150": 33.5,
  "edge_fc_180": 31.0,
  "edge_dry_risk": false,
  "edge_anomaly_label": "Normal",
  "edge_anomaly_zscore": 0.45,
  "moisture_status": "Optimal",
  "temperature_status": "Normal",
  "light_condition": "Moderate",
  "plant_health_score": 82,
  "stress_level": "Low",
  "alert_level": "Normal",
  "recommendation": "Conditions are optimal"
}
```

### GET `/api/v1/sensors/current`

**Response (200 OK):**
```json
{
  "timestamp": "2026-05-01T10:30:45Z",
  "soilMoisture": 1850,
  "temperature": 28.5,
  "humidity": 65.3,
  "lightPercent": 45.0,
  "soilTemperature": 25.2,
  "plant_health_score": 82,
  "stress_level": "Low",
  "alert_level": "Normal",
  "recommendation": "Conditions are optimal",
  "edge_dryness_30min_pct": 42.1,
  "edge_fc_60": 40.5,
  "edge_fc_90": 38.2,
  "edge_fc_120": 35.8,
  "edge_fc_150": 33.5,
  "edge_fc_180": 31.0,
  "edge_dry_risk": false,
  "edge_anomaly_label": "Normal",
  "edge_anomaly_zscore": 0.45
}
```

### POST `/api/v1/auth/login`

**Request:**
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123"
}
```

**Response (200 OK):**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "user": {
    "id": "user-123",
    "name": "John Doe",
    "email": "user@example.com",
    "created_at": "2026-01-15T08:00:00Z"
  }
}
```

### GET `/api/v1/dashboard/predictive-insights`

**Response (200 OK):**
```json
{
  "dryness_forecast": {
    "30min": 38.3,
    "60min": 35.2,
    "90min": 32.1,
    "120min": 29.5,
    "150min": 27.8,
    "180min": 26.5
  },
  "status": "stable",
  "recommendation": "No intervention needed; soil moisture will remain in optimal range"
}
```

---

## 5. Authentication

All endpoints except `/auth/signup` and `/auth/login` require JWT token in header:

```
Authorization: Bearer <access_token>
```

Token expires in 7 days (configured in `settings.JWT_EXPIRE_DAYS`).

---

## 6. Error Responses

All errors follow standard HTTP status codes:

| Status | Meaning | Example |
|---|---|---|
| `200` | OK | Successful GET/PUT request |
| `201` | Created | Successful POST (signup) |
| `400` | Bad Request | Invalid query parameters, missing fields |
| `401` | Unauthorized | Missing or invalid JWT token |
| `404` | Not Found | Endpoint/resource doesn't exist |
| `500` | Internal Server Error | DynamoDB unavailable, service error |

**Error Response Format:**
```json
{
  "detail": "Error message describing what went wrong"
}
```

---

## 7. Data Storage & Retrieval Flow

```
ESP32 (Edge AI)
    ↓ MQTT publish to greenhouse/data
AWS IoT Core (Topic: greenhouse/data)
    ↓ IoT Rule: StoreGreenhouseReadings
DynamoDB (Table: GreenhouseReadings)
    ├─ Partition Key: deviceId
    ├─ Sort Key: timestamp
    └─ 63,709+ items stored
    
Backend FastAPI (port 8000)
    ├─ Real-time reads → AWS API Gateway (/readings)
    └─ Historical queries → DynamoDB direct (boto3)
    
Frontend React (port 5173)
    ├─ GET /api/v1/sensors/current
    ├─ GET /api/v1/dashboard/trends
    ├─ GET /api/v1/analytics/stress-timeline
    └─ GET /api/v1/sensors/export
```

---

## 8. Caching Strategy

- **Latest readings:** 3-second cache (prevents repeated API Gateway calls)
- **Trends/History:** 5-minute cache (DynamoDB queries)
- **Analytics:** 10-minute cache (computed values)

Cache keys: `latest_readings`, `qtr:deviceId:start:end`, `stress_timeline_7`, etc.

---

**Last Updated:** May 1, 2026  
**API Version:** v1  
**Backend:** FastAPI + Python 3.11  
**Cloud:** AWS (IoT Core, DynamoDB, API Gateway)

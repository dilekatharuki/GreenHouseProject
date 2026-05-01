# Smart Micro-Greenhouse Monitoring Dashboard
## API & MQTT Topics Documentation

**Version:** 1.0  
**Date:** May 2026  
**Base URL:** `http://localhost:8000/api/v1`  
**Authentication:** JWT Bearer Token (see Auth endpoints)

---

## Table of Contents
1. [Authentication API](#authentication-api)
2. [Sensors API](#sensors-api)
3. [Dashboard API](#dashboard-api)
4. [Analytics API](#analytics-api)
5. [Chatbot API](#chatbot-api)
6. [MQTT Topics](#mqtt-topics)

---

## Authentication API

### User Registration
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| POST | `/auth/signup` | `{ email: string, password: string, name: string }` | `{ access_token: string, token_type: string, user: object }` | Create new user account |

### User Login
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| POST | `/auth/login` | `{ email: string, password: string }` | `{ access_token: string, token_type: string, user: object }` | Authenticate user and get JWT token |

### Get Current User
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/auth/me` | Headers: `Authorization: Bearer {token}` | `{ id: string, email: string, name: string, notifications: object, thresholds: object }` | Retrieve current logged-in user profile |

### Update User Profile
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| PUT | `/auth/me` | `{ name: string, email: string }` | `{ id: string, email: string, name: string }` | Update user name and email |

### Change Password
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| PUT | `/auth/me/password` | `{ current_password: string, new_password: string }` | `{ message: "Password updated successfully" }` | Change user password (min. 6 chars) |

### Update Notification Preferences
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| PUT | `/auth/me/notifications` | `{ critical_alerts: bool, warning_alerts: bool, daily_summary: bool, weekly_report: bool, recommended_actions: bool }` | `{ notifications: object }` | Modify notification settings |

### Update Alert Thresholds
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| PUT | `/auth/me/thresholds` | `{ soil_moisture_min: number, temperature_max: number, humidity_min: number, humidity_max: number, light_min: number }` | `{ thresholds: object }` | Set custom alert thresholds |

---

## Sensors API

### Get Current Sensor Readings
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/sensors/current` | None | `{ timestamp: string, soilMoisture: number, temperature: number, humidity: number, lightPercent: number, soilTemperature: number, ... }` | Latest real-time sensor readings from API Gateway |

### Get Sensor History
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/sensors/history` | Query: `sensor?=string, hours?=24, interval?=5min` | `{ sensor: string, interval: string, data: [{ timestamp: string, value: number }] }` | Historical sensor data for specified period |

### Get Sensor Statistics
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/sensors/statistics` | Query: `sensor=string, period=24h` | `{ sensor: string, period: string, min: number, max: number, mean: number, std: number, p25: number, p50: number, p75: number }` | Statistical analysis (min, max, mean, std dev, percentiles) |

### Compare Multiple Sensors
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/sensors/comparison` | Query: `sensors=soilMoisture,temperature,humidity, start_date?, end_date?` | `{ sensors: [string], comparison: { [sensor]: [{ timestamp: string, value: number }] } }` | Compare trend lines for multiple sensors |

### Export Sensor Data
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/sensors/export` | Query: `format=csv\|json, days=1\|7\|30\|all` | File (CSV/JSON) | Download sensor data as CSV or JSON file |

---

## Dashboard API

### Get Dashboard Overview
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/dashboard/overview` | None | `{ current_readings: object, environmental_trends: object, plant_health: object, stress_timeline: object, predictive_insights: object, alerts: [object], recommendations: [object] }` | Complete dashboard data in one call |

### Get Environmental Stability
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/dashboard/environmental-stability` | Query: `period=24h\|7d\|30d` | `{ stability_score: number, interpretation: string, breakdown: { consistency: number, variance: number } }` | Environmental stability score (0-100) |

### Get Environmental Trends
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/dashboard/trends` | Query: `period=24h\|7d\|30d, granularity=1hour\|1day` | `{ period: string, granularity: string, trends: { temperature: [], humidity: [], soilMoisture: [] } }` | Historical trend data for charting |

### Get Active Alerts
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/dashboard/alerts` | Query: `active_only?=true, limit?=10` | `{ total: number, alerts: [{ type: string, sensor: string, message: string, value: number, action: string }] }` | List of active environmental alerts |

### Get Recommendations
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/dashboard/recommendations` | None | `{ timestamp: string, recommendations: [{ category: string, priority: string, action: string }] }` | Actionable recommendations based on current conditions |

### Get Predictive Insights
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/dashboard/predictive-insights` | None | `{ status: string, forecast: [number], next_watering: string, confidence: number }` | ML-based soil dryness forecast (3-hour horizon) |

---

## Analytics API

### Calculate Plant Health Score
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/plant-health` | None | `{ health_score: number, factors: { moisture: number, temperature: number, humidity: number, light: number }, interpretation: string }` | Comprehensive plant health metric (0-100) |

### Get Stress Timeline
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/stress-timeline` | Query: `days=1-30, default=7` | `{ period: string, timeline: { [date]: [{ timestamp: string, stressors: [], severity: number }] }, summary: { days_with_stress: number, days_analyzed: number } }` | Stress events grouped by day |

### Get Predictions
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/predictions` | None | `{ prediction_type: string, values: [number], confidence: number, explanation: string }` | Predictive insights (temperature, moisture forecasts) |

### Analyze Correlations
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/correlations` | Query: `period=7d\|30d` | `{ period: string, correlations: { [sensor_pair]: number } }` | Correlation matrix between environmental variables |

### Detect Anomalies
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/anomalies` | Query: `sensor?=string, sensitivity?=1.5` | `{ sensor: string, sensitivity: number, anomalies_detected: number, anomalies: [{ timestamp: string, value: number, zscore: number }] }` | Outlier detection using IQR & z-score methods |

### Get ML-Detected Anomalies
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/anomalies-ml` | Query: `hours=1-720, default=48` | `{ hours: number, anomalies_detected: number, anomalies: [{ timestamp: string, features: object, anomaly_score: number }] }` | IsolationForest-based anomaly detection |

### Get Learned Thresholds
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/learned-thresholds` | None | `{ learned_thresholds: { [sensor]: { optimal_min: number, optimal_max: number } } }` | ML-learned optimal ranges from historical data |

### Analyze Behavior Clusters
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/behavior-clusters` | Query: `hours=1-720, default=168` | `{ hours: number, clusters: number, cluster_profiles: [{ id: number, characteristics: object, frequency: number }] }` | K-means clustering of environmental patterns |

### Get Optimal Ranges
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/analytics/optimal-ranges` | None | `{ ranges: { soil_moisture: {}, temperature: {}, humidity: {}, light_intensity: {}, soil_temperature: {} } }` | Recommended optimal sensor ranges for plant health |

---

## Chatbot API

### Send Chat Message
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| POST | `/chatbot/chat` | `{ message: string, session_id?: string, conversation_history?: [] }` | `{ response: string, session_id: string, data_references: [string], suggested_follow_ups: [string] }` | Send message to AI assistant, get conversational response |

### Get Suggested Questions
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/chatbot/suggested-questions` | None | `{ suggestions: [{ question: string, category: string, relevance: number }] }` | Contextual question suggestions based on current data |

### Get Chatbot Capabilities
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| GET | `/chatbot/capabilities` | None | `{ capabilities: [string], example_questions: [string] }` | List of chatbot functions and example queries |

### Clear Chat Session
| Method | Endpoint | Request | Response | Description |
|--------|----------|---------|----------|-------------|
| DELETE | `/chatbot/session/{session_id}` | Path: `session_id=string` | `{ message: "Session cleared" }` | Clear conversation history for a session |

---

## MQTT Topics

### ESP32 → Cloud (Publishing)

| Topic | Payload Format | Frequency | Description |
|-------|-----------------|-----------|-------------|
| `greenhouse/data` | `{ timestamp: ISO8601, deviceId: "greenhouse-esp32", soilMoisture: number, temperature: number, humidity: number, lightPercent: number, soilTemperature: number, edge_dryness_30min_pct: number, edge_fc_60: number, edge_fc_90: number, edge_fc_120: number, edge_fc_150: number, edge_fc_180: number, edge_dry_risk: boolean, edge_anomaly_label: string, edge_anomaly_zscore: number }` | 5 min | **Main data topic** - Sensor readings + Edge AI predictions published by ESP32 to AWS IoT Core. Includes: raw sensor values, 6-hour dryness forecasts (30/60/90/120/150/180 min), anomaly labels, z-scores |

### AWS IoT Core → DynamoDB (Routing)

| Rule | Source Topic | Action | Destination | Description |
|------|--------------|--------|-------------|-------------|
| `StoreGreenhouseReadings` | `greenhouse/data` | DynamoDB `PutItem` | `GreenhouseReadings` table | IoT Rule that routes all `greenhouse/data` messages directly to DynamoDB for persistent storage |

### AWS API Gateway → Backend → Frontend (REST)

| Endpoint | Method | Real-time Purpose | Description |
|----------|--------|------------------|-------------|
| `https://ooe38qd7ok.execute-api.ap-southeast-2.amazonaws.com/readings` | GET | Latest sensor reading | Returns newest reading from DynamoDB, used by `/sensors/current` endpoint for **real-time dashboard updates** |

---

## Request/Response Examples

### Example 1: Get Current Readings
```bash
curl -X GET http://localhost:8000/api/v1/sensors/current \
  -H "Authorization: Bearer {jwt_token}"
```

**Response (200 OK):**
```json
{
  "timestamp": "2026-05-01T14:32:15Z",
  "soilMoisture": 1895,
  "temperature": 32,
  "humidity": 71.8,
  "lightPercent": 24,
  "soilTemperature": 28.6875,
  "edge_dryness_30min_pct": 38.3,
  "edge_fc_60": 26.9,
  "edge_fc_90": 27.0,
  "edge_fc_120": 41.6,
  "edge_fc_150": 43.3,
  "edge_fc_180": 46.7,
  "edge_dry_risk": false,
  "edge_anomaly_label": "Critical",
  "edge_anomaly_zscore": 1.54,
  "plant_health_score": 70
}
```

### Example 2: Get Active Alerts
```bash
curl -X GET "http://localhost:8000/api/v1/dashboard/alerts?limit=5" \
  -H "Authorization: Bearer {jwt_token}"
```

**Response (200 OK):**
```json
{
  "total": 1,
  "alerts": [
    {
      "type": "critical",
      "sensor": "Soil Moisture",
      "message": "Soil moisture is critically low",
      "value": 1200,
      "threshold": 1200,
      "action": "Water plants immediately"
    }
  ]
}
```

### Example 3: Chat with AI
```bash
curl -X POST http://localhost:8000/api/v1/chatbot/chat \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {jwt_token}" \
  -d '{
    "message": "What is the current soil moisture level?",
    "session_id": "user123"
  }'
```

**Response (200 OK):**
```json
{
  "response": "The current soil moisture level is 1,895 units (raw ADC). This is within the optimal range of 1,000–2,500. Your plants have adequate moisture.",
  "session_id": "user123",
  "data_references": ["soilMoisture", "plant_health"],
  "suggested_follow_ups": [
    "What is the temperature trend?",
    "When should I water next?",
    "Explain the stress timeline"
  ]
}
```

---

## Error Responses

### 400 Bad Request
```json
{
  "detail": "Invalid query parameter: sensor must not be empty"
}
```

### 401 Unauthorized
```json
{
  "detail": "Invalid or missing authentication token"
}
```

### 404 Not Found
```json
{
  "detail": "No data found for the selected range"
}
```

### 500 Internal Server Error
```json
{
  "detail": "Error in get_latest_readings: Connection timeout"
}
```

---

## Authentication

All endpoints (except `/auth/signup` and `/auth/login`) require JWT Bearer token in the `Authorization` header:

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Token lifespan: **24 hours**  
Refresh: Not required (re-login to get new token)

---

## Rate Limiting

- Sensor data: 1 request per second per endpoint
- Analytics: 10 requests per minute  
- Chatbot: 5 requests per minute  
- No rate limit on real-time API Gateway endpoint

---

## Data Payload Notes

### Sensor Values (Raw ADC/Native Units)
- **Soil Moisture** (soilMoisture): 0–4095 (raw ADC). Optimal: 1000–1800
- **Temperature**: 0–50°C. Optimal: 18–30°C
- **Humidity**: 0–100%. Optimal: 40–75%
- **Light**: 0–100%. Optimal: 20–80%
- **Soil Temperature**: 0–50°C. Optimal: 18–25°C

### Edge AI Fields (from ESP32 Processing)
- **edge_dryness_30min_pct** to **edge_dryness_180min_pct**: Soil moisture forecast (%) for 30/60/90/120/150/180 minutes ahead
- **edge_dry_risk**: Boolean flag (true = watering needed within 3 hours)
- **edge_anomaly_label**: "Normal" / "Warning" / "Critical" (IsolationForest classification)
- **edge_anomaly_zscore**: Standard deviation from "normal" pattern (threshold: ±1.5σ)

### Timestamps
- Format: ISO 8601 (UTC): `2026-05-01T14:32:15Z`
- Timezone: Always UTC
- Precision: Seconds

---

## API Status & Endpoints Reference

- **Status**: `GET /api/v1/health`
- **Swagger UI**: `http://localhost:8000/api/v1/docs`
- **ReDoc**: `http://localhost:8000/api/v1/redoc`

---

**Document Version:** 1.0  
**Last Updated:** May 2026  
**Maintainer:** Greenhouse Monitoring Team

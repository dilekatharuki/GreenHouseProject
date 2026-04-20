"""
Soil Dryness Predictor — powered by Edge AI (ESP32 on-device inference)
Reads the 6-horizon forecast computed by the multi-output RandomForest running
directly on the ESP32 and stored in DynamoDB. No server-side model needed.
"""
from typing import Dict, Any

DRY_THRESHOLD_PCT = 35.0
HORIZONS_MIN      = [30, 60, 90, 120, 150, 180]
LABEL_MAP         = {30: "30min", 60: "1hr", 90: "1.5hr", 120: "2hr", 150: "2.5hr", 180: "3hr"}
FC_KEYS           = [
    'edge_dryness_30min_pct',  # horizon 30 min
    'edge_fc_60', 'edge_fc_90', 'edge_fc_120', 'edge_fc_150', 'edge_fc_180',
]


def predict_dryness(data_service) -> Dict[str, Any]:
    """
    Returns the same prediction dict shape as before, but sourced from
    Edge AI fields stored in the latest DynamoDB record by the ESP32.

    Response shape (unchanged — frontend needs no changes):
      {
        "current_moisture_pct": float,
        "dry_threshold_pct":    float,
        "horizons_min":         [30, 60, 90, 120, 150, 180],
        "forecast_pct":         [float, ...],
        "hours_until_dry":      float | None,
        "status":               "dry_soon" | "low" | "ok",
        "alert_title":          str,
        "alert_body":           str,
        "action":               str,
        "chart_points":         [{"label":str, "value":float}, ...]
      }
    """
    latest = data_service.get_latest_readings()

    sm_now = latest.get('soilMoisture', 0) / 4095 * 100

    # Check if Edge AI forecast fields are present (negative = missing)
    forecast = [float(latest.get(k, -1)) for k in FC_KEYS]
    has_edge = all(v >= 0 for v in forecast)

    if not has_edge:
        # Fallback: ESP32 hasn't sent edge fields yet (old firmware or no data)
        return _fallback_from_current(sm_now)

    forecast = [round(v, 1) for v in forecast]

    # Build chart: "Now" + 6 forecast points
    chart_points = [{"label": "Now", "value": round(sm_now, 1)}]
    for h, v in zip(HORIZONS_MIN, forecast):
        chart_points.append({"label": LABEL_MAP[h], "value": v})

    # Find first horizon that drops below dry threshold
    hours_until_dry = None
    for h, v in zip(HORIZONS_MIN, forecast):
        if v <= DRY_THRESHOLD_PCT:
            hours_until_dry = round(h / 60, 1)
            break

    # Status & alerts
    if sm_now <= DRY_THRESHOLD_PCT:
        status      = "dry_soon"
        alert_title = "Soil is Dry Now"
        alert_body  = "Soil moisture is below optimal level"
        action      = "Water plants immediately"
    elif hours_until_dry is not None and hours_until_dry <= 2:
        status      = "dry_soon"
        alert_title = f"Predicted Dry in {hours_until_dry} Hours"
        alert_body  = "Soil moisture will drop below optimal level"
        action      = f"Water plants within next {max(1, int(hours_until_dry))} hour"
    elif hours_until_dry is not None:
        status      = "low"
        alert_title = f"Moisture Dropping — Dry in {hours_until_dry} Hours"
        alert_body  = "Monitor soil moisture levels closely"
        action      = f"Plan watering in the next {int(hours_until_dry)} hours"
    elif sm_now < 50:
        status      = "low"
        alert_title = "Moisture Level is Low"
        alert_body  = "Consider watering soon"
        action      = "Monitor and water if needed"
    else:
        status      = "ok"
        alert_title = "Moisture Levels Stable"
        alert_body  = "No action needed in the next 3 hours"
        action      = "Continue monitoring regularly"

    return {
        "current_moisture_pct": round(sm_now, 1),
        "dry_threshold_pct":    DRY_THRESHOLD_PCT,
        "horizons_min":         HORIZONS_MIN,
        "forecast_pct":         forecast,
        "hours_until_dry":      hours_until_dry,
        "status":               status,
        "alert_title":          alert_title,
        "alert_body":           alert_body,
        "action":               action,
        "chart_points":         chart_points,
        # Extra context for frontend if needed
        "edge_anomaly_label":   latest.get('edge_anomaly_label', 'Unknown'),
        "edge_anomaly_zscore":  latest.get('edge_anomaly_zscore', 0),
        "source":               "edge_ai",
    }


def _fallback_from_current(sm_now: float) -> Dict[str, Any]:
    """Returns minimal response when edge fields are absent."""
    return {
        "current_moisture_pct": round(sm_now, 1),
        "dry_threshold_pct":    DRY_THRESHOLD_PCT,
        "horizons_min":         HORIZONS_MIN,
        "forecast_pct":         [],
        "hours_until_dry":      None,
        "status":               "ok",
        "alert_title":          "Awaiting Edge AI data",
        "alert_body":           "Reflash ESP32 with updated firmware to enable on-device forecasting",
        "action":               "Ensure device is online with updated firmware",
        "chart_points":         [],
        "source":               "fallback",
    }


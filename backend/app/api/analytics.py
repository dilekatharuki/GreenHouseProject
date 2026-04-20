"""
Analytics API Endpoints
Advanced analytics and predictive insights
"""
from fastapi import APIRouter, HTTPException, Query
from typing import Optional
from app.services.analytics_service import AnalyticsService

router = APIRouter()
analytics_service = AnalyticsService()


@router.get("/plant-health")
async def calculate_plant_health():
    """
    Calculate comprehensive plant health score
    Returns score and contributing factors
    """
    try:
        health = analytics_service.calculate_plant_health()
        return health
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/stress-timeline")
async def get_stress_timeline(
    days: int = Query(7, description="Number of days to analyze", ge=1, le=30)
):
    """
    Get stress event timeline
    Shows when and why plants experienced stress
    """
    try:
        timeline = analytics_service.get_stress_timeline(days)
        return {
            "period": f"Last {days} days",
            "timeline": timeline
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/predictions")
async def get_predictions():
    """
    Get predictive insights and forecasts
    Predicts when intervention is needed
    """
    try:
        predictions = analytics_service.get_predictive_insights()
        return predictions
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/correlations")
async def analyze_correlations(
    period: str = Query("7d", description="Analysis period")
):
    """
    Analyze correlations between environmental variables
    Identifies which factors are most related
    """
    try:
        correlations = analytics_service.analyze_correlations(period)
        return {
            "period": period,
            "correlations": correlations
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/anomalies")
async def detect_anomalies(
    sensor: Optional[str] = Query(None, description="Specific sensor to analyze"),
    sensitivity: float = Query(1.5, description="Sensitivity threshold", ge=1.0, le=3.0)
):
    """
    Detect anomalies in sensor data
    Uses IQR method to identify outliers
    """
    try:
        anomalies = analytics_service.detect_anomalies(sensor, sensitivity)
        return {
            "sensor": sensor or "all",
            "sensitivity": sensitivity,
            "anomalies_detected": len(anomalies),
            "anomalies": anomalies
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/optimal-ranges")
async def get_optimal_ranges():
    """
    Get recommended optimal ranges for all sensors
    Based on plant health requirements
    """
    return {
        "ranges": {
            "soil_moisture": {
                "min": 30,
                "optimal_min": 40,
                "optimal_max": 60,
                "max": 70,
                "unit": "%"
            },
            "temperature": {
                "min": 18,
                "optimal_min": 22,
                "optimal_max": 28,
                "max": 32,
                "unit": "°C"
            },
            "humidity": {
                "min": 50,
                "optimal_min": 60,
                "optimal_max": 75,
                "max": 85,
                "unit": "%"
            },
            "light_intensity": {
                "min": 200,
                "optimal_min": 400,
                "optimal_max": 800,
                "max": 1000,
                "unit": "lux"
            },
            "soil_temperature": {
                "min": 18,
                "optimal_min": 20,
                "optimal_max": 25,
                "max": 30,
                "unit": "°C"
            }
        }
    }


# ── ML-powered endpoints ──────────────────────────────────────────────────────

@router.get("/anomalies-ml")
async def detect_anomalies_ml(
    hours: int = Query(48, description="Hours of history to scan", ge=1, le=720)
):
    """
    ML-based anomaly detection using IsolationForest.
    Detects unusual sensor readings that deviate from learned normal patterns,
    without relying on hard-coded thresholds.
    """
    try:
        result = analytics_service.detect_anomalies_ml(hours=hours)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/learned-thresholds")
async def get_learned_thresholds():
    """
    Return data-driven sensor thresholds learned from training data.
    These are the 5th–95th percentile ranges from normal (non-anomalous) readings,
    providing a data-grounded alternative to hard-coded alert cutoffs.
    """
    try:
        thresholds = analytics_service.get_learned_thresholds()
        return {"thresholds": thresholds, "method": "IsolationForest + percentile (5th–95th)"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/behavior-clusters")
async def analyze_behavior_patterns(
    hours: int = Query(168, description="Hours of history to cluster (default 7 days)", ge=1, le=720)
):
    """
    K-Means behavior pattern clustering.
    Discovers natural groupings in sensor data — identifies recurring
    greenhouse states (e.g. Humid & Stable, Active Light Period, Dry Stress)
    without using pre-defined rules.
    """
    try:
        result = analytics_service.analyze_behavior_patterns(hours=hours)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


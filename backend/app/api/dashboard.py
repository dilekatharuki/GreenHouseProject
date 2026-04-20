"""
Dashboard API Endpoints
Provides aggregated data for dashboard visualizations
"""
from fastapi import APIRouter, HTTPException, Query
from typing import Optional
from app.services.data_service import DataService
from app.services.analytics_service import AnalyticsService
from app.ml.predictor import predict_dryness

router = APIRouter()
data_service = DataService()
analytics_service = AnalyticsService()


@router.get("/overview")
async def get_dashboard_overview():
    """
    Get complete dashboard overview
    Returns all key metrics and indicators for the home page
    """
    try:
        # Get latest readings
        current = data_service.get_latest_readings()
        
        # Get trends (last 24 hours)
        trends = data_service.get_environmental_trends(period="24h", granularity="1hour")
        
        # Get plant health metrics
        health_metrics = analytics_service.calculate_plant_health()
        
        # Get stress timeline
        stress_timeline = analytics_service.get_stress_timeline(days=7)
        
        # Get predictive insights
        predictions = analytics_service.get_predictive_insights()
        
        # Get active alerts
        alerts = analytics_service.get_active_alerts()
        
        return {
            "current_readings": current,
            "environmental_trends": trends,
            "plant_health": health_metrics,
            "stress_timeline": stress_timeline,
            "predictive_insights": predictions,
            "alerts": alerts,
            "recommendations": analytics_service.get_recommendations()
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/environmental-stability")
async def get_environmental_stability(
    period: str = Query("7d", description="Analysis period: 24h, 7d, 30d")
):
    """
    Calculate environmental stability score
    Measures consistency of environmental conditions
    """
    try:
        stability = analytics_service.calculate_environmental_stability(period)
        return {
            "period": period,
            "stability_score": stability["score"],
            "breakdown": stability["breakdown"],
            "interpretation": stability["interpretation"]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/trends")
async def get_environmental_trends(
    period: str = Query("24h", description="Time period: 24h, 7d, 30d"),
    granularity: str = Query("1hour", description="Data granularity")
):
    """
    Get environmental trends over specified period
    Returns time-series data for all environmental variables
    """
    try:
        trends = data_service.get_environmental_trends(
            period=period,
            granularity=granularity
        )
        return {
            "period": period,
            "granularity": granularity,
            "trends": trends
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/alerts")
async def get_alerts(
    active_only: bool = Query(True, description="Return only active alerts"),
    limit: int = Query(10, description="Maximum number of alerts", ge=1, le=100)
):
    """
    Get environmental alerts and warnings
    """
    try:
        # Get active alerts
        alerts = analytics_service.get_active_alerts()
        
        # Apply limit
        limited_alerts = alerts[:limit] if len(alerts) > limit else alerts
        
        return {
            "total": len(alerts),
            "alerts": limited_alerts
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/predictive-insights")
async def get_predictive_insights():
    """
    ML-based soil dryness forecast for the next 3 hours.
    Uses a GradientBoosting model trained on historical sensor data.
    """
    try:
        result = predict_dryness(data_service)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/recommendations")
async def get_recommendations():
    """
    Get actionable recommendations based on current conditions
    """
    try:
        recommendations = analytics_service.get_recommendations()
        return {
            "timestamp": data_service.get_latest_readings()["timestamp"],
            "recommendations": recommendations
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

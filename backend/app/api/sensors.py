"""
Sensor Data API Endpoints
Handles real-time and historical sensor data retrieval
"""
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from typing import Optional, List
from datetime import datetime, timedelta, timezone
from app.services.data_service import DataService
import io, csv, json

router = APIRouter()
data_service = DataService()


@router.get("/current")
async def get_current_readings():
    """
    Get the most recent sensor readings
    Returns the latest values for all sensors
    """
    try:
        current_data = data_service.get_latest_readings()
        return {
            "timestamp": current_data["timestamp"],
            "sensors": {
                "soil_moisture": {
                    "value": current_data["soilMoisture"],
                    "status": current_data["moisture_status"],
                    "unit": "%"
                },
                "temperature": {
                    "value": current_data["temperature"],
                    "status": current_data["temperature_status"],
                    "unit": "°C"
                },
                "humidity": {
                    "value": current_data["humidity"],
                    "unit": "%"
                },
                "light_intensity": {
                    "value": current_data["lightPercent"],
                    "condition": current_data["light_condition"],
                    "unit": "lux"
                },
                "soil_temperature": {
                    "value": current_data["soilTemperature"],
                    "unit": "°C"
                }
            },
            "health_score": current_data.get("plant_health_score", 0),
            "stress_level": current_data.get("stress_level", "Unknown"),
            "alert_level": current_data.get("alert_level", "Normal")
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history")
async def get_sensor_history(
    sensor: Optional[str] = Query(None, description="Specific sensor name"),
    hours: int = Query(24, description="Number of hours to retrieve", ge=1, le=720),
    interval: str = Query("5min", description="Data interval: 1min, 5min, 1hour, 1day")
):
    """
    Get historical sensor readings
    Supports filtering by sensor type and time range
    """
    try:
        history = data_service.get_historical_data(
            sensor_name=sensor,
            hours=hours,
            interval=interval
        )
        return {
            "period": f"Last {hours} hours",
            "interval": interval,
            "data_points": len(history),
            "data": history
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/comparison")
async def get_sensor_comparison(
    sensors: str = Query(..., description="Comma-separated sensor names"),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """
    Compare multiple sensors over time
    Example: sensors=soilMoisture,temperature,humidity
    """
    try:
        sensor_list = [s.strip() for s in sensors.split(",")]
        comparison_data = data_service.get_sensor_comparison(
            sensor_list,
            start_date,
            end_date
        )
        return {
            "sensors": sensor_list,
            "comparison": comparison_data
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/statistics")
async def get_sensor_statistics(
    sensor: str = Query(..., description="Sensor name"),
    period: str = Query("24h", description="Period: 24h, 7d, 30d")
):
    """
    Get statistical analysis for a specific sensor
    Returns min, max, mean, std, percentiles
    """
    try:
        stats = data_service.get_sensor_statistics(sensor, period)
        return {
            "sensor": sensor,
            "period": period,
            "statistics": stats
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/export")
async def export_sensor_data(
    format: str = Query("csv", description="Export format: csv or json"),
    days: str = Query("7", description="Number of days to export, or 'all'"),
):
    """Export sensor data as CSV or JSON download."""
    try:
        from decimal import Decimal
        end_time = datetime.now(timezone.utc)
        start_time = end_time - timedelta(days=365) if days == "all" else end_time - timedelta(days=int(days))
        start_str = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
        end_str = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

        items = data_service._query_time_range(start_str, end_str)
        if not items:
            raise HTTPException(status_code=404, detail="No data found for the selected range")

        def clean(v):
            return float(v) if isinstance(v, Decimal) else v

        rows = [{k: clean(v) for k, v in item.items()} for item in items]
        rows.sort(key=lambda r: r.get("timestamp", ""))

        filename = f"greenhouse_{days}days" if days != "all" else "greenhouse_all"

        if format.lower() == "json":
            content = json.dumps(rows, indent=2, default=str).encode()
            return StreamingResponse(
                io.BytesIO(content),
                media_type="application/json",
                headers={"Content-Disposition": f'attachment; filename="{filename}.json"'},
            )

        # CSV — collect all keys across all rows to handle sparse DynamoDB fields
        all_keys: dict = {}
        for row in rows:
            all_keys.update(dict.fromkeys(row.keys()))
        fieldnames = list(all_keys.keys())
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=fieldnames, extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)
        return StreamingResponse(
            io.BytesIO(buf.getvalue().encode()),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}.csv"'},
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

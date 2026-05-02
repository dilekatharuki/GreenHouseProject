"""
Analytics Service
Advanced analytics, predictions, and insights
"""
import pandas as pd
import numpy as np
from typing import Dict, List, Any, Optional
from datetime import datetime, timedelta
from app.services.data_service import DataService


class AnalyticsService:
    """Service for analytics and predictions"""
    
    def __init__(self):
        """Initialize analytics service"""
        self.data_service = DataService()
    
    def calculate_plant_health(self) -> Dict[str, Any]:
        """
        Calculate comprehensive plant health score
        Considers all environmental factors
        """
        latest = self.data_service.get_latest_readings()
        
        # Define optimal ranges
        # soilMoisture is raw ADC (0-4095): 1000=dry, 1000-1800=optimal, 1800-2500=moist
        optimal_ranges = {
            "soilMoisture": (1000, 1800),
            "temperature": (22, 28),
            "humidity": (60, 75),
            "lightPercent": (20, 80),
            "soilTemperature": (20, 25)
        }
        
        scores = {}
        total_score = 0
        
        for sensor, (min_val, max_val) in optimal_ranges.items():
            value = latest.get(sensor, 0)
            
            # Calculate individual score (0-100)
            if min_val <= value <= max_val:
                score = 100
            elif value < min_val:
                score = max(0, 100 - (min_val - value) / min_val * 100)
            else:
                score = max(0, 100 - (value - max_val) / max_val * 100)
            
            scores[sensor] = round(score, 2)
            total_score += score
        
        overall_score = round(total_score / len(optimal_ranges), 2)
        
        # Determine health status
        if overall_score >= 80:
            status = "Healthy"
            status_color = "green"
        elif overall_score >= 60:
            status = "Good"
            status_color = "yellow"
        elif overall_score >= 40:
            status = "Fair"
            status_color = "orange"
        else:
            status = "Poor"
            status_color = "red"
        
        return {
            "overall_score": overall_score,
            "status": status,
            "status_color": status_color,
            "factor_scores": scores,
            "timestamp": latest["timestamp"]
        }
    
    def get_stress_timeline(self, days: int = 7) -> Dict[str, Any]:
        """
        Generate stress event timeline using DynamoDB query (not full scan).
        """
        from datetime import timezone
        from app.services.data_service import _cache as _ds_cache

        cache_key = f"stress_timeline_{days}"
        cached = _ds_cache.get(cache_key)
        if cached is not None:
            return cached

        end_time = datetime.now(timezone.utc)
        start_time = end_time - timedelta(days=days)
        start_str = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
        end_str   = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

        items = self.data_service._query_time_range_parallel(
            start_time, end_time, 
            fields=['soilMoisture', 'temperature', 'humidity', 'lightPercent']
        )

        _empty = {"total_stress_events": 0, "timeline": {}, "summary": {"days_with_stress": 0, "days_analyzed": days}}
        if not items:
            _ds_cache.set(cache_key, _empty, ttl_seconds=300)
            return _empty

        df = self.data_service._items_to_dataframe(items)
        df['timestamp'] = pd.to_datetime(df['timestamp'])
        df = df.sort_values('timestamp')

        # Vectorized stress identification
        # soilMoisture < 1200, temperature > 30, humidity > 80, light < 300
        m1 = df['soilMoisture'] < 1200
        m2 = df['temperature'] > 30
        m3 = df['humidity'] > 80
        m4 = df['lightPercent'] < 300
        
        # Combine masks
        combined = m1 | m2 | m3 | m4
        stressed_df = df[combined].copy()

        if stressed_df.empty:
            _ds_cache.set(cache_key, _empty, ttl_seconds=300)
            return _empty

        # Map stressors efficiently
        def get_stressors(row):
            s = []
            if row['soilMoisture'] < 1200: s.append('Low Soil Moisture')
            if row['temperature'] > 30: s.append('High Temperature')
            if row['humidity'] > 80: s.append('High Humidity')
            if row['lightPercent'] < 300: s.append('Low Light')
            return s

        # For performance, only take a sample if there are too many events
        # or limit to the last 200 events per day to avoid browser crash
        stressed_df['date'] = stressed_df['timestamp'].dt.date.astype(str)
        stressed_df['stressors'] = stressed_df.apply(get_stressors, axis=1)
        stressed_df['severity'] = stressed_df['stressors'].apply(len)

        timeline_by_day = {}
        for date, group in stressed_df.groupby('date'):
            # Take the last 100 events for each day to keep payload manageable
            day_events = group.tail(100).apply(lambda r: {
                "timestamp": r['timestamp'].isoformat(),
                "stressors": r['stressors'],
                "severity": r['severity']
            }, axis=1).tolist()
            timeline_by_day[date] = day_events

        result = {
            "total_stress_events": len(stressed_df),
            "timeline": timeline_by_day,
            "summary": {
                "days_with_stress": len(timeline_by_day),
                "days_analyzed": days
            }
        }
        _ds_cache.set(cache_key, result, ttl_seconds=300)  # 5-min cache
        return result
    
    def get_predictive_insights(self) -> Dict[str, Any]:
        """
        Generate predictive insights using DynamoDB query (not full scan).
        """
        from datetime import timezone
        from app.services.data_service import _cache as _ds_cache

        cached = _ds_cache.get('predictive_insights')
        if cached is not None:
            return cached

        latest = self.data_service.get_latest_readings()

        # Last 24 hours for trend analysis
        end_time = datetime.now(timezone.utc)
        start_time = end_time - timedelta(hours=24)
        items = self.data_service._query_time_range(
            start_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
            end_time.strftime('%Y-%m-%dT%H:%M:%SZ')
        )

        predictions = []

        if items:
            df = self.data_service._items_to_dataframe(items)
            df = df.sort_values('timestamp')

            if 'soilMoisture' in df.columns and len(df) > 10:
                moisture_trend = df['soilMoisture'].tail(10).values
                if len(moisture_trend) > 1:
                    trend = np.polyfit(range(len(moisture_trend)), moisture_trend, 1)[0]

                    if trend < 0:
                        current_moisture = latest['soilMoisture']
                        hours_until_dry = abs((current_moisture - 1000) / (trend * 12))  # 12 readings per hour
                        
                        if hours_until_dry < 3:
                            predictions.append({
                                "type": "urgent",
                                "message": f"Soil predicted to be dry in {hours_until_dry:.1f} hours",
                                "action": "Water plants soon",
                                "priority": "high"
                            })
                        elif hours_until_dry < 12:
                            predictions.append({
                                "type": "warning",
                                "message": f"Soil predicted to be dry in {hours_until_dry:.1f} hours",
                                "action": "Plan watering",
                                "priority": "medium"
                            })

        # Temperature prediction
        temp_current = latest['temperature']
        if temp_current > 28:
            predictions.append({
                "type": "warning",
                "message": "Temperature is approaching high levels",
                "action": "Improve ventilation",
                "priority": "medium"
            })

        result = {
            "predictions": predictions,
            "generated_at": datetime.now().isoformat()
        }
        _ds_cache.set('predictive_insights', result, ttl_seconds=60)  # 1-min cache
        return result
    
    def get_active_alerts(self) -> List[Dict[str, Any]]:
        """Get currently active environmental alerts"""
        latest = self.data_service.get_latest_readings()
        alerts = []
        
        # Check soil moisture
        if latest['soilMoisture'] < 1200:
            alerts.append({
                "type": "critical",
                "sensor": "Soil Moisture",
                "message": "Soil moisture is critically low",
                "value": latest['soilMoisture'],
                "threshold": 1200,
                "action": "Water plants immediately"
            })
        
        # Check temperature
        if latest['temperature'] > 30:
            alerts.append({
                "type": "warning",
                "sensor": "Temperature",
                "message": "Temperature is high",
                "value": latest['temperature'],
                "threshold": 30,
                "action": "Increase ventilation"
            })
        
        # Check humidity
        if latest['humidity'] > 80:
            alerts.append({
                "type": "warning",
                "sensor": "Humidity",
                "message": "Humidity is high",
                "value": latest['humidity'],
                "threshold": 80,
                "action": "Improve air circulation"
            })
        
        return alerts
    
    def get_recommendations(self) -> List[Dict[str, Any]]:
        """Generate actionable recommendations"""
        latest = self.data_service.get_latest_readings()
        recommendations = []
        
        # Soil moisture recommendations (soilMoisture is raw ADC 0-4095)
        moisture = latest['soilMoisture']
        if moisture < 1000:
            recommendations.append({
                "category": "Watering",
                "priority": "high",
                "action": "Water plants within the next hour",
                "reason": "Soil moisture is below optimal level"
            })
        elif moisture > 2500:
            recommendations.append({
                "category": "Watering",
                "priority": "low",
                "action": "Reduce watering frequency",
                "reason": "Soil moisture is above optimal level"
            })
        
        # Temperature recommendations
        temp = latest['temperature']
        if temp > 28:
            recommendations.append({
                "category": "Climate Control",
                "priority": "medium",
                "action": "Improve cooling or ventilation",
                "reason": "Temperature is above optimal range"
            })
        
        return recommendations
    
    def calculate_environmental_stability(self, period: str = "24h") -> Dict[str, Any]:
        """Calculate how stable the environment has been over the given period using DynamoDB query."""
        from datetime import timezone
        hours_map = {"24h": 24, "7d": 168, "30d": 720}
        hours = hours_map.get(period, 24)

        end_time = datetime.now(timezone.utc)
        start_time = end_time - timedelta(hours=hours)
        start_str = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
        end_str   = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

        items = self.data_service._query_time_range(start_str, end_str)

        if not items:
            return {"score": 0, "breakdown": {}, "interpretation": "No data"}

        df = self.data_service._items_to_dataframe(items)

        # Calculate coefficient of variation for each sensor
        sensors = ['soilMoisture', 'temperature', 'humidity', 'lightPercent']
        stability_scores = {}

        for sensor in sensors:
            if sensor not in df.columns:
                continue
            data = df[sensor].dropna()
            if len(data) > 1 and data.mean() != 0:
                cv = (data.std() / data.mean()) * 100  # Coefficient of variation
                # Lower CV = higher stability; cap at 100
                stability = max(0.0, min(100.0, 100 - cv * 2))
                stability_scores[sensor] = round(stability, 1)

        if not stability_scores:
            return {"score": 0, "breakdown": {}, "interpretation": "No data"}

        overall_stability = round(float(np.mean(list(stability_scores.values()))), 1)

        if overall_stability >= 80:
            interpretation = "Very Stable"
        elif overall_stability >= 60:
            interpretation = "Stable"
        elif overall_stability >= 40:
            interpretation = "Moderately Stable"
        else:
            interpretation = "Unstable"

        return {
            "score": overall_stability,
            "breakdown": stability_scores,
            "interpretation": interpretation
        }
    
    def analyze_correlations(self, period: str = "7d") -> Dict[str, Any]:
        """Analyze correlations between environmental variables using DynamoDB query (not scan)."""
        from datetime import timezone
        hours = 168 if period == "7d" else 720 if period == "30d" else 24

        end_time   = datetime.now(timezone.utc)
        start_time = end_time - timedelta(hours=hours)
        start_str  = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
        end_str    = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

        # Use 10-min TTL cache key so repeated calls are instant
        from app.services.data_service import _cache as _ds_cache
        cache_key = f"corr_{period}_{start_str[:13]}"
        cached = _ds_cache.get(cache_key)
        if cached is not None:
            return cached

        items = self.data_service._query_time_range(start_str, end_str)
        if not items:
            return {}

        df = self.data_service._items_to_dataframe(items)

        sensors = ['soilMoisture', 'temperature', 'humidity', 'soilTemperature']
        available = [s for s in sensors if s in df.columns]
        corr_matrix = df[available].corr()

        correlations = {}
        for i, s1 in enumerate(available):
            for j, s2 in enumerate(available):
                if i < j:
                    correlations[f"{s1}_vs_{s2}"] = round(float(corr_matrix.loc[s1, s2]), 3)

        _ds_cache.set(cache_key, correlations, ttl_seconds=600)  # 10-min TTL
        return correlations
    
    def detect_anomalies(
        self,
        sensor: Optional[str] = None,
        sensitivity: float = 1.5
    ) -> List[Dict[str, Any]]:
        """Detect anomalies using IQR method on last 7 days of data."""
        from datetime import timezone
        from app.services.data_service import _cache as _ds_cache

        cache_key = f"anomalies_iqr_{sensor}_{sensitivity}"
        cached = _ds_cache.get(cache_key)
        if cached is not None:
            return cached

        end_time = datetime.now(timezone.utc)
        start_time = end_time - timedelta(days=7)
        items = self.data_service._query_time_range(
            start_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
            end_time.strftime('%Y-%m-%dT%H:%M:%SZ')
        )
        if not items:
            return []
        df = self.data_service._items_to_dataframe(items)

        sensors_to_check = [sensor] if sensor else ['soilMoisture', 'temperature', 'humidity']
        anomalies = []

        for s in sensors_to_check:
            if s not in df.columns:
                continue

            data = df[s].dropna()
            Q1 = data.quantile(0.25)
            Q3 = data.quantile(0.75)
            IQR = Q3 - Q1

            lower_bound = Q1 - sensitivity * IQR
            upper_bound = Q3 + sensitivity * IQR

            anomaly_df = df[(df[s] < lower_bound) | (df[s] > upper_bound)].tail(10)

            for _, row in anomaly_df.iterrows():
                anomalies.append({
                    "timestamp": row['timestamp'].isoformat(),
                    "sensor": s,
                    "value": float(row[s]),
                    "expected_range": [float(lower_bound), float(upper_bound)],
                    "deviation": "high" if row[s] > upper_bound else "low"
                })

        _ds_cache.set(cache_key, anomalies, ttl_seconds=120)  # 2-min cache
        return anomalies

    # ── ML-powered analyses (IsolationForest + K-Means) ──────────────────────

    def detect_anomalies_ml(self, hours: int = 48) -> dict:
        """
        Run IsolationForest anomaly detection on live DynamoDB data.
        Replaces the hard-coded IQR approach with a data-trained model.
        """
        from app.ml.anomaly_detector import detect_anomalies_ml
        return detect_anomalies_ml(self.data_service, hours=hours)

    def get_learned_thresholds(self) -> dict:
        """
        Return ML-learned sensor thresholds (5th–95th percentile of normal data).
        These replace the hard-coded values in get_active_alerts().
        """
        from app.ml.anomaly_detector import get_learned_thresholds
        return get_learned_thresholds()

    def analyze_behavior_patterns(self, hours: int = 168) -> dict:
        """
        K-Means clustering: classify recent readings into behavioral patterns.
        Identifies dominant greenhouse states (e.g. Humid & Stable, Active Light Period).
        """
        from app.ml.cluster_analyzer import analyze_behavior_patterns
        return analyze_behavior_patterns(self.data_service, hours=hours)


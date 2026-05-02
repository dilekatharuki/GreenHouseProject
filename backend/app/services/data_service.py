"""
Data Service
Handles all data loading, processing, and retrieval operations from DynamoDB
"""
import pandas as pd
import numpy as np
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict, Any
from decimal import Decimal
from functools import lru_cache
import time
import urllib.request, json as _json
from app.config import settings
from boto3.dynamodb.conditions import Key, Attr
from app.database.dynamodb import get_dynamodb_table


def decimal_to_float(obj):
    """Convert Decimal to float for JSON serialization"""
    if isinstance(obj, Decimal):
        return float(obj)
    return obj


# ── Simple in-memory TTL cache ────────────────────────────────────────────────
class _TTLCache:
    """Thread-safe dict cache with per-entry TTL."""
    def __init__(self):
        self._store: Dict[str, Any] = {}
        self._expiry: Dict[str, float] = {}

    def get(self, key: str):
        if key in self._store and time.monotonic() < self._expiry[key]:
            return self._store[key]
        self._store.pop(key, None)
        self._expiry.pop(key, None)
        return None

    def set(self, key: str, value: Any, ttl_seconds: int):
        self._store[key] = value
        self._expiry[key] = time.monotonic() + ttl_seconds

_cache = _TTLCache()
# ─────────────────────────────────────────────────────────────────────────────


class DataService:
    """Service for managing greenhouse sensor data from DynamoDB"""
    
    def __init__(self):
        """Initialize data service with DynamoDB connection"""
        self.table = get_dynamodb_table()
        print(f"✓ Connected to DynamoDB table: {settings.DYNAMODB_TABLE_NAME}")
    
    def load_data(self):
        """Compatibility method - Database loads on demand"""
        pass
    
    def _get_all_items_dynamodb(self):
        """Get all items from DynamoDB table with pagination"""
        items = []
        response = self.table.scan()
        items.extend(response.get('Items', []))
        
        while 'LastEvaluatedKey' in response:
            response = self.table.scan(ExclusiveStartKey=response['LastEvaluatedKey'])
            items.extend(response.get('Items', []))
        
        return items
    
    def _items_to_dataframe(self, items):
        """Convert DynamoDB items to pandas DataFrame"""
        df_items = []
        for item in items:
            df_item = {k: decimal_to_float(v) if isinstance(v, Decimal) else v for k, v in item.items()}
            df_items.append(df_item)
        
        if df_items:
            df = pd.DataFrame(df_items)
            if 'timestamp' in df.columns:
                df['timestamp'] = pd.to_datetime(df['timestamp'])
            return df
        return pd.DataFrame()
    
    def get_latest_readings(self) -> Dict[str, Any]:
        """Get the most recent sensor readings via API Gateway (real-time endpoint)."""
        try:
            cached = _cache.get('latest_readings')
            if cached is not None:
                return cached

            API_URL = "https://ooe38qd7ok.execute-api.ap-southeast-2.amazonaws.com/readings"
            with urllib.request.urlopen(API_URL, timeout=5) as resp:
                items = _json.loads(resp.read().decode())

            if not items:
                raise ValueError("No data available from API Gateway")

            # API returns array sorted newest-first; take index 0
            latest = items[0]

            result = {
                "timestamp": latest.get('timestamp'),
                "soilMoisture": float(latest.get('soilMoisture', 0)),
                "temperature": float(latest.get('temperature', 0)),
                "humidity": float(latest.get('humidity', 0)),
                "lightPercent": float(latest.get('lightPercent', 0)),
                "soilTemperature": float(latest.get('soilTemperature', 0)),
                "moisture_status": str(latest.get('moisture_status', 'Unknown')),
                "temperature_status": str(latest.get('temperature_status', 'Unknown')),
                "light_condition": str(latest.get('light_condition', 'Unknown')),
                "plant_health_score": float(latest.get('plant_health_score', 0)),
                "stress_level": str(latest.get('stress_level', 'Unknown')),
                "alert_level": str(latest.get('alert_level', 'Normal')),
                "recommendation": str(latest.get('recommendation', '')),
                # Edge AI fields from ESP32
                "edge_dryness_30min_pct": float(latest.get('edge_dryness_30min_pct', -1)),
                "edge_fc_60":             float(latest.get('edge_fc_60',  -1)),
                "edge_fc_90":             float(latest.get('edge_fc_90',  -1)),
                "edge_fc_120":            float(latest.get('edge_fc_120', -1)),
                "edge_fc_150":            float(latest.get('edge_fc_150', -1)),
                "edge_fc_180":            float(latest.get('edge_fc_180', -1)),
                "edge_dry_risk":          bool(latest.get('edge_dry_risk', False)),
                "edge_anomaly_label":     str(latest.get('edge_anomaly_label', 'Unknown')),
                "edge_anomaly_zscore":    float(latest.get('edge_anomaly_zscore', 0)),
            }
            _cache.set('latest_readings', result, ttl_seconds=3)
            return result
        except Exception as e:
            print(f"Error in get_latest_readings: {e}")
            raise
    
    def _query_time_range(self, start_str: str, end_str: str, fields: Optional[List[str]] = None) -> List[Dict]:
        """
        Query DynamoDB using partition key + sort key range.
        Uses ProjectionExpression to minimize data transfer if fields are specified.
        """
        device_id = settings.DYNAMODB_DEVICE_ID
        
        # Normalize cache key to 5-minute windows
        start_norm = start_str[:15] + "0:00Z"
        end_norm   = end_str[:15]   + "0:00Z"
        fields_key = ",".join(sorted(fields)) if fields else "all"
        cache_key = f"qtr:{device_id}:{start_norm}:{end_norm}:{fields_key}"
        
        cached = _cache.get(cache_key)
        if cached is not None:
            return cached

        query_params = {
            "KeyConditionExpression": Key('deviceId').eq(device_id) & Key('timestamp').between(start_str, end_str)
        }
        
        if fields:
            # Add timestamp to fields if missing as it's the sort key and needed for sorting/DF
            field_placeholders = []
            attribute_names = {}
            for f in fields:
                if f == 'timestamp':
                    field_placeholders.append('#ts')
                    attribute_names['#ts'] = 'timestamp'
                else:
                    field_placeholders.append(f)
            
            if '#ts' not in field_placeholders:
                field_placeholders.append('#ts')
                attribute_names['#ts'] = 'timestamp'
                
            query_params["ProjectionExpression"] = ", ".join(field_placeholders)
            query_params["ExpressionAttributeNames"] = attribute_names

        items = []
        response = self.table.query(**query_params)
        items.extend(response.get('Items', []))
        
        while 'LastEvaluatedKey' in response:
            query_params["ExclusiveStartKey"] = response['LastEvaluatedKey']
            response = self.table.query(**query_params)
            items.extend(response.get('Items', []))

        _cache.set(cache_key, items, ttl_seconds=300)  # cache for 5 minutes
        return items

    def _query_time_range_parallel(self, start_time: datetime, end_time: datetime, fields: Optional[List[str]] = None) -> List[Dict]:
        """
        Query DynamoDB in parallel by splitting the time range into daily chunks.
        """
        from concurrent.futures import ThreadPoolExecutor
        
        days = []
        current_time = start_time
        while current_time < end_time:
            d_start = current_time.strftime('%Y-%m-%dT%H:%M:%SZ')
            next_day = min(current_time + timedelta(days=1), end_time)
            d_end = next_day.strftime('%Y-%m-%dT%H:%M:%SZ')
            days.append((d_start, d_end))
            current_time = next_day
        
        def fetch_range(r):
            return self._query_time_range(r[0], r[1], fields=fields)
        
        items = []
        with ThreadPoolExecutor(max_workers=min(len(days), 10)) as executor:
            results = list(executor.map(fetch_range, days))
        
        for r_items in results:
            items.extend(r_items)
        return items

    def get_historical_data(
        self, 
        hours: int = 24, 
        interval: str = "5min", 
        sensor_name: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Get historical sensor data from DynamoDB with resampling"""
        try:
            end_time = datetime.now(timezone.utc)
            start_time = end_time - timedelta(hours=hours)
            start_str = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
            end_str   = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

            items = self._query_time_range(start_str, end_str)

            if not items:
                return []
            df = self._items_to_dataframe(items)
            df.set_index('timestamp', inplace=True)
            df = df.sort_index()

            # pandas ≥2.2 deprecated uppercase aliases
            interval_map = {
                "1min":  "1min",
                "5min":  "5min",
                "1hour": "1h",
                "6hour": "6h",
                "1day":  "1D"
            }
            resample_rule = interval_map.get(interval, "5min")

            if sensor_name:
                if sensor_name not in df.columns:
                    raise ValueError(f"Sensor '{sensor_name}' not found")
                resampled = df[[sensor_name]].resample(resample_rule).mean()
            else:
                numeric_cols = ['soilMoisture', 'temperature', 'humidity', 'lightPercent', 'soilTemperature']
                available_cols = [col for col in numeric_cols if col in df.columns]
                resampled = df[available_cols].resample(resample_rule).mean()

            result = []
            for timestamp, row in resampled.iterrows():
                record = {"timestamp": timestamp.isoformat()}
                for col in resampled.columns:
                    if pd.notna(row[col]):
                        record[col] = float(row[col])
                result.append(record)

            return result
        except Exception as e:
            print(f"Error in get_historical_data: {e}")
            raise
    
    def get_sensor_comparison(
        self, 
        sensors: List[str], 
        start_date: Optional[str] = None,
        end_date: Optional[str] = None
    ) -> Dict[str, Any]:
        """Compare multiple sensors over a time range"""
        try:
            if start_date and end_date:
                items = self._query_time_range(start_date, end_date)
            else:
                # Default: last 7 days
                end_time = datetime.now(timezone.utc)
                start_time = end_time - timedelta(hours=168)
                items = self._query_time_range(
                    start_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                    end_time.strftime('%Y-%m-%dT%H:%M:%SZ')
                )
            
            if not items:
                return {"timestamps": []}
            df = self._items_to_dataframe(items)
            
            df = df.sort_values('timestamp')
            
            comparison = {
                "timestamps": df['timestamp'].dt.isoformat().tolist()
            }
            
            for sensor in sensors:
                if sensor in df.columns:
                    comparison[sensor] = df[sensor].fillna(0).tolist()
            
            return comparison
        except Exception as e:
            print(f"Error in get_sensor_comparison: {e}")
            raise
    
    def get_sensor_statistics(self, sensor: str, period: str = "24h") -> Dict[str, float]:
        """Calculate statistics for a specific sensor"""
        try:
            hours = 24
            if period == "7d":
                hours = 168
            elif period == "30d":
                hours = 720

            end_time = datetime.now(timezone.utc)
            start_time = end_time - timedelta(hours=hours)
            start_str = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
            end_str   = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

            items = self._query_time_range(start_str, end_str)

            if not items:
                raise ValueError("No data available for the specified period")
            df = self._items_to_dataframe(items)
            
            if sensor not in df.columns:
                raise ValueError(f"Sensor '{sensor}' not found")
            
            sensor_data = df[sensor].dropna()
            
            return {
                "count": int(len(sensor_data)),
                "mean": float(sensor_data.mean()),
                "std": float(sensor_data.std()),
                "min": float(sensor_data.min()),
                "max": float(sensor_data.max()),
                "median": float(sensor_data.median()),
                "q25": float(sensor_data.quantile(0.25)),
                "q75": float(sensor_data.quantile(0.75))
            }
        except Exception as e:
            print(f"Error in get_sensor_statistics: {e}")
            raise
    
    def get_environmental_trends(
        self, 
        period: str = "24h", 
        granularity: str = "1hour"
    ) -> Dict[str, Any]:
        """Get environmental trends for all sensors with caching"""
        try:
            cache_key = f"trends:{period}:{granularity}"
            cached = _cache.get(cache_key)
            if cached is not None:
                return cached

            hours_map = {"24h": 24, "7d": 168, "30d": 720}
            hours = hours_map.get(period, 24)

            end_time = datetime.now(timezone.utc)
            start_time = end_time - timedelta(hours=hours)
            start_str = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
            end_str   = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

            numeric_cols = ['soilMoisture', 'temperature', 'humidity', 'lightPercent', 'soilTemperature']
            items = []
            if hours > 24:
                print(f"[trends] Fetching large range ({hours}h) using parallel day-queries")
                items = self._query_time_range_parallel(start_time, end_time, fields=numeric_cols)
            else:
                items = self._query_time_range(start_str, end_str, fields=numeric_cols)

            print(f"[trends] period={period} range={start_str} -> {end_str} | final_items={len(items)}")

            if not items:
                result = {"timestamps": []}
                _cache.set(cache_key, result, ttl_seconds=60)
                return result

            df = self._items_to_dataframe(items)
            df.set_index('timestamp', inplace=True)
            df = df.sort_index()

            granularity_map = {
                "5min": "5min",
                "1hour": "1h",
                "6hour": "6h",
                "1day": "1D"
            }
            resample_rule = granularity_map.get(granularity, "1h")

            numeric_cols = ['soilMoisture', 'temperature', 'humidity', 'lightPercent', 'soilTemperature']
            available_cols = [col for col in numeric_cols if col in df.columns]
            resampled = df[available_cols].resample(resample_rule).mean()
            resampled = resampled.dropna(how='all')

            trends: Dict[str, Any] = {
                "timestamps": [ts.isoformat() for ts in resampled.index]
            }

            for col in available_cols:
                trends[col] = [
                    round(v, 2) if pd.notna(v) else None
                    for v in resampled[col].tolist()
                ]

            _cache.set(cache_key, trends, ttl_seconds=300) # Cache trends for 5 minutes
            return trends
        except Exception as e:
            print(f"Error in get_environmental_trends: {e}")
            raise
    
    @property
    def df(self):
        """Property to get all data as DataFrame for compatibility with analytics service"""
        try:
            items = self._get_all_items_dynamodb()
            return self._items_to_dataframe(items)
        except Exception as e:
            print(f"Error loading full dataset: {e}")
            return pd.DataFrame()

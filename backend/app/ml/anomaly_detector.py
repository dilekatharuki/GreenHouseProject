"""
ML Anomaly Detector — runtime inference service.

Loads the trained IsolationForest from anomaly_model.joblib,
fetches recent readings from DynamoDB via data_service, and
classifies each reading as normal (+1) or anomalous (-1).

Also exposes get_learned_thresholds() which returns the data-driven
sensor bounds (5th–95th percentile of normal readings) computed
during training — replacing hard-coded alert cutoffs.
"""

import os
import joblib
import numpy as np
import pandas as pd
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Any

_BUNDLE_PATH = os.path.join(os.path.dirname(__file__), 'anomaly_model.joblib')

# Lazy-load once ──────────────────────────────────────────────────────────────
_bundle = None

def _load():
    global _bundle
    if _bundle is None:
        _bundle = joblib.load(_BUNDLE_PATH)
    return _bundle


def get_learned_thresholds() -> Dict[str, Any]:
    """Return ML-learned sensor thresholds computed from training data."""
    b = _load()
    return b['thresholds']


def detect_anomalies_ml(data_service, hours: int = 48) -> Dict[str, Any]:
    """
    Run IsolationForest on recent DynamoDB readings.

    Returns:
        {
          anomaly_count: int,
          total_checked: int,
          anomaly_rate_pct: float,
          anomalies: [ {timestamp, soilMoisture, temperature, humidity,
                        lightPercent, soilTemperature, score, sensors_flagged} ],
          recent_normal: [ same shape, most recent 10 normal readings ],
          summary: str
        }
    """
    b = _load()
    model: Any         = b['model']
    scaler: Any        = b['scaler']
    feature_cols: list = b['feature_cols']
    thresholds: dict   = b['thresholds']

    # Fetch recent data -------------------------------------------------------
    end_time   = datetime.now(timezone.utc)
    start_time = end_time - timedelta(hours=hours)
    start_str  = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
    end_str    = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

    items = data_service._query_time_range(start_str, end_str)

    if not items:
        return {
            'anomaly_count': 0, 'total_checked': 0,
            'anomaly_rate_pct': 0.0, 'anomalies': [],
            'recent_normal': [], 'summary': 'No data available'
        }

    df = data_service._items_to_dataframe(items)
    df = df.sort_values('timestamp')

    # Convert ADC → pct -------------------------------------------------------
    df['soilMoisture_pct'] = df['soilMoisture'] / 4095 * 100

    required = set(feature_cols)
    available = set(df.columns)
    if not required.issubset(available):
        missing = required - available
        return {
            'anomaly_count': 0, 'total_checked': 0,
            'anomaly_rate_pct': 0.0, 'anomalies': [],
            'recent_normal': [], 'summary': f'Missing columns: {missing}'
        }

    X = df[feature_cols].copy()
    valid_mask = X.notna().all(axis=1)
    X_valid = X[valid_mask]
    df_valid = df[valid_mask].copy()

    if len(X_valid) == 0:
        return {
            'anomaly_count': 0, 'total_checked': 0,
            'anomaly_rate_pct': 0.0, 'anomalies': [],
            'recent_normal': [], 'summary': 'No valid rows after NA drop'
        }

    # Predict — pass DataFrame so scaler keeps feature names -----------------
    X_df     = pd.DataFrame(X_valid.values, columns=feature_cols)
    X_scaled = scaler.transform(X_df)
    labels   = model.predict(X_scaled)           # +1 normal, -1 anomaly
    scores   = model.score_samples(X_scaled)     # lower = more anomalous

    df_valid = df_valid.copy()
    df_valid['_if_label'] = labels
    df_valid['_if_score'] = scores

    anomaly_df = df_valid[df_valid['_if_label'] == -1].copy()
    normal_df  = df_valid[df_valid['_if_label'] == +1].copy()

    def describe_anomaly(row) -> List[str]:
        """List which sensors deviate from learned thresholds."""
        flags = []
        sensor_map = {
            'soilMoisture_pct': 'soilMoisture',
            'temperature':      'temperature',
            'humidity':         'humidity',
            'lightPercent':     'lightPercent',
            'soilTemperature':  'soilTemperature',
        }
        for feat, col in sensor_map.items():
            if feat not in thresholds:
                continue
            val = row.get(feat, None)
            if val is None:
                continue
            lo = thresholds[feat]['critical_low']
            hi = thresholds[feat]['critical_high']
            if val < lo:
                flags.append(f"{thresholds[feat]['label']} too low ({val:.1f} < {lo:.1f})")
            elif val > hi:
                flags.append(f"{thresholds[feat]['label']} too high ({val:.1f} > {hi:.1f})")
        return flags if flags else ['Pattern deviation']

    def row_to_dict(row) -> Dict[str, Any]:
        ts = row.get('timestamp', '')
        if hasattr(ts, 'isoformat'):
            ts = ts.isoformat()
        return {
            'timestamp':       str(ts),
            'soilMoisture':    round(float(row.get('soilMoisture_pct', 0)), 1),
            'temperature':     round(float(row.get('temperature', 0)), 1),
            'humidity':        round(float(row.get('humidity', 0)), 1),
            'lightPercent':    round(float(row.get('lightPercent', 0)), 1),
            'soilTemperature': round(float(row.get('soilTemperature', 0)), 1),
            'anomaly_score':   round(float(row['_if_score']), 4),
            'sensors_flagged': describe_anomaly(row),
        }

    # Most severe anomalies first (lowest score = most anomalous)
    anomaly_list = [
        row_to_dict(r) for _, r in
        anomaly_df.sort_values('_if_score').head(50).iterrows()
    ]

    # Most recent normal readings
    normal_list = [
        row_to_dict(r) for _, r in
        normal_df.sort_values('timestamp', ascending=False).head(10).iterrows()
    ]

    total   = len(df_valid)
    n_anom  = len(anomaly_df)
    rate    = round(n_anom / total * 100, 1) if total > 0 else 0.0

    if rate < 2:
        summary = 'System operating normally — very few anomalies detected.'
    elif rate < 8:
        summary = f'{n_anom} anomalous readings detected in the past {hours}h.'
    else:
        summary = f'High anomaly rate ({rate}%) — environmental instability detected.'

    return {
        'anomaly_count':    n_anom,
        'total_checked':    total,
        'anomaly_rate_pct': rate,
        'anomalies':        anomaly_list,
        'recent_normal':    normal_list,
        'summary':          summary,
    }

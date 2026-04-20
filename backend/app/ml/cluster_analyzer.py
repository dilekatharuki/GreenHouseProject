"""
K-Means Behavior Pattern Analyzer — runtime inference service.

Loads the trained KMeans from cluster_model.joblib,
fetches recent readings via data_service, classifies each reading
into a behavioral cluster, and returns:
  - Distribution of patterns over the requested period
  - Current greenhouse state (which cluster the latest reading belongs to)
  - Per-cluster statistics (mean sensor values)
"""

import os
import joblib
import numpy as np
import pandas as pd
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Any

_BUNDLE_PATH = os.path.join(os.path.dirname(__file__), 'cluster_model.joblib')

_bundle = None

def _load():
    global _bundle
    if _bundle is None:
        _bundle = joblib.load(_BUNDLE_PATH)
    return _bundle


# Cluster colour palette (for frontend charts)
_CLUSTER_COLORS = ['#22c55e', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6']


def analyze_behavior_patterns(data_service, hours: int = 168) -> Dict[str, Any]:
    """
    Classify recent readings into behavioral clusters.

    Parameters
    ----------
    data_service : DataService
        Injected data-access service.
    hours : int
        How many hours of history to analyse (default: 7 days).

    Returns
    -------
    {
      current_pattern     : {cluster_id, label, color, description},
      pattern_distribution: [ {cluster_id, label, color, count, percentage,
                               avg_soilMoisture, avg_temperature, avg_humidity,
                               avg_lightPercent, avg_soilTemperature} ],
      timeline            : [ {timestamp, cluster_id, label, color} ],  # hourly
      cluster_stats       : {<id>: {...}} from training,
      n_clusters          : int,
      hours_analyzed      : int,
      summary             : str,
    }
    """
    b = _load()
    model: Any          = b['model']
    scaler: Any         = b['scaler']
    feature_cols: list  = b['feature_cols']
    n_clusters: int     = b['n_clusters']
    cluster_labels: list = b['cluster_labels']
    cluster_stats: dict  = b['cluster_stats']

    # Fetch data ---------------------------------------------------------------
    end_time   = datetime.now(timezone.utc)
    start_time = end_time - timedelta(hours=hours)
    start_str  = start_time.strftime('%Y-%m-%dT%H:%M:%SZ')
    end_str    = end_time.strftime('%Y-%m-%dT%H:%M:%SZ')

    items = data_service._query_time_range(start_str, end_str)

    if not items:
        return {
            'current_pattern': None,
            'pattern_distribution': [],
            'timeline': [],
            'cluster_stats': cluster_stats,
            'n_clusters': n_clusters,
            'hours_analyzed': hours,
            'summary': 'No data available for clustering.'
        }

    df = data_service._items_to_dataframe(items)
    df = df.sort_values('timestamp')

    # Convert ADC → pct --------------------------------------------------------
    df['soilMoisture_pct'] = df['soilMoisture'] / 4095 * 100

    # Cyclical hour encoding (must match training) ------------------------------
    df['hour']     = pd.to_datetime(df['timestamp'], utc=True, errors='coerce').dt.hour.fillna(12)
    df['hour_sin'] = np.sin(2 * np.pi * df['hour'] / 24)
    df['hour_cos'] = np.cos(2 * np.pi * df['hour'] / 24)

    required = set(feature_cols)
    available = set(df.columns)
    if not required.issubset(available):
        return {
            'current_pattern': None, 'pattern_distribution': [],
            'timeline': [], 'cluster_stats': cluster_stats,
            'n_clusters': n_clusters, 'hours_analyzed': hours,
            'summary': f'Missing feature columns: {required - available}'
        }

    X = df[feature_cols].copy()
    valid_mask = X.notna().all(axis=1)
    X_valid    = X[valid_mask]
    df_valid   = df[valid_mask].copy()

    if len(X_valid) == 0:
        return {
            'current_pattern': None, 'pattern_distribution': [],
            'timeline': [], 'cluster_stats': cluster_stats,
            'n_clusters': n_clusters, 'hours_analyzed': hours,
            'summary': 'No valid rows after NA drop.'
        }

    # Predict clusters — pass DataFrame so scaler keeps feature names ----------
    X_df        = pd.DataFrame(X_valid.values, columns=feature_cols)
    X_scaled    = scaler.transform(X_df)
    cluster_ids = model.predict(X_scaled)
    df_valid    = df_valid.copy()
    df_valid['cluster_id'] = cluster_ids

    # Current pattern (latest reading) ----------------------------------------
    latest_cluster = int(df_valid['cluster_id'].iloc[-1])
    color = _CLUSTER_COLORS[latest_cluster % len(_CLUSTER_COLORS)]
    current_pattern = {
        'cluster_id':  latest_cluster,
        'label':       cluster_labels[latest_cluster],
        'color':       color,
        'description': _cluster_description(cluster_labels[latest_cluster]),
    }

    # Distribution over requested period ---------------------------------------
    counts = df_valid['cluster_id'].value_counts().to_dict()
    total  = len(df_valid)
    pattern_distribution = []
    for cid in range(n_clusters):
        cnt = counts.get(cid, 0)
        clr = _CLUSTER_COLORS[cid % len(_CLUSTER_COLORS)]
        subset = df_valid[df_valid['cluster_id'] == cid]
        pattern_distribution.append({
            'cluster_id':        cid,
            'label':             cluster_labels[cid],
            'color':             clr,
            'count':             cnt,
            'percentage':        round(cnt / total * 100, 1) if total > 0 else 0.0,
            'avg_soilMoisture':  round(float(subset['soilMoisture_pct'].mean()), 1) if cnt > 0 else 0.0,
            'avg_temperature':   round(float(subset['temperature'].mean()), 1) if cnt > 0 else 0.0,
            'avg_humidity':      round(float(subset['humidity'].mean()), 1) if cnt > 0 else 0.0,
            'avg_lightPercent':  round(float(subset['lightPercent'].mean()), 1) if cnt > 0 else 0.0,
            'avg_soilTemperature': round(float(subset['soilTemperature'].mean()), 1) if cnt > 0 else 0.0,
        })

    # Hourly timeline (resample to reduce data volume) -------------------------
    df_valid['ts'] = pd.to_datetime(df_valid['timestamp'], utc=True, errors='coerce')
    df_valid = df_valid.set_index('ts').sort_index()
    # Group by hour → take the mode cluster in each hour
    hourly = df_valid['cluster_id'].resample('1h').agg(lambda x: int(x.mode()[0]) if len(x) > 0 else -1)
    hourly = hourly[hourly >= 0]

    timeline = []
    for ts, cid in hourly.items():
        cid = int(cid)
        timeline.append({
            'timestamp':  ts.isoformat(),
            'cluster_id': cid,
            'label':      cluster_labels[cid],
            'color':      _CLUSTER_COLORS[cid % len(_CLUSTER_COLORS)],
        })

    # Summary ------------------------------------------------------------------
    dominant = max(pattern_distribution, key=lambda x: x['count'])
    summary = (
        f"Over the past {hours}h, the greenhouse spent {dominant['percentage']}% of "
        f"the time in '{dominant['label']}' state. "
        f"Current state: {current_pattern['label']}."
    )

    return {
        'current_pattern':      current_pattern,
        'pattern_distribution': pattern_distribution,
        'timeline':             timeline,
        'cluster_stats':        cluster_stats,
        'n_clusters':           n_clusters,
        'hours_analyzed':       hours,
        'summary':              summary,
    }


def _cluster_description(label: str) -> str:
    descriptions = {
        'Humid & Stable':      'High humidity with moderate temperature — ideal growing conditions.',
        'Well Watered':        'Soil moisture is optimal; temperatures trending cooler.',
        'Sensor Offline':      'Sensor disconnection or data transmission error detected.',
        'Normal Operation':    'Standard greenhouse conditions within expected ranges.',
        'Active Light Period': 'High light intensity — peak photosynthesis window.',
        'Heat & Dry Stress':   'Elevated temperature combined with low soil moisture — plant stress risk.',
        'Dry Stress':          'Soil moisture critically low — watering required.',
        'Warm & Humid':        'High temperature with elevated humidity — monitor for fungal risk.',
    }
    return descriptions.get(label, 'Greenhouse operating within observed historical patterns.')

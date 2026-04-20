"""
Train IsolationForest anomaly detection model.

Learns what "normal" greenhouse conditions look like from historical CSV data.
At runtime, any sensor reading that deviates significantly from learned patterns
is flagged as an anomaly — without hard-coded thresholds.

Also computes data-driven (ML-learned) thresholds: the range that covers 95% of
normal readings per sensor, used to replace hard-coded alert cutoffs.

Saves:
  backend/app/ml/anomaly_model.joblib  — dict containing:
    'model'      : fitted IsolationForest
    'scaler'     : fitted StandardScaler
    'feature_cols': list of feature column names
    'thresholds' : dict of {sensor: {lower, upper, unit}} learned from percentiles
"""

import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', '..'))

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler
import joblib

CSV_PATH = os.path.join(
    os.path.dirname(__file__), '..', '..', '..', 'output', 'processed_greenhouse_data_fixed.csv'
)
OUT_PATH = os.path.join(os.path.dirname(__file__), 'anomaly_model.joblib')

# ── Load data ─────────────────────────────────────────────────────────────────
df = pd.read_csv(CSV_PATH)
df['timestamp'] = pd.to_datetime(df['timestamp'], utc=True)
df = df.sort_values('timestamp')

# Convert soil moisture ADC → percentage
df['soilMoisture_pct'] = df['soilMoisture'] / 4095 * 100

FEATURE_COLS = ['soilMoisture_pct', 'temperature', 'humidity', 'lightPercent', 'soilTemperature']

X = df[FEATURE_COLS].dropna()
print(f"Training data: {len(X):,} rows")

# ── Scale ─────────────────────────────────────────────────────────────────────
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

# ── IsolationForest ───────────────────────────────────────────────────────────
# contamination=0.05 means the model expects ~5% of readings to be anomalous
model = IsolationForest(n_estimators=150, contamination=0.05, random_state=42, n_jobs=-1)
model.fit(X_scaled)

labels = model.predict(X_scaled)  # +1 = normal, -1 = anomaly
anomaly_mask = labels == -1
print(f"Anomalies found in training data: {anomaly_mask.sum()} ({anomaly_mask.mean()*100:.1f}%)")

# Evaluate: anomaly score distribution
scores = model.score_samples(X_scaled)
print(f"Score range: {scores.min():.3f} → {scores.max():.3f}")

# ── ML-learned thresholds (5th–95th percentile of NORMAL readings) ─────────
normal_df = X[~anomaly_mask].copy()

SENSOR_META = {
    'soilMoisture_pct': {'label': 'Soil Moisture', 'unit': '%', 'raw_col': None},
    'temperature':      {'label': 'Temperature',   'unit': '°C', 'raw_col': None},
    'humidity':         {'label': 'Humidity',       'unit': '%', 'raw_col': None},
    'lightPercent':     {'label': 'Light',          'unit': '%', 'raw_col': None},
    'soilTemperature':  {'label': 'Soil Temp',      'unit': '°C', 'raw_col': None},
}

thresholds = {}
for col, meta in SENSOR_META.items():
    data = normal_df[col].dropna()
    thresholds[col] = {
        'label':        meta['label'],
        'unit':         meta['unit'],
        'lower':        round(float(data.quantile(0.05)), 2),
        'upper':        round(float(data.quantile(0.95)), 2),
        'critical_low': round(float(data.quantile(0.02)), 2),
        'critical_high': round(float(data.quantile(0.98)), 2),
        'mean':         round(float(data.mean()), 2),
        'std':          round(float(data.std()), 2),
    }
    print(f"  {col}: normal range [{thresholds[col]['lower']:.2f} – {thresholds[col]['upper']:.2f}] {meta['unit']}")

# ── Save bundle ───────────────────────────────────────────────────────────────
bundle = {
    'model':        model,
    'scaler':       scaler,
    'feature_cols': FEATURE_COLS,
    'thresholds':   thresholds,
}
joblib.dump(bundle, OUT_PATH)
print(f"\nSaved → {OUT_PATH}")

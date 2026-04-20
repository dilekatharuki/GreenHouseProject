"""
Train K-Means behavior pattern clustering model.

Discovers natural groupings in greenhouse sensor data without supervision.
Each cluster represents a distinct "environmental state" (e.g., Optimal Growth,
Heat Stress, Dry Stress, Low-Light/Night).

Features used:
  soilMoisture_pct, temperature, humidity, lightPercent, soilTemperature,
  hour_of_day (cyclically encoded as sin/cos)

Saves:
  backend/app/ml/cluster_model.joblib  — dict containing:
    'model'        : fitted KMeans
    'scaler'       : fitted StandardScaler
    'feature_cols' : list of feature names
    'n_clusters'   : int
    'cluster_labels': list of human-readable cluster names
    'cluster_stats' : per-cluster mean values for each feature
"""

import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', '..'))

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import silhouette_score
import joblib

CSV_PATH = os.path.join(
    os.path.dirname(__file__), '..', '..', '..', 'output', 'processed_greenhouse_data_fixed.csv'
)
OUT_PATH = os.path.join(os.path.dirname(__file__), 'cluster_model.joblib')

# ── Load data ─────────────────────────────────────────────────────────────────
df = pd.read_csv(CSV_PATH)
df['timestamp'] = pd.to_datetime(df['timestamp'], utc=True)
df = df.sort_values('timestamp')

# Convert soil moisture ADC → percentage
df['soilMoisture_pct'] = df['soilMoisture'] / 4095 * 100

# Cyclical encoding of hour-of-day (better than raw integer for clustering)
df['hour'] = df['timestamp'].dt.hour
df['hour_sin'] = np.sin(2 * np.pi * df['hour'] / 24)
df['hour_cos'] = np.cos(2 * np.pi * df['hour'] / 24)

FEATURE_COLS = [
    'soilMoisture_pct', 'temperature', 'humidity',
    'lightPercent', 'soilTemperature', 'hour_sin', 'hour_cos'
]

X = df[FEATURE_COLS].dropna()
print(f"Training data: {len(X):,} rows")

# ── Scale ─────────────────────────────────────────────────────────────────────
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

# ── Find best K using silhouette score ────────────────────────────────────────
# Test k = 3, 4, 5 and pick the best
best_k, best_score = 4, -1
for k in [3, 4, 5]:
    km = KMeans(n_clusters=k, random_state=42, n_init=10)
    labels = km.fit_predict(X_scaled)
    sil = silhouette_score(X_scaled, labels, sample_size=5000, random_state=42)
    print(f"  k={k}  silhouette={sil:.4f}")
    if sil > best_score:
        best_k, best_score = k, sil

print(f"\nBest k = {best_k}  (silhouette = {best_score:.4f})")

# ── Final model ───────────────────────────────────────────────────────────────
model = KMeans(n_clusters=best_k, random_state=42, n_init=10)
cluster_ids = model.fit_predict(X_scaled)

X_labeled = X.copy()
X_labeled['cluster'] = cluster_ids

# ── Characterise clusters by their mean sensor values ────────────────────────
stats = X_labeled.groupby('cluster')[['soilMoisture_pct', 'temperature', 'humidity', 'lightPercent', 'soilTemperature']].mean()
print("\nCluster centroids (mean values):")
print(stats.round(2))

# Auto-label each cluster using data-relative thresholds (percentiles of overall data)
# so labels are meaningful even when one sensor dominates (e.g., low light always)
p25_moisture = float(X['soilMoisture_pct'].quantile(0.25))
p75_moisture = float(X['soilMoisture_pct'].quantile(0.75))
p75_temp     = float(X['temperature'].quantile(0.75))
p25_temp     = float(X['temperature'].quantile(0.25))
p75_light    = float(X['lightPercent'].quantile(0.75))
p25_humidity = float(X['humidity'].quantile(0.25))
p10_temp     = float(X['temperature'].quantile(0.10))
p10_humidity = float(X['humidity'].quantile(0.10))

p50_humidity = float(X['humidity'].quantile(0.50))  # ~72%

def auto_label(row):
    # Sensor error / offline state (temp and humidity are literally ~0)
    if row['temperature'] < 5 and row['humidity'] < 5:
        return 'Sensor Offline'
    # Active light period (unusually high light — above dataset 75th pct, only if >20%)
    if row['lightPercent'] > max(p75_light, 20):
        return 'Active Light Period'
    # Well-watered: high moisture
    if row['soilMoisture_pct'] >= p75_moisture:
        return 'Well Watered'
    # Heat & dry stress: above 75th pct temperature AND below 50th pct moisture
    if row['temperature'] >= p75_temp and row['soilMoisture_pct'] < (p25_moisture + p75_moisture) / 2:
        return 'Heat & Dry Stress'
    # Dry stress: below 25th pct moisture but temperature is moderate
    if row['soilMoisture_pct'] < p25_moisture:
        return 'Dry Stress'
    # Humid stable: humidity above median with moderate temperature
    if row['humidity'] > p50_humidity and row['temperature'] < p75_temp:
        return 'Humid & Stable'
    return 'Normal Operation'

cluster_labels = [auto_label(stats.loc[i]) for i in range(best_k)]
# Also check if light cluster exists manually (handle edge case)
for i in range(best_k):
    if stats.loc[i, 'lightPercent'] > 50:
        cluster_labels[i] = 'Active Light Period'
# Ensure unique labels
seen = {}
unique_labels = []
for lbl in cluster_labels:
    if lbl not in seen:
        seen[lbl] = 0
        unique_labels.append(lbl)
    else:
        seen[lbl] += 1
        unique_labels.append(f"{lbl} ({seen[lbl]})")
cluster_labels = unique_labels
print("\nCluster labels:", cluster_labels)

# Cluster distribution
for i, lbl in enumerate(cluster_labels):
    count = (cluster_ids == i).sum()
    print(f"  Cluster {i} '{lbl}': {count:,} samples ({count/len(cluster_ids)*100:.1f}%)")

# Per-cluster stats as dicts for API output
cluster_stats = {}
for i in range(best_k):
    row = stats.loc[i]
    cluster_stats[i] = {
        'label':          cluster_labels[i],
        'count':          int((cluster_ids == i).sum()),
        'percentage':     round(float((cluster_ids == i).mean() * 100), 1),
        'soilMoisture':   round(float(row['soilMoisture_pct']), 1),
        'temperature':    round(float(row['temperature']), 1),
        'humidity':       round(float(row['humidity']), 1),
        'lightPercent':   round(float(row['lightPercent']), 1),
        'soilTemperature': round(float(row['soilTemperature']), 1),
    }

# ── Save bundle ───────────────────────────────────────────────────────────────
bundle = {
    'model':         model,
    'scaler':        scaler,
    'feature_cols':  FEATURE_COLS,
    'n_clusters':    best_k,
    'cluster_labels': cluster_labels,
    'cluster_stats': cluster_stats,
}
joblib.dump(bundle, OUT_PATH)
print(f"\nSaved → {OUT_PATH}")

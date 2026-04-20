"""
Train a soil-dryness prediction model.

Goal: given the current sensor snapshot, predict the soil moisture (%)
  at each of the next 6 time steps (every 30 minutes → 3 hours forecast).

Features used:
  soilMoisture_pct, temperature, humidity, soilTemperature, lightPercent,
  plus 3 lag values of soil moisture (t-1, t-2, t-3 at 5-min resolution).

Target: soil moisture % 30, 60, 90, 120, 150, 180 min ahead.
  (computed by looking t+6, t+12, … steps forward in the 5-min resampled series)

Model: GradientBoostingRegressor per horizon (6 models), wrapped in a single
  MultiOutputRegressor.  Saved as backend/app/ml/dryness_model.joblib.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', '..'))

import pandas as pd
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.multioutput import MultiOutputRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error
import joblib

# ── Load & resample ───────────────────────────────────────────────────────────
CSV_PATH = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'output', 'processed_greenhouse_data_fixed.csv')
df = pd.read_csv(CSV_PATH)
df['timestamp'] = pd.to_datetime(df['timestamp'], utc=True)
df = df.sort_values('timestamp').set_index('timestamp')

# Convert raw ADC moisture → percentage
df['sm_pct'] = df['soilMoisture'] / 4095 * 100

# Resample to 5-minute intervals (mean)
cols = ['sm_pct', 'temperature', 'humidity', 'soilTemperature', 'lightPercent']
rs = df[cols].resample('5min').mean().dropna()

print(f"Resampled rows: {len(rs)}")

# ── Feature engineering ───────────────────────────────────────────────────────
HORIZONS = [6, 12, 18, 24, 30, 36]   # steps × 5 min = 30, 60, 90, 120, 150, 180 min

for lag in [1, 2, 3, 6, 12]:
    rs[f'sm_lag{lag}'] = rs['sm_pct'].shift(lag)

rs = rs.dropna()

feature_cols = [
    'sm_pct', 'temperature', 'humidity', 'soilTemperature', 'lightPercent',
    'sm_lag1', 'sm_lag2', 'sm_lag3', 'sm_lag6', 'sm_lag12',
]

# Build targets: soil moisture % at each horizon
targets = {}
for h in HORIZONS:
    targets[f'y_{h}'] = rs['sm_pct'].shift(-h)

target_df = pd.DataFrame(targets, index=rs.index).dropna()
X = rs.loc[target_df.index, feature_cols]
y = target_df.values   # shape (n, 6)

print(f"Training samples: {len(X)}")

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.15, shuffle=False)

# ── Train ─────────────────────────────────────────────────────────────────────
base = GradientBoostingRegressor(n_estimators=200, max_depth=4, learning_rate=0.05, random_state=42)
model = MultiOutputRegressor(base, n_jobs=-1)
model.fit(X_train, y_train)

# ── Evaluate ──────────────────────────────────────────────────────────────────
y_pred = model.predict(X_test)
for i, h in enumerate(HORIZONS):
    mae = mean_absolute_error(y_test[:, i], y_pred[:, i])
    print(f"  {h*5:4d} min horizon MAE: {mae:.2f}%")

# ── Save ──────────────────────────────────────────────────────────────────────
MODEL_DIR = os.path.dirname(__file__)
os.makedirs(MODEL_DIR, exist_ok=True)
out_path = os.path.join(MODEL_DIR, 'dryness_model.joblib')
joblib.dump({
    'model': model,
    'feature_cols': feature_cols,
    'horizons_min': [h * 5 for h in HORIZONS],  # [30, 60, 90, 120, 150, 180]
    'dry_threshold_pct': 35.0,
}, out_path)
print(f"\nModel saved → {out_path}")

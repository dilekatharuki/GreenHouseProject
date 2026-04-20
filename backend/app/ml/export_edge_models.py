"""
Train lightweight Edge AI models and export them as pure-C inference code
for the ESP32 firmware.

Generates:  esp32Firemware/edge_models.h

Models:
  1. RandomForestRegressor (100 trees, depth 6) - 30-min soil dryness forecast.
     m2cgen converts it to a self-contained C function, zero dependencies.

  2. Data-driven anomaly detection - uses the StandardScaler mean/std learned
     from real greenhouse data (same data as the IsolationForest was trained on).
     On the ESP32 a z-score check across all 5 features provides an anomaly
     score without needing to embed the full IsolationForest tree structure.

Usage:
    cd backend
    venv\Scripts\python app\ml\export_edge_models.py
"""

import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', '..'))

import pandas as pd
import numpy as np
import joblib
import m2cgen as m2c
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error

SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
FIRMWARE_DIR = os.path.join(SCRIPT_DIR, '..', '..', '..', 'esp32Firemware')
FIRMWARE_SUB = os.path.join(FIRMWARE_DIR, 'updated_arduino_code')  # subfolder with .ino
CSV_PATH     = os.path.join(SCRIPT_DIR, '..', '..', '..', 'output', 'processed_greenhouse_data_fixed.csv')
ANOMALY_PATH = os.path.join(SCRIPT_DIR, 'anomaly_model.joblib')
OUTPUT_H     = os.path.join(FIRMWARE_DIR, 'edge_models.h')
OUTPUT_H_SUB = os.path.join(FIRMWARE_SUB, 'edge_models.h')

DRY_THRESHOLD_PCT = 35.0

print("Loading data ...")
df = pd.read_csv(CSV_PATH)
df['timestamp'] = pd.to_datetime(df['timestamp'], utc=True)
df = df.sort_values('timestamp').set_index('timestamp')
df['sm_pct'] = df['soilMoisture'] / 4095 * 100
print(f"  Rows: {len(df):,}")

cols = ['sm_pct', 'temperature', 'humidity', 'soilTemperature', 'lightPercent']
rs = df[cols].resample('5min').mean().dropna()

for lag in [1, 2, 3, 6, 12]:
    rs[f'sm_lag{lag}'] = rs['sm_pct'].shift(lag)
rs = rs.dropna()

FEATURE_COLS = [
    'sm_pct', 'temperature', 'humidity', 'soilTemperature', 'lightPercent',
    'sm_lag1', 'sm_lag2', 'sm_lag3', 'sm_lag6', 'sm_lag12',
]

# Multi-output targets: SM% at 30, 60, 90, 120, 150, 180 min
# At 5-min resampling: 6 steps=30min, 12=60min, 18=90min, 24=120min, 30=150min, 36=180min
steps_list   = [6, 12, 18, 24, 30, 36]
horizons_min = [30, 60, 90, 120, 150, 180]

y_df = pd.DataFrame(
    {f'sm_h{h}': rs['sm_pct'].shift(-s) for h, s in zip(horizons_min, steps_list)}
)
y_df = y_df.dropna()
X    = rs.loc[y_df.index, FEATURE_COLS]
print(f"  Training samples: {len(X):,}")

X_train, X_test, y_train, y_test = train_test_split(X, y_df, test_size=0.15, shuffle=False)

# 20 trees × depth 4 multi-output ≈ same C code size as old 40-tree single-output
print("Training 6 single-output RandomForestRegressors (5 trees, max_depth=4) ...")
rf_models = []
mae_list  = []
for i, h in enumerate(horizons_min):
    rf_i = RandomForestRegressor(n_estimators=5, max_depth=4, random_state=42, n_jobs=-1)
    rf_i.fit(X_train, y_train.iloc[:, i])
    mae_i = mean_absolute_error(y_test.iloc[:, i], rf_i.predict(X_test))
    mae_list.append(mae_i)
    rf_models.append(rf_i)
    print(f"  MAE @{h}min: {mae_i:.2f}%")
mae = mae_list[0]  # 30-min MAE shown in header

print("Exporting 6 RandomForest models to C ...")
rf_c_parts = [
    m2c.export_to_c(rf_i, function_name=f"rf_predict_sm_{h}min")
    for rf_i, h in zip(rf_models, horizons_min)
]
rf_c = "\n\n".join(rf_c_parts)
print(f"  C code: {len(rf_c)/1024:.1f} KB")

print("Loading anomaly scaler ...")
anomaly_bundle  = joblib.load(ANOMALY_PATH)
scaler          = anomaly_bundle['scaler']
thresholds      = anomaly_bundle['thresholds']
anomaly_features = anomaly_bundle['feature_cols']

scaler_mean  = scaler.mean_.tolist()
scaler_scale = scaler.scale_.tolist()

thresh_lower  = [thresholds[c]['lower']        for c in anomaly_features]
thresh_upper  = [thresholds[c]['upper']        for c in anomaly_features]
thresh_crit_l = [thresholds[c]['critical_low'] for c in anomaly_features]
thresh_crit_h = [thresholds[c]['critical_high'] for c in anomaly_features]
thresh_labels = [thresholds[c]['label']        for c in anomaly_features]
thresh_units  = [thresholds[c]['unit']         for c in anomaly_features]

print("  Learned thresholds:")
for i, col in enumerate(anomaly_features):
    print(f"    {col}: [{thresh_lower[i]:.2f}, {thresh_upper[i]:.2f}] {thresh_units[i]}")

def arr_f(vals, fmt=":.6f"):
    return "{" + ", ".join((("{"+f"{v}"+fmt+"}") + "f") for v in vals) + "}"

def arr_f2(vals):
    return "{" + ", ".join(f"{v:.6f}f" for v in vals) + "}"

def arr_f3(vals):
    return "{" + ", ".join(f"{v:.3f}f" for v in vals) + "}"

sensor_names_c = "\n".join(
    f'    "{thresh_labels[i]} ({thresh_units[i]})"{"," if i<4 else ""}'
    for i in range(5)
)

header = f"""/**
 * edge_models.h  -  Auto-generated Edge AI inference code for ESP32
 * Generator: backend/app/ml/export_edge_models.py
 * DO NOT EDIT MANUALLY.
 *
 * PUBLIC API:
 *
 *   float edgePredict_DrynessIn30min(sm_pct, temperature, humidity,
 *       soilTemperature, lightPercent, sm_lag1..3, sm_lag6, sm_lag12);
 *   -> Predicted soil moisture % in 30 min. Below {DRY_THRESHOLD_PCT:.0f}% = dry risk.
 *
 *   EdgeAnomalyResult edgeDetect_Anomaly(soilMoisture_pct, temperature,
 *       humidity, lightPercent, soilTemperature);
 *   -> .is_anomaly, .is_critical, .max_zscore, .sensor_flags, .label
 *
 * Dryness model:  RandomForestRegressor (100 trees, max_depth=6), MAE={mae:.2f}%
 * Anomaly model:  IsolationForest-learned thresholds (5th-95th pct) + z-score
 */

#pragma once
#ifndef EDGE_MODELS_H
#define EDGE_MODELS_H

#include <stdint.h>
#include <math.h>

static const float EDGE_DRY_THRESHOLD_PCT = {DRY_THRESHOLD_PCT:.1f}f;

/* StandardScaler: feature order = {", ".join(anomaly_features)} */
static const float EDGE_SCALER_MEAN[5]  = {arr_f2(scaler_mean)};
static const float EDGE_SCALER_SCALE[5] = {arr_f2(scaler_scale)};

/* Warning range: 5th-95th percentile of normal IsolationForest training data */
static const float EDGE_WARN_LOW[5]  = {arr_f3(thresh_lower)};
static const float EDGE_WARN_HIGH[5] = {arr_f3(thresh_upper)};

/* Critical range: 2nd-98th percentile */
static const float EDGE_CRIT_LOW[5]  = {arr_f3(thresh_crit_l)};
static const float EDGE_CRIT_HIGH[5] = {arr_f3(thresh_crit_h)};

static const char* EDGE_SENSOR_NAMES[5] = {{
{sensor_names_c}
}};

typedef struct {{
    uint8_t  is_anomaly;
    uint8_t  is_critical;
    float    max_zscore;
    uint8_t  sensor_flags;
    const char* label;
}} EdgeAnomalyResult;

/* ---- RandomForest C code (auto-generated by m2cgen) ---- */
{rf_c}

/* ---- Public API wrappers ---- */

/**
 * edgePredict_DrynessMulti — 3-hour soil moisture forecast
 * out[0]=30min, out[1]=60min, out[2]=90min, out[3]=120min, out[4]=150min, out[5]=180min
 */
static inline void edgePredict_DrynessMulti(
    float sm_pct, float temperature, float humidity,
    float soilTemperature, float lightPercent,
    float sm_lag1, float sm_lag2, float sm_lag3,
    float sm_lag6, float sm_lag12,
    float *out)
{{
    double input[10] = {{
        (double)sm_pct, (double)temperature, (double)humidity,
        (double)soilTemperature, (double)lightPercent,
        (double)sm_lag1, (double)sm_lag2, (double)sm_lag3,
        (double)sm_lag6, (double)sm_lag12
    }};
    out[0] = (float)rf_predict_sm_30min(input);
    out[1] = (float)rf_predict_sm_60min(input);
    out[2] = (float)rf_predict_sm_90min(input);
    out[3] = (float)rf_predict_sm_120min(input);
    out[4] = (float)rf_predict_sm_150min(input);
    out[5] = (float)rf_predict_sm_180min(input);
    for (int i = 0; i < 6; i++) {{
        if (out[i] < 0.0f)   out[i] = 0.0f;
        if (out[i] > 100.0f) out[i] = 100.0f;
    }}
}}

/** Backward-compatible 30-min wrapper */
static inline float edgePredict_DrynessIn30min(
    float sm_pct, float temperature, float humidity,
    float soilTemperature, float lightPercent,
    float sm_lag1, float sm_lag2, float sm_lag3,
    float sm_lag6, float sm_lag12)
{{
    float out[6];
    edgePredict_DrynessMulti(sm_pct, temperature, humidity,
        soilTemperature, lightPercent,
        sm_lag1, sm_lag2, sm_lag3, sm_lag6, sm_lag12, out);
    return out[0];
}}

static inline EdgeAnomalyResult edgeDetect_Anomaly(
    float soilMoisture_pct, float temperature,
    float humidity, float lightPercent, float soilTemperature)
{{
    float vals[5] = {{soilMoisture_pct, temperature, humidity, lightPercent, soilTemperature}};
    EdgeAnomalyResult r;
    r.is_anomaly  = 0;
    r.is_critical = 0;
    r.max_zscore  = 0.0f;
    r.sensor_flags = 0;
    r.label = "Normal";

    for (int i = 0; i < 5; i++) {{
        float z = fabsf((vals[i] - EDGE_SCALER_MEAN[i]) / EDGE_SCALER_SCALE[i]);
        if (z > r.max_zscore) r.max_zscore = z;

        if (vals[i] < EDGE_CRIT_LOW[i] || vals[i] > EDGE_CRIT_HIGH[i]) {{
            r.is_anomaly  = 1;
            r.is_critical = 1;
            r.sensor_flags |= (uint8_t)(1 << i);
        }} else if (vals[i] < EDGE_WARN_LOW[i] || vals[i] > EDGE_WARN_HIGH[i]) {{
            r.is_anomaly  = 1;
            r.sensor_flags |= (uint8_t)(1 << i);
        }}
    }}

    if      (r.is_critical) r.label = "Critical";
    else if (r.is_anomaly)  r.label = "Warning";

    return r;
}}

#endif /* EDGE_MODELS_H */
"""

os.makedirs(FIRMWARE_DIR, exist_ok=True)
with open(OUTPUT_H, 'w', encoding='utf-8') as f:
    f.write(header)
print(f"\nWritten: {OUTPUT_H}")
print(f"Size: {os.path.getsize(OUTPUT_H)/1024:.1f} KB")

# Also write to updated_arduino_code subfolder (where the .ino lives)
os.makedirs(FIRMWARE_SUB, exist_ok=True)
with open(OUTPUT_H_SUB, 'w', encoding='utf-8') as f:
    f.write(header)
print(f"Written: {OUTPUT_H_SUB}")

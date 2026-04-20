import os
import pandas as pd

# ---------------------------------
# 0. Create output folder
# ---------------------------------
os.makedirs("../output", exist_ok=True)

# ---------------------------------
# 1. Load dataset
# ---------------------------------
df = pd.read_csv("../data/final_greenhouse_dataset.csv")

# ---------------------------------
# 2. Basic inspection
# ---------------------------------
print("First 5 rows:")
print(df.head())

print("\nDataset info:")
print(df.info())

print("\nShape:", df.shape)
print("\nColumns:", df.columns.tolist())

print("\nMissing values before cleaning:\n", df.isnull().sum())
print("\nDuplicates before cleaning:", df.duplicated().sum())

# ---------------------------------
# 3. Remove irrelevant/problematic columns
# ---------------------------------
df = df.drop(columns=['deviceId', 'lightState', 'moisture_status'], errors='ignore')

print("\nColumns after removing irrelevant/problematic columns:\n", df.columns.tolist())

# ---------------------------------
# 4. Convert timestamp
# ---------------------------------
df['timestamp'] = pd.to_datetime(df['timestamp'], errors='coerce')

# Remove rows where timestamp is invalid
df = df.dropna(subset=['timestamp'])

# ---------------------------------
# 5. Handle missing values
# ---------------------------------

# Categorical columns
categorical_cols = [
    'temperature_status',
    'light_condition',
    'stress_level',
    'alert_level',
    'recommendation',
    'time_of_day',
    'day_of_week'
]

# Fill missing categorical values, then convert to category
for col in categorical_cols:
    if col in df.columns:
        df[col] = df[col].fillna('Unknown').astype('category')

# Fill missing numeric values with mean
numeric_cols = df.select_dtypes(include=['float64', 'int64']).columns
df[numeric_cols] = df[numeric_cols].fillna(df[numeric_cols].mean())

# ---------------------------------
# 6. Remove duplicates
# ---------------------------------
df = df.drop_duplicates()

# ---------------------------------
# 7. Handle outliers using IQR
# ---------------------------------
def remove_outliers(dataframe, column):
    Q1 = dataframe[column].quantile(0.25)
    Q3 = dataframe[column].quantile(0.75)
    IQR = Q3 - Q1

    lower = Q1 - 1.5 * IQR
    upper = Q3 + 1.5 * IQR

    return dataframe[(dataframe[column] >= lower) & (dataframe[column] <= upper)]

outlier_cols = ['soilMoisture', 'temperature', 'humidity', 'lightPercent']

for col in outlier_cols:
    if col in df.columns:
        df = remove_outliers(df, col)

# ---------------------------------
# 8. Recreate moisture_status cleanly
# ---------------------------------
if 'soilMoisture' in df.columns:
    df['soilMoisture'] = df['soilMoisture'].fillna(df['soilMoisture'].mean())

    # For capacitive soil moisture sensors (raw ADC values)
    # High moisture (wet): lower readings
    # Low moisture (dry): higher readings
    df['moisture_status'] = pd.cut(
        df['soilMoisture'],
        bins=[0, 1500, 2200, 5000],
        labels=['High', 'Optimal', 'Low']
    )

    df['moisture_status'] = df['moisture_status'].cat.add_categories('Unknown')
    df['moisture_status'] = df['moisture_status'].fillna('Unknown')
    df['moisture_status'] = df['moisture_status'].astype('category')

# ---------------------------------
# 9. Additional feature engineering
# ---------------------------------
df['hour'] = df['timestamp'].dt.hour
df['is_weekend'] = df['day_of_week'].isin(['Saturday', 'Sunday'])

# ---------------------------------
# 10. Remove unnecessary columns for dashboard
# ---------------------------------
df = df.drop(columns=['lightLevel', 'hour', 'is_weekend'], errors='ignore')

print("\nFinal columns selected for dashboard:\n", df.columns.tolist())

# ---------------------------------
# 11. Sort dataset
# ---------------------------------
df = df.sort_values(by='timestamp')

# ---------------------------------
# 12. Final inspection
# ---------------------------------
print("\nMissing values after cleaning:\n", df.isnull().sum())
print("\nDuplicates after cleaning:", df.duplicated().sum())
print("\nFinal shape:", df.shape)
print("\nFinal columns:\n", df.columns.tolist())

# ---------------------------------
# 13. Save cleaned dataset
# ---------------------------------
output_path = "../output/cleaned_dataset.csv"
df.to_csv(output_path, index=False)

print(f"\nCleaned dataset saved successfully at {output_path}")
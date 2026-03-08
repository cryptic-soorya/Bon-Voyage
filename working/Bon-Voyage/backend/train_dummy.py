# backend/train_dummy.py
import pickle
import numpy as np
import os
import xgboost as xgb
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import SGDOneClassSVM

# 1. Setup Folders
base_path = os.path.dirname(os.path.abspath(__file__))
models_dir = os.path.join(base_path, "models")

if not os.path.exists(models_dir):
    os.makedirs(models_dir)
    print(f"📂 Created folder: {models_dir}")

print("🧠 Generating Synthetic Intelligence...")

# 2. Generate Fake Data (Speed, Course, Lat, Lon)
# We treat "Normal" as Speed 12-16kn
X_train = np.random.normal(loc=[14, 180, 25, -90], scale=[2, 30, 5, 5], size=(1000, 4))

# 3. Train Scaler (The Memory)
print("   - Training Scaler...")
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X_train)
with open(os.path.join(models_dir, "scaler.pkl"), "wb") as f:
    pickle.dump(scaler, f)

# 4. Train Scout (The Anomaly Detector)
print("   - Training Scout (Isolation)...")
scout = SGDOneClassSVM(nu=0.1)
scout.fit(X_scaled)
with open(os.path.join(models_dir, "scout_model.pkl"), "wb") as f:
    pickle.dump(scout, f)

# 5. Train Judge (The XGBoost Risk Scorer)
print("   - Training Judge (XGBoost)...")
# Fake risk labels: Higher speed = Higher risk
y_train = (X_train[:, 0] - 10) * 10 
y_train = np.clip(y_train, 0, 100)

judge = xgb.XGBRegressor()
judge.fit(X_scaled, y_train)
judge.save_model(os.path.join(models_dir, "judge_model.ubj"))

print("✅ DONE! Models saved in /backend/models/")
print("🚀 You can now restart your server.")
import pickle
import xgboost as xgb
import numpy as np
import shap
import pandas as pd
from math import radians, cos, sin, asin, sqrt
from datetime import datetime

# --- CONFIGURATION ---
RED_SEA_CENTER = (14.5, 42.5) # Approx center of conflict zone
FEATURES = ['speed', 'course', 'dist_to_conflict', 'time_delta']

class NeuralRiskEngine:
    def __init__(self):
        print("🧠 Loading Neural Artifacts...")
        # 1. Load Scaler
        with open("models/scaler.pkl", "rb") as f:
            self.scaler = pickle.load(f)
            
        # 2. Load Scout (Anomaly)
        with open("models/scout_model.pkl", "rb") as f:
            self.scout = pickle.load(f)
            
        # 3. Load Judge (XGBoost)
        self.judge = xgb.Booster()
        self.judge.load_model("models/judge_model.ubj")
        
        # 4. Initialize SHAP Explainer (For "Why?")
        # Note: We use TreeExplainer for XGBoost
        self.explainer = shap.TreeExplainer(self.judge)
        
        # State tracking for Ghost Ships (MMSI -> Last Timestamp)
        self.vessel_state = {} 

    def _haversine(self, lat1, lon1, lat2, lon2):
        """Calculate distance (km) between two points on Earth"""
        lon1, lat1, lon2, lat2 = map(radians, [lon1, lat1, lon2, lat2])
        dlon = lon2 - lon1 
        dlat = lat2 - lat1 
        a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
        c = 2 * asin(sqrt(a)) 
        r = 6371 # Radius of earth in kilometers
        return c * r

    def analyze_ping(self, mmsi, lat, lon, speed, course, timestamp):
        # --- A. FEATURE ENGINEERING ---
        
        # 1. Distance to Conflict (Red Sea)
        dist_conflict = self._haversine(lat, lon, RED_SEA_CENTER[0], RED_SEA_CENTER[1])
        
        # 2. Time Delta (Ghost Ship Logic)
        last_time = self.vessel_state.get(mmsi)
        if last_time:
            time_delta = (timestamp - last_time).total_seconds()
        else:
            time_delta = 0 # First ping
        
        # Update state
        self.vessel_state[mmsi] = timestamp
        
        # Prepare Input Vector [Speed, Course, Distance, TimeDelta]
        # These MUST match the order you trained on!
        raw_features = np.array([[speed, course, dist_conflict, time_delta]])
        
        # --- B. INFERENCE PIPELINE ---
        
        # 1. Scale
        scaled_features = self.scaler.transform(raw_features)
        
        # 2. Scout (Anomaly Detection)
        # Returns -1 (Anomaly) or 1 (Normal)
        scout_verdict = self.scout.predict(scaled_features)[0]
        is_anomaly = True if scout_verdict == -1 else False
        
        # 3. Judge (Risk Scoring)
        dmatrix = xgb.DMatrix(scaled_features, feature_names=FEATURES)
        raw_risk = self.judge.predict(dmatrix)[0]
        final_risk = min(max(raw_risk * 100, 0), 100) # Clamp 0-100
        
        # Override for Anomaly
        if is_anomaly:
            final_risk = max(final_risk, 90)
            
        # --- C. EXPLAINABILITY (SHAP) ---
        # Calculate SHAP values to find top contributor
        shap_values = self.explainer.shap_values(dmatrix)[0]
        
        # Find which feature contributed most to the risk
        # shap_values is an array matching FEATURES order
        max_idx = np.argmax(np.abs(shap_values))
        top_reason = FEATURES[max_idx]
        
        # Human Readable Reason
        reason_map = {
            'speed': "ABNORMAL SPEED DETECTED",
            'course': "ERRATIC COURSE CHANGE",
            'dist_to_conflict': "PROXIMITY TO WAR ZONE",
            'time_delta': "AIS SIGNAL GAP (GHOSTING)"
        }
        human_reason = reason_map.get(top_reason, "COMPLEX PATTERN DETECTED")

        return {
            "risk_score": int(final_risk),
            "is_ghost": True if (time_delta > 3600 or is_anomaly) else False, # >1 hour gap = ghost
            "alert": human_reason,
            "dist_to_war": int(dist_conflict)
        }
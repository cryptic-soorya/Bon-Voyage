import pickle
import numpy as np
import os

# --- SAFE IMPORT BLOCK ---
try:
    import xgboost as xgb
except Exception as e: 
    print(f"⚠️ XGBoost Library Missing or Broken: {e}")
    xgb = None
# -------------------------

class NeuralRiskEngine:  # <--- MAKE SURE THIS LINE EXISTS AND IS NOT INDENTED
    def __init__(self):
        self.loaded = False
        try:
            print("🧠 Attempting to load Neural Artifacts...")
            base_path = os.path.dirname(__file__)
            
            with open(os.path.join(base_path, "models/scaler.pkl"), "rb") as f:
                self.scaler = pickle.load(f)
            
            with open(os.path.join(base_path, "models/scout_model.pkl"), "rb") as f:
                self.scout = pickle.load(f)
            
            if xgb:
                self.judge = xgb.Booster()
                self.judge.load_model(os.path.join(base_path, "models/judge_model.ubj"))
                self.loaded = True
                print("✅ SYSTEMS ONLINE: Models Loaded Successfully.")
            else:
                print("⚠️ XGBoost missing. Running in Simulation Mode.")

        except Exception as e:
            print(f"⚠️ MODEL LOAD FAILED: {e}")
            self.loaded = False

    def analyze(self, speed, course):
        if self.loaded:
            # REAL MODE
            input_vector = np.array([[speed, course, 0, 0]]) 
            scaled = self.scaler.transform(input_vector)
            
            scout_verdict = self.scout.predict(scaled)[0]
            is_anomaly = True if scout_verdict == -1 else False
            
            dmatrix = xgb.DMatrix(scaled)
            risk = self.judge.predict(dmatrix)[0]
            risk = max(0, min(100, risk * 10)) # Scaling tweak

            return {
                "risk_score": int(risk),
                "is_anomaly": is_anomaly,
                "engine_mode": "NEURAL"
            }
        else:
            # SIMULATION MODE
            risk = 10
            if speed > 16: risk += 50
            return {
                "risk_score": int(risk),
                "is_anomaly": False,
                "engine_mode": "SIMULATION"
            }
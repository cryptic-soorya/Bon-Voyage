import os
import pickle
import numpy as np

# XGBoost is optional — graceful fallback if not installed
try:
    import xgboost as xgb
    XGB_AVAILABLE = True
except ImportError:
    XGB_AVAILABLE = False

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

class NeuralRiskEngine:
    def __init__(self):
        print("🧠 Attempting to load Neural Artifacts...")
        self.judge = None    # XGBoost risk scorer
        self.scout = None    # Anomaly detector
        self.scaler = None   # Feature scaler
        self.mode = "SIMULATION"

        try:
            # Load scaler
            scaler_path = os.path.join(BASE_DIR, "models", "scaler.pkl")
            with open(scaler_path, "rb") as f:
                self.scaler = pickle.load(f)

            # Load anomaly scout
            scout_path = os.path.join(BASE_DIR, "models", "scout_model.pkl")
            with open(scout_path, "rb") as f:
                self.scout = pickle.load(f)

            # Load XGBoost judge
            if XGB_AVAILABLE:
                judge_path = os.path.join(BASE_DIR, "models", "judge_model.ubj")
                self.judge = xgb.Booster()
                self.judge.load_model(judge_path)

            self.mode = "NEURAL"
            print("✅ SYSTEMS ONLINE: Models Loaded Successfully.")

        except Exception as e:
            print(f"⚠️  Model load failed: {e}. Running in SIMULATION mode.")
            self.mode = "SIMULATION"

    def _build_features(self, speed: float, course: float) -> np.ndarray:
        """
        Build a feature vector from speed + course.
        Derives extra signals to match typical maritime training features.
        """
        speed_x = speed * np.cos(np.radians(course))
        speed_y = speed * np.sin(np.radians(course))
        course_sin = np.sin(np.radians(course))
        course_cos = np.cos(np.radians(course))

        # Feature order must match training — adjust if needed
        features = np.array([[
            speed,        # raw speed
            course,       # raw course
            speed_x,      # speed component X
            speed_y,      # speed component Y
            course_sin,   # course sine
            course_cos,   # course cosine
        ]], dtype=np.float32)

        return features

    def analyze(self, speed: float, course: float) -> dict:
        """
        Main entry point. Returns:
          {
            "risk_score": float (0–100),
            "is_anomaly": bool,
            "engine_mode": str
          }
        """
        if self.mode == "SIMULATION" or self.scaler is None:
            return self._simulate(speed, course)

        try:
            features = self._build_features(speed, course)

            # Scale features
            scaled = self.scaler.transform(features)

            # Anomaly detection
            is_anomaly = False
            if self.scout is not None:
                prediction = self.scout.predict(scaled)
                is_anomaly = bool(int(prediction[0]) == -1) # IsolationForest: -1 = anomaly

            # Risk scoring
            risk_score = 50.0  # fallback
            if self.judge is not None:
                dmatrix = xgb.DMatrix(scaled)
                raw = self.judge.predict(dmatrix)
                val = float(raw[0])
                # Normalize to 0–100 if model outputs probability (0–1)
                risk_score = round(val * 100 if val <= 1.0 else min(val, 100.0), 2)

            # Boost score if anomaly detected
            if is_anomaly:
                risk_score = min(100.0, risk_score + 25.0)

            return {
                "risk_score": risk_score,
                "is_anomaly": is_anomaly,
                "engine_mode": "NEURAL"
            }

        except Exception as e:
            print(f"⚠️  Inference error: {e}. Falling back to simulation.")
            return self._simulate(speed, course)

    def _simulate(self, speed: float, course: float) -> dict:
        """Deterministic simulation fallback — no randomness, backend controls it."""
        # Higher speed + erratic course = higher risk
        speed_risk = min(speed / 30.0, 1.0) * 40
        course_risk = abs(np.sin(np.radians(course * 3))) * 30
        base_risk = round(speed_risk + course_risk + 10, 2)
        base_risk = min(base_risk, 100.0)
        is_anomaly = bool(base_risk > 75)

        return {
            "risk_score": base_risk,
            "is_anomaly": is_anomaly,
            "engine_mode": "SIMULATION"
        }

    # ── Legacy compatibility ──────────────────────────────────────
    def evaluate_voyage(self, telemetry: dict) -> dict:
        """Backward-compat wrapper for old main.py calls."""
        speed = telemetry.get("sog", 15.0)
        course = telemetry.get("course", 180.0)
        result = self.analyze(speed=speed, course=course)
        return {
            "risk_score": result["risk_score"],
            "is_anomaly": result["is_anomaly"],
        }
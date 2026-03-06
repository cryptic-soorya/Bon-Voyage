import asyncio
import json
import random
import math
import numpy as np
from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from sklearn.ensemble import IsolationForest
from geopy.distance import geodesic

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- 1. THE SIMULATION ENGINE ---
class VoyageSimulator:
    def __init__(self):
        # Route: Houston (Gulf) -> Rotterdam (Europe)
        self.start_coords = (29.3013, -94.7977) 
        self.end_coords = (51.9225, 4.4792)
        self.current_step = 0
        self.total_steps = 100
        
        # Train a dummy Anomaly Detector on initialization
        self.ml_model = IsolationForest(contamination=0.1)
        # Train on "Normal" data (Speed 12-15kn, Waves 1-2m)
        X_train = np.random.normal(loc=[14, 1.5], scale=[2, 0.5], size=(100, 2))
        self.ml_model.fit(X_train)

    def interpolate_route(self):
        # Generate points along the great circle path
        path = []
        for i in range(self.total_steps):
            fraction = i / self.total_steps
            lat = self.start_coords[0] + (self.end_coords[0] - self.start_coords[0]) * fraction
            lon = self.start_coords[1] + (self.end_coords[1] - self.start_coords[1]) * fraction
            
            # Add some "wobble" to make it look real
            lat += random.uniform(-0.1, 0.1)
            path.append((lat, lon))
        return path

    def get_next_packet(self, route_points):
        if self.current_step >= len(route_points):
            self.current_step = 0 # Loop the simulation
        
        lat, lon = route_points[self.current_step]
        
        # --- SCENARIO INJECTION (The "Events") ---
        
        # Default Conditions
        speed = 14.0 + random.uniform(-1, 1)
        wave_height = 1.5 + random.uniform(-0.2, 0.2)
        wind_speed = 15.0 + random.uniform(-2, 2)
        is_ghost = False
        in_war_zone = False
        
        # EVENT 1: THE STORM (Steps 30-45)
        if 30 <= self.current_step <= 45:
            wave_height = 6.5 + random.uniform(0, 1.5) # Massive waves
            wind_speed = 65.0 # Hurricane force
            speed = 8.0 # Ship slows down
            
        # EVENT 2: GHOST SHIP / DARK FLEET (Steps 70-80)
        if 70 <= self.current_step <= 80:
            is_ghost = True
            speed = 0.0 # Transponder off/Data loss
            
        # EVENT 3: GEOPOLITICAL ZONE (Steps 85-90)
        # Pretend we are passing a conflict zone
        if 85 <= self.current_step <= 90:
            in_war_zone = True

        # --- ML RISK CALCULATION ---
        
        # 1. Ask ML Model: "Is this weird?"
        # Input: [Speed, WaveHeight]
        features = [[speed, wave_height]]
        anomaly_score = self.ml_model.predict(features)[0] # -1 is Anomaly
        
        # 2. Expert Rules
        risk_score = 10 # Base risk
        reasons = []
        
        if anomaly_score == -1:
            risk_score += 20
            reasons.append("Abnormal Behavior")
            
        if wave_height > 5.0:
            risk_score += 40
            reasons.append("CRITICAL WEATHER")
            
        if is_ghost:
            risk_score = 95
            reasons.append("DARK FLEET SIGNAL DETECTED")
            
        if in_war_zone:
            risk_score += 50
            reasons.append("WAR RISK SURCHARGE")
            
        # Cap risk at 100
        risk_score = min(risk_score, 100)
        
        # 3. Financial Impact
        base_premium = 25000
        actual_premium = base_premium * (1 + (risk_score / 50))

        self.current_step += 1
        
        return {
            "timestamp": self.current_step, # Just a counter for demo
            "lat": lat,
            "lon": lon,
            "speed": round(speed, 1),
            "wave_height": round(wave_height, 1),
            "wind_speed": int(wind_speed),
            "risk_score": int(risk_score),
            "premium": int(actual_premium),
            "alerts": reasons,
            "is_ghost": is_ghost
        }

simulator = VoyageSimulator()
route = simulator.interpolate_route()

@app.websocket("/ws/stream")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    while True:
        data = simulator.get_next_packet(route)
        await websocket.send_text(json.dumps(data))
        await asyncio.sleep(0.2) # Update every 200ms
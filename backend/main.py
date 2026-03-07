from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
import asyncio
import json
import random
from datetime import datetime, timedelta
from risk_engine import NeuralRiskEngine # Import the file we just made

app = FastAPI()

# Initialize the Brain
engine = NeuralRiskEngine()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.websocket("/ws/stream")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    
    # SIMULATION STATE
    # Let's pretend we are moving towards the Red Sea
    lat, lon = 20.0, 38.0 
    current_time = datetime.now()
    mmsi = "123456789"
    
    while True:
        # 1. Simulate Movement (Drifting towards War Zone)
        lat -= 0.05 
        lon += 0.05
        
        # 2. Simulate Events
        # Normal Speed
        speed = 14.0 + random.uniform(-0.5, 0.5) 
        course = 135
        
        # Trigger Ghost Event after 50 steps
        # We simulate a massive time jump (signal lost for 4 hours)
        if 20 < lat < 22: # Arbitrary trigger zone
             current_time += timedelta(hours=4) 
             speed = 0.5 # Stopped
        else:
             current_time += timedelta(minutes=10) # Normal ping

        # 3. ASK THE ENGINE
        analysis = engine.analyze_ping(
            mmsi=mmsi,
            lat=lat,
            lon=lon,
            speed=speed,
            course=course,
            timestamp=current_time
        )
        
        # 4. Calculate Premium
        base_premium = 45000
        premium = base_premium * (1 + (analysis['risk_score'] / 100))

        # 5. Send to Frontend
        payload = {
            "lat": lat,
            "lon": lon,
            "risk_score": analysis['risk_score'],
            "premium": int(premium),
            "alert": analysis['alert'],
            "is_ghost": analysis['is_ghost'],
            "dist_to_war": analysis['dist_to_war']
        }
        
        await websocket.send_text(json.dumps(payload))
        await asyncio.sleep(0.5)
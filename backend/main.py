import json
import asyncio
import random
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from risk_engine import NeuralRiskEngine

app = FastAPI(title="Nautica AI Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize the AI Engine
ai_engine = NeuralRiskEngine()

class VoyageRequest(BaseModel):
    cargo_value_millions: float
    start_port: str
    end_port: str
    sog: float
    wind_speed: float
    wave_height: float
    distance_to_conflict: float

@app.post("/predict")
async def calculate_risk(voyage: VoyageRequest):
    try:
        # FIXED: Call 'analyze' instead of 'evaluate_voyage'
        # Assuming course is 180 (straight down) for the static POST endpoint
        analysis = ai_engine.analyze(speed=voyage.sog, course=180.0)
        
        base_premium = voyage.cargo_value_millions * 250
        ai_adjustment = base_premium * (analysis["risk_score"] * 1.5)
        final_premium = base_premium + ai_adjustment
        
        if analysis["is_anomaly"]:
            final_premium += 100000 

        return {
            "base_premium": base_premium,
            "final_premium": final_premium,
            "risk_score": round(analysis["risk_score"], 4),
            "flags": {
                "ghost_ship_detected": analysis["is_anomaly"],
                "high_risk_zone": bool(voyage.distance_to_conflict < 100)
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("🟢 FRONTEND CONNECTED TO WEBSOCKET!")
    
    # Starting conditions for our live simulation
    speed = 15.0
    course = 120.0 # Degrees

    try:
        while True:
            # 1. Dynamically change the ship's data every 2 seconds
            speed = max(0.0, speed + random.uniform(-1.5, 2.0))
            course = (course + random.uniform(-5.0, 5.0)) % 360
            
            # 2. RUN THROUGH YOUR AI ENGINE (FIXED METHOD CALL!)
            try:
                # We pass speed and course, exactly as risk_engine.py expects
                analysis = ai_engine.analyze(speed=speed, course=course)
            except Exception as e:
                print(f"⚠️ AI ENGINE ERROR: {e}")
                analysis = {"risk_score": 99, "is_anomaly": True, "engine_mode": "ERROR"} 

            # 3. Format exactly how React expects it
            real_payload = {
                "engine_mode": analysis["engine_mode"], # "NEURAL" or "SIMULATION"
                "speed": round(speed, 2),
                "risk_score": analysis["risk_score"], 
                "is_anomaly": analysis["is_anomaly"],           
                "message": "⚠️ ANOMALY DETECTED" if analysis["is_anomaly"] else f"Nominal. Course: {round(course)}°"
            }
            
            # 4. Print to terminal so YOU know it's working
            print(f"📡 SENDING TO REACT: Speed: {real_payload['speed']} | Risk: {real_payload['risk_score']} | Mode: {real_payload['engine_mode']}")
            
            # 5. Send to React
            await websocket.send_text(json.dumps(real_payload))
            await asyncio.sleep(2)

    except WebSocketDisconnect:
        print("🟡 Frontend disconnected.")
    except Exception as e:
        print(f"🔴 WebSocket CRASHED: {repr(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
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
    # ... (Keeping your original predict endpoint intact) ...
    try:
        telemetry = {
            "sog": voyage.sog,
            "wind_speed": voyage.wind_speed,
            "wave_height": voyage.wave_height,
            "distance_to_conflict": voyage.distance_to_conflict
        }
        analysis = ai_engine.evaluate_voyage(telemetry)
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

# --- THE FIXED WEBSOCKET ---
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("🟢 FRONTEND CONNECTED TO WEBSOCKET!")
    
    # Starting conditions for our live simulation
    sog = 18.5
    wind_speed = 12.0
    wave_height = 2.0
    distance_to_conflict = 500.0

    try:
        while True:
            # 1. Dynamically change the ship's data every 2 seconds
            sog = max(0.0, sog + random.uniform(-0.5, 0.5))
            wind_speed = max(0.0, wind_speed + random.uniform(-1.5, 2.0))
            wave_height = max(0.0, wave_height + random.uniform(-0.3, 0.4))
            distance_to_conflict = max(0.0, distance_to_conflict - random.uniform(5.0, 15.0)) 

            telemetry = {
                "sog": round(sog, 2),
                "wind_speed": round(wind_speed, 2),
                "wave_height": round(wave_height, 2),
                "distance_to_conflict": round(distance_to_conflict, 2)
            }
            
            # 2. RUN THROUGH YOUR AI ENGINE
            try:
                analysis = ai_engine.evaluate_voyage(telemetry)
            except Exception as e:
                print(f"⚠️ AI ENGINE ERROR: {e}")
                analysis = {"risk_score": 99.9, "is_anomaly": True} # Fallback if AI crashes

            # 3. Format for React
            real_payload = {
                "engine_mode": "CRUISING" if sog > 10 else "MANEUVERING",
                "speed": telemetry["sog"],
                "risk_score": round(analysis["risk_score"], 2), 
                "is_anomaly": analysis["is_anomaly"],           
                "message": "⚠️ ANOMALY DETECTED" if analysis["is_anomaly"] else f"Nominal. Dist to conflict: {telemetry['distance_to_conflict']}km"
            }
            
            # 4. Print to terminal so YOU know it's working
            print(f"📡 SENDING TO REACT: Speed: {real_payload['speed']} | Risk: {real_payload['risk_score']}")
            
            # 5. Send to React
            await websocket.send_text(json.dumps(real_payload))
            await asyncio.sleep(2)

    except WebSocketDisconnect:
        print("🟡 Frontend disconnected.")
    except Exception as e:
        print(f"🔴 WebSocket CRASHED: {repr(e)}")

if __name__ == "__main__":
    import uvicorn
    # The --reload flag forces it to use the newest saved code!
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
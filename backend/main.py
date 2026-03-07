import json
import asyncio
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from risk_engine import NeuralRiskEngine

app = FastAPI(title="Nautica AI Backend")

# Enable CORS so your React frontend can talk to this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allows your React app to connect
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize the AI Engine
ai_engine = NeuralRiskEngine()

# What React will send us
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
        # NOTE: The keys here MUST exactly match the columns your teammate trained the model on!
        telemetry = {
            "sog": voyage.sog,
            "wind_speed": voyage.wind_speed,
            "wave_height": voyage.wave_height,
            "distance_to_conflict": voyage.distance_to_conflict
        }
        
        # Run the AI models
        analysis = ai_engine.evaluate_voyage(telemetry)
        
        # Base financial logic
        base_premium = voyage.cargo_value_millions * 250
        
        # AI-driven premium adjustment
        ai_adjustment = base_premium * (analysis["risk_score"] * 1.5)
        final_premium = base_premium + ai_adjustment
        
        # Heavy penalty for Ghost Ship detection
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
# --- ADD THIS NEW WEBSOCKET ENDPOINT ---
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("🟢 Client connected to WebSocket!")
    try:
        while True:
            mock_telemetry = {
                "engine_mode": "CRUISING",
                "speed": 18.5,
                "risk_score": 42.1,
                "is_anomaly": False,
                "message": "All systems nominal. No risks detected."
            }
            
            await websocket.send_text(json.dumps(mock_telemetry))
            await asyncio.sleep(2)

    except WebSocketDisconnect:
        print("🟡 Client disconnected (Normal behavior during React reloads)")
    except Exception as e:
        # THIS WILL CATCH ANY CRASHES (like forgetting to import asyncio)
        print(f"🔴 WebSocket CRASHED. Reason: {repr(e)}")
# ---------------------------------------

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
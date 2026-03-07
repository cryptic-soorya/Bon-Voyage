import json
import asyncio
import random
import httpx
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

ai_engine = NeuralRiskEngine()

# ── ALL ROUTE WAYPOINTS FOR EVERY UI PORT PAIR ────────────────────
# Each pair has "main" and "alt" with real geographic waypoints
# Format: (lat, lon, "zone_name")
ROUTE_WAYPOINTS = {
    # Shanghai ↔ Rotterdam
    ("Shanghai", "Rotterdam"): {
        "main": [(31.2,121.5,"Shanghai"),(6.0,95.0,"Malacca W"),(6.0,78.0,"India S"),(12.8,43.3,"Red Sea S"),(12.5,48.0,"Gulf of Aden"),(30.5,32.5,"Suez"),(36.0,-5.3,"Gibraltar"),(51.9,4.5,"Rotterdam")],
        "alt":  [(31.2,121.5,"Shanghai"),(6.0,95.0,"Malacca W"),(6.0,78.0,"India S"),(-34.5,18.5,"Cape of Good Hope"),(0.0,-5.0,"Atlantic Mid S"),(36.0,-5.3,"Gibraltar"),(51.9,4.5,"Rotterdam")],
    },
    # Shanghai ↔ Houston
    ("Shanghai", "Houston"): {
        "main": [(31.2,121.5,"Shanghai"),(5.0,-150.0,"Pacific S"),(8.9,-79.5,"Panama P"),(9.3,-79.9,"Panama A"),(24.0,-83.0,"Gulf Mexico"),(29.7,-95.3,"Houston")],
        "alt":  [(31.2,121.5,"Shanghai"),(6.0,95.0,"Malacca W"),(6.0,78.0,"India S"),(-34.5,18.5,"Cape of Good Hope"),(40.0,-45.0,"Atlantic Mid"),(24.0,-83.0,"Gulf Mexico"),(29.7,-95.3,"Houston")],
    },
    # Shanghai ↔ Singapore
    ("Shanghai", "Singapore"): {
        "main": [(31.2,121.5,"Shanghai"),(20.0,120.0,"South China Sea"),(14.0,114.0,"SCS Mid"),(1.3,103.8,"Singapore")],
        "alt":  [(31.2,121.5,"Shanghai"),(15.0,115.0,"SCS Alt"),(1.3,103.8,"Singapore")],
    },
    # Shanghai ↔ Los Angeles
    ("Shanghai", "Los Angeles"): {
        "main": [(31.2,121.5,"Shanghai"),(45.0,-160.0,"Pacific N"),(33.7,-118.2,"Los Angeles")],
        "alt":  [(31.2,121.5,"Shanghai"),(5.0,-150.0,"Pacific S"),(33.7,-118.2,"Los Angeles")],
    },
    # Rotterdam ↔ Houston
    ("Rotterdam", "Houston"): {
        "main": [(51.9,4.5,"Rotterdam"),(50.0,-2.0,"English Channel"),(25.0,-79.0,"Florida"),(40.0,-45.0,"Atlantic Mid"),(24.0,-83.0,"Gulf Mexico"),(29.7,-95.3,"Houston")],
        "alt":  [(51.9,4.5,"Rotterdam"),(36.0,-5.3,"Gibraltar"),(15.0,-70.0,"Caribbean"),(21.5,-85.5,"Yucatan"),(29.7,-95.3,"Houston")],
    },
    # Rotterdam ↔ Singapore
    ("Rotterdam", "Singapore"): {
        "main": [(51.9,4.5,"Rotterdam"),(36.0,-5.3,"Gibraltar"),(30.5,32.5,"Suez"),(12.8,43.3,"Red Sea S"),(6.0,78.0,"India S"),(6.0,95.0,"Malacca W"),(1.3,103.8,"Singapore")],
        "alt":  [(51.9,4.5,"Rotterdam"),(0.0,-5.0,"Atlantic Mid S"),(-34.5,18.5,"Cape of Good Hope"),(6.0,78.0,"India S"),(6.0,95.0,"Malacca W"),(1.3,103.8,"Singapore")],
    },
    # Rotterdam ↔ Los Angeles
    ("Rotterdam", "Los Angeles"): {
        "main": [(51.9,4.5,"Rotterdam"),(36.0,-5.3,"Gibraltar"),(40.0,-45.0,"Atlantic Mid"),(8.9,-79.5,"Panama P"),(9.3,-79.9,"Panama A"),(33.7,-118.2,"Los Angeles")],
        "alt":  [(51.9,4.5,"Rotterdam"),(0.0,-30.0,"Atlantic S"),(-55.9,-67.3,"Cape Horn"),(33.7,-118.2,"Los Angeles")],
    },
    # Houston ↔ Singapore
    ("Houston", "Singapore"): {
        "main": [(29.7,-95.3,"Houston"),(9.3,-79.9,"Panama A"),(8.9,-79.5,"Panama P"),(5.0,-150.0,"Pacific S"),(1.3,103.8,"Singapore")],
        "alt":  [(29.7,-95.3,"Houston"),(24.0,-83.0,"Gulf Mexico"),(40.0,-45.0,"Atlantic Mid"),(-34.5,18.5,"Cape of Good Hope"),(6.0,78.0,"India S"),(1.3,103.8,"Singapore")],
    },
    # Houston ↔ Los Angeles
    ("Houston", "Los Angeles"): {
        "main": [(29.7,-95.3,"Houston"),(9.3,-79.9,"Panama A"),(8.9,-79.5,"Panama P"),(33.7,-118.2,"Los Angeles")],
        "alt":  [(29.7,-95.3,"Houston"),(-55.9,-67.3,"Cape Horn"),(33.7,-118.2,"Los Angeles")],
    },
    # Singapore ↔ Los Angeles
    ("Singapore", "Los Angeles"): {
        "main": [(1.3,103.8,"Singapore"),(45.0,-160.0,"Pacific N"),(33.7,-118.2,"Los Angeles")],
        "alt":  [(1.3,103.8,"Singapore"),(5.0,-150.0,"Pacific S"),(33.7,-118.2,"Los Angeles")],
    },
}

def get_waypoints(origin: str, destination: str):
    """Get waypoints for any port pair, trying both directions."""
    key = (origin, destination)
    if key in ROUTE_WAYPOINTS:
        return ROUTE_WAYPOINTS[key]
    # Try reverse
    rev = (destination, origin)
    if rev in ROUTE_WAYPOINTS:
        routes = ROUTE_WAYPOINTS[rev]
        return {
            "main": list(reversed(routes["main"])),
            "alt":  list(reversed(routes["alt"])),
        }
    # Fallback: direct line
    return {
        "main": [(0.0, 0.0, "Waypoint")],
        "alt":  [(0.0, 0.0, "Waypoint")],
    }

# ── WEATHER FETCH ─────────────────────────────────────────────────
async def fetch_weather(lat: float, lon: float):
    """Fetch real wind + wave data from Open-Meteo (free, no API key)."""
    try:
        url = (
            f"https://api.open-meteo.com/v1/forecast"
            f"?latitude={lat}&longitude={lon}"
            f"&hourly=windspeed_10m,wave_height"
            f"&forecast_days=1"
        )
        async with httpx.AsyncClient(timeout=4.0) as client:
            r = await client.get(url)
            data = r.json()
            wind = float(data["hourly"]["windspeed_10m"][0])
            wave_list = data["hourly"].get("wave_height", [None])
            wave = float(wave_list[0]) if wave_list and wave_list[0] is not None else 1.5
            return round(wind, 1), round(wave, 2)
    except Exception as e:
        print(f"⚠️  Weather fetch failed ({lat},{lon}): {e}")
        return 12.0, 1.5

# ── AI ROUTE SCORER ───────────────────────────────────────────────
async def score_route(waypoints: list, speed: float) -> dict:
    """
    Score a route by running each waypoint through the AI engine.
    Returns average risk, max risk, worst waypoint, and weather data.
    """
    scores = []
    worst_score = 0
    worst_zone = "Unknown"
    total_wind = 0
    total_wave = 0

    for wp in waypoints:
        lat, lon = wp[0], wp[1]
        zone_name = wp[2] if len(wp) > 2 else f"({lat:.1f},{lon:.1f})"

        wind, wave = await fetch_weather(lat, lon)
        total_wind += wind
        total_wave += wave

        # Derive course from position (simplified)
        course = (lat + lon) % 360

        try:
            analysis = ai_engine.analyze(
                speed=speed,
                course=course,
                wind_speed=wind,
                wave_height=wave,
                lat=20.0  # mid-route approximation
            )
            wp_risk = float(analysis["risk_score"])
        except Exception:
            wp_risk = 50.0

        # Weather penalty: high wind/wave boosts risk
        weather_penalty = min(20.0, (wind / 5.0) + (wave * 3.0))
        wp_risk = min(100.0, wp_risk + weather_penalty)

        scores.append(wp_risk)
        if wp_risk > worst_score:
            worst_score = wp_risk
            worst_zone = zone_name

    n = max(len(scores), 1)
    return {
        "avg_risk": round(sum(scores) / n, 2),
        "max_risk": round(worst_score, 2),
        "worst_zone": worst_zone,
        "avg_wind": round(total_wind / n, 1),
        "avg_wave": round(total_wave / n, 2),
    }

# ── PYDANTIC MODELS ───────────────────────────────────────────────
class VoyageRequest(BaseModel):
    cargo_value_millions: float
    start_port: str
    end_port: str
    sog: float
    wind_speed: float
    wave_height: float
    distance_to_conflict: float

# ── REST ENDPOINT ─────────────────────────────────────────────────
@app.post("/predict")
async def calculate_risk(voyage: VoyageRequest):
    try:
        analysis = ai_engine.analyze(
            speed=voyage.sog, course=0.0,
            wind_speed=voyage.wind_speed, wave_height=voyage.wave_height, lat=0.0
        )   
        base_premium = voyage.cargo_value_millions * 250
        ai_adjustment = base_premium * (float(analysis["risk_score"]) / 100 * 1.5)
        final_premium = base_premium + ai_adjustment
        if bool(analysis["is_anomaly"]):
            final_premium += 100000
        return {
            "base_premium": round(base_premium, 2),
            "final_premium": round(final_premium, 2),
            "risk_score": round(float(analysis["risk_score"]), 4),
            "flags": {
                "ghost_ship_detected": bool(analysis["is_anomaly"]),
                "high_risk_zone": bool(voyage.distance_to_conflict < 100),
            },
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ── WEBSOCKET ─────────────────────────────────────────────────────
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("🟢 FRONTEND CONNECTED!")

    # Receive initial config from frontend (origin/destination)
    origin = "Shanghai"
    destination = "Rotterdam"
    try:
        init_msg = await asyncio.wait_for(websocket.receive_text(), timeout=3.0)
        cfg = json.loads(init_msg)
        origin = cfg.get("origin", "Shanghai")
        destination = cfg.get("destination", "Rotterdam")
        print(f"📍 Route: {origin} → {destination}")
    except Exception:
        print("📍 No config received, defaulting to Shanghai → Rotterdam")

    routes = get_waypoints(origin, destination)
    speed = 15.0
    course = 120.0
    tick = 0
    route_scores = {"main": {"avg_risk": 50, "max_risk": 50, "worst_zone": "—", "avg_wind": 12, "avg_wave": 1.5},
                    "alt":  {"avg_risk": 30, "max_risk": 30, "worst_zone": "—", "avg_wind": 10, "avg_wave": 1.2}}

    # Score routes immediately on connect
    try:
        print("🧠 Scoring routes with AI...")
        route_scores["main"] = await score_route(routes["main"], speed)
        route_scores["alt"]  = await score_route(routes["alt"],  speed)
        print(f"✅ Main route risk: {route_scores['main']['avg_risk']} | Alt route risk: {route_scores['alt']['avg_risk']}")
    except Exception as e:
        print(f"⚠️  Initial route scoring failed: {e}")

    try:
        while True:
            tick += 1
            speed  = max(0.0, speed  + random.uniform(-1.5, 2.0))
            course = (course + random.uniform(-5.0, 5.0)) % 360

            # Re-score routes every 15 ticks (~30 seconds) with fresh weather
            if tick % 15 == 0:
                try:
                    print("🔄 Re-scoring routes with fresh weather data...")
                    route_scores["main"] = await score_route(routes["main"], speed)
                    route_scores["alt"]  = await score_route(routes["alt"],  speed)
                    print(f"📊 Main: {route_scores['main']['avg_risk']} | Alt: {route_scores['alt']['avg_risk']}")
                except Exception as e:
                    print(f"⚠️  Route rescore failed: {e}")

            # Live ship telemetry
            # Live ship telemetry
            wind = route_scores["main"]["avg_wind"]
            wave = route_scores["main"]["avg_wave"]
            
            try:
                analysis = ai_engine.analyze(
                    speed=speed, course=course,
                    wind_speed=wind, wave_height=wave,
                    lat=20.0
                )
            except Exception as e:
                print(f"⚠️  AI error: {e}")
                analysis = {"risk_score": 99, "is_anomaly": True, "engine_mode": "ERROR"}

            risk = round(float(analysis["risk_score"]), 2)
            is_anomaly = bool(analysis["is_anomaly"])

            # AI decision: recommend alt if main route risk > 60
            main_risk = route_scores["main"]["avg_risk"]
            alt_risk = route_scores["alt"]["avg_risk"]
            reroute = bool(main_risk > 60 or is_anomaly)
            recommended = "alt" if reroute else "main"

            payload = {
                "engine_mode":          str(analysis["engine_mode"]),
                "speed":                round(float(speed), 2),
                "risk_score":           risk,
                "is_anomaly":           is_anomaly,
                "wind_speed":           wind,
                "wave_height":          wave,
                # Route intelligence
                "main_route_risk":      route_scores["main"]["avg_risk"],
                "alt_route_risk":       route_scores["alt"]["avg_risk"],
                "main_worst_zone":      route_scores["main"]["worst_zone"],
                "alt_worst_zone":       route_scores["alt"]["worst_zone"],
                "recommended_route":    recommended,
                "reroute_recommended":  reroute,
                "message": (
                    "⚠️ ANOMALY DETECTED — GHOST VESSEL" if is_anomaly
                    else f"Course {round(course)}° · Wind {wind} kn · Wave {wave}m"
                ),
            }

            print(
                f"📡 Speed:{payload['speed']} Risk:{risk} "
                f"Main:{main_risk} Alt:{alt_risk} → {recommended.upper()}"
            )
            await websocket.send_text(json.dumps(payload))
            await asyncio.sleep(2)

    except WebSocketDisconnect:
        print("🟡 Frontend disconnected.")
    except Exception as e:
        print(f"🔴 WebSocket CRASHED: {repr(e)}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
# generate_data.py
import pandas as pd
import numpy as np
import datetime

def generate_scenario():
    # Scenario: Ship moving from Houston to Miami during a storm
    timestamps = pd.date_range(start="2023-08-28 12:00:00", periods=100, freq="15min")
    
    # Generate Route (Lat/Lon) - Moving East across Gulf
    lats = np.linspace(29.0, 25.0, 100) # Moving South-ish
    lons = np.linspace(-94.0, -80.0, 100) # Moving East
    
    data = []
    
    for i, (ts, lat, lon) in enumerate(zip(timestamps, lats, lons)):
        # DEFAULT VALUES (Normal sailing)
        speed = 12.0
        wave_height = 1.5
        wind_speed = 10.0
        is_ghost = False
        
        # EVENT 1: THE STORM (Steps 30 to 50)
        if 30 <= i <= 50:
            wave_height = np.random.uniform(5.0, 8.0) # High waves
            wind_speed = np.random.uniform(60.0, 90.0) # High wind
            speed = 8.0 # Ship slows down
            
        # EVENT 2: THE GHOST SIGNAL (Steps 70 to 75)
        # We simulate a "gap" by making the data look weird or tagging it
        # In generate_data.py
# ... inside the loop ...

# EVENT: GHOST SHIP (The "Dark Fleet" Anomaly)
# We decide that between row 70 and 75, the ship turns off its transponder (Speed drops to 0 suddenly, or data goes missing)
        if 70 <= i <= 75:
            is_ghost = True  # <--- THIS FLAG IS THE KEY
            speed = 0.0      # Physics: Ship stopped? 
            # Logic: If speed is 0 but it's in the middle of the ocean, that's suspicious.
        else:
            is_ghost = False
            
        data.append({
            "timestamp": ts,
            "mmsi": "123456789",
            "vessel_name": "AEGIS VOYAGER",
            "lat": lat,
            "lon": lon,
            "speed": speed,
            "wave_height": wave_height,
            "wind_speed": wind_speed,
            "is_ghost": is_ghost
        })
        
    df = pd.DataFrame(data)
    df.to_csv("demo_voyage.csv", index=False)
    print("✅ Demo Data Generated: demo_voyage.csv")

if __name__ == "__main__":
    generate_scenario()
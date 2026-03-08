"""
geopolitical.py
Location: /backend/geopolitical.py

Proximity-based conflict risk scoring using live World Monitor events.
No static polygons — scores vessels based on distance to real conflict events.

Scoring logic:
  - ACLED events within radius add risk weighted by fatalities + event type
  - Humanitarian country summary adds baseline risk per country
  - Iran events add sanctions/dark fleet risk if nearby
  - All contributions capped and normalized to 0-100
"""

import math
import time
import asyncio
from typing import Optional
from worldmonitor import wm_client

# ── Config ─────────────────────────────────────────────────────────────────────
PROXIMITY_RADIUS_KM   = 500.0   # consider events within this radius
CACHE_TTL_SECONDS     = 300     # refresh live data every 5 minutes
MAX_GEO_SCORE         = 100.0

# ACLED event type weights — how dangerous each type is for maritime
ACLED_EVENT_WEIGHTS = {
    "Explosions/Remote violence": 25,
    "Violence against civilians":  20,
    "Battles":                     18,
    "Riots":                        8,
    "Protests":                     3,
    "Strategic developments":      10,
}

# Severity thresholds
SEVERITY_THRESHOLDS = {
    "CRITICAL": 70,
    "HIGH":     45,
    "MEDIUM":   20,
}


# ── Haversine distance ─────────────────────────────────────────────────────────
def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (math.sin(d_lat / 2) ** 2
         + math.cos(math.radians(lat1))
         * math.cos(math.radians(lat2))
         * math.sin(d_lon / 2) ** 2)
    return R * 2 * math.asin(math.sqrt(a))


# ── Cache ──────────────────────────────────────────────────────────────────────
class _SnapshotCache:
    def __init__(self):
        self._data:       dict  = {}
        self._fetched_at: float = 0.0
        self._lock = asyncio.Lock()

    async def get(self) -> dict:
        async with self._lock:
            age = time.time() - self._fetched_at
            if age > CACHE_TTL_SECONDS or not self._data:
                print("🌍 Refreshing World Monitor conflict snapshot...")
                try:
                    self._data = await wm_client.fetch_gulf_snapshot()
                    self._fetched_at = time.time()
                    n_acled = len(self._data.get("acled_events", []))
                    n_iran  = len(self._data.get("iran_events",  []))
                    print(f"✅ Snapshot: {n_acled} ACLED events, {n_iran} Iran events")
                except Exception as e:
                    print(f"⚠️  Snapshot refresh failed: {e}")
            return self._data

_cache = _SnapshotCache()


# ── Main Engine ────────────────────────────────────────────────────────────────
class GeopoliticalEngine:

    async def check(self, lat: float, lon: float) -> dict:
        """
        Check vessel position against live conflict data.

        Returns:
          in_conflict_zone    bool
          geopolitical_score  float 0-100
          highest_severity    str | None
          nearby_events       list[dict]   — closest events within radius
          conflict_zones      list[str]    — zone/region names
          geopolitical_flags  list[str]    — CONFLICT, SANCTIONS etc.
          geo_summary         str
        """
        snapshot = await _cache.get()
        if not snapshot:
            return _empty()

        acled_events = snapshot.get("acled_events", [])
        iran_events  = snapshot.get("iran_events",  [])
        humanitarian = snapshot.get("humanitarian", {})

        score         = 0.0
        nearby_events = []
        flags         = set()
        zone_names    = set()

        # ── Score ACLED events ────────────────────────────────────────────────
        for event in acled_events:
            loc = event.get("location")
            if not loc:
                continue
            dist = haversine_km(lat, lon, loc["latitude"], loc["longitude"])
            if dist > PROXIMITY_RADIUS_KM:
                continue

            # Proximity decay: closer = more weight
            proximity_factor = max(0.1, 1.0 - (dist / PROXIMITY_RADIUS_KM) * 0.9)

            event_type     = event.get("eventType", "")
            base_weight    = ACLED_EVENT_WEIGHTS.get(event_type, 5)
            fatalities     = min(event.get("fatalities", 0), 50)
            fatality_bonus = fatalities * 0.3

            contribution = (base_weight + fatality_bonus) * proximity_factor
            score += contribution

            nearby_events.append({
                "type":        event_type,
                "country":     event.get("country", ""),
                "distance_km": round(dist, 1),
                "fatalities":  event.get("fatalities", 0),
                "source":      "ACLED",
            })
            flags.add("CONFLICT")
            zone_names.add(event.get("country", "Unknown"))

        # ── Score Iran events ─────────────────────────────────────────────────
        for event in iran_events:
            e_lat = event.get("latitude")
            e_lon = event.get("longitude")
            if e_lat is None or e_lon is None:
                continue
            dist = haversine_km(lat, lon, e_lat, e_lon)
            if dist > PROXIMITY_RADIUS_KM:
                continue

            proximity_factor = max(0.1, 1.0 - (dist / PROXIMITY_RADIUS_KM) * 0.9)
            sev_weight = {"HIGH": 20, "MEDIUM": 10, "LOW": 5}.get(
                event.get("severity", "LOW").upper(), 5
            )
            score += sev_weight * proximity_factor

            nearby_events.append({
                "type":        event.get("category", "Iran Event"),
                "country":     "Iran",
                "distance_km": round(dist, 1),
                "fatalities":  0,
                "source":      "IRAN_MONITOR",
            })
            flags.add("SANCTIONS")
            zone_names.add("Iran Proximity")

        # ── Humanitarian baseline ─────────────────────────────────────────────
        results = humanitarian.get("results", {})
        for code, summary in results.items():
            total_events = summary.get("conflictEventsTotal", 0)
            fatalities   = summary.get("conflictFatalities",  0)
            if total_events > 50 or fatalities > 10:
                score += min(10.0, total_events / 100 + fatalities / 200)
                flags.add("CONFLICT")

        # ── Normalize ─────────────────────────────────────────────────────────
        score = round(min(MAX_GEO_SCORE, score), 2)

        # ── Severity ──────────────────────────────────────────────────────────
        severity = None
        for label, threshold in SEVERITY_THRESHOLDS.items():
            if score >= threshold:
                severity = label
                break

        in_zone = score >= SEVERITY_THRESHOLDS["MEDIUM"]

        # ── Sort nearby events by distance ────────────────────────────────────
        nearby_events.sort(key=lambda e: e["distance_km"])
        top_events = nearby_events[:5]

        # ── Summary string ────────────────────────────────────────────────────
        if not in_zone:
            summary = "No significant conflict activity detected in proximity."
        elif len(top_events) == 1:
            e = top_events[0]
            summary = f"{e['type']} near {e['country']} ({e['distance_km']}km). Score: {score}/100."
        else:
            summary = (
                f"{len(nearby_events)} conflict events within {PROXIMITY_RADIUS_KM}km. "
                f"Closest: {top_events[0]['type']} near {top_events[0]['country']} "
                f"({top_events[0]['distance_km']}km). Score: {score}/100."
            )

        return {
            "in_conflict_zone":      in_zone,
            "geopolitical_score":    score,
            "highest_severity":      severity,
            "nearby_events":         top_events,
            "conflict_zones":        list(zone_names),
            "geopolitical_flags":    list(flags),
            "geo_summary":           summary,
        }

    async def get_raw_snapshot(self) -> dict:
        """Returns the cached snapshot for the /api/conflict-events endpoint."""
        return await _cache.get()


# ── Helpers ───────────────────────────────────────────────────────────────────
def _empty() -> dict:
    return {
        "in_conflict_zone":      False,
        "geopolitical_score":    0.0,
        "highest_severity":      None,
        "nearby_events":         [],
        "conflict_zones":        [],
        "geopolitical_flags":    [],
        "geo_summary":           "No conflict data available.",
    }


# ── Singleton ─────────────────────────────────────────────────────────────────
geo_engine = GeopoliticalEngine()
"""
worldmonitor.py
Location: /backend/worldmonitor.py

Async client for all 5 World Monitor conflict endpoints.
Base URL is read from WORLDMONITOR_BASE_URL env var.
All methods degrade gracefully — never raise, always return empty on failure.

Endpoints:
  GET  /api/conflict/v1/list-acled-events
  GET  /api/conflict/v1/list-ucdp-events
  GET  /api/conflict/v1/get-humanitarian-summary
  POST /api/conflict/v1/get-humanitarian-summary-batch
  GET  /api/conflict/v1/list-iran-events
"""

import os
import time
import asyncio
import httpx
from typing import Optional

# ── Config ─────────────────────────────────────────────────────────────────────
BASE_URL = os.getenv("WORLDMONITOR_BASE_URL", "https://api.worldmonitor.app").rstrip("/")
TIMEOUT  = 6.0   # seconds per request

# Gulf of Mexico focus countries
GULF_COUNTRIES = ["Mexico", "Cuba", "Venezuela", "Colombia", "Honduras", "Haiti", "Guatemala", "Belize"]

# Unix timestamps: last 90 days rolling window
def _now()   -> int: return int(time.time())
def _ago(days: int) -> int: return _now() - (days * 86400)


# ── Client ─────────────────────────────────────────────────────────────────────
class WorldMonitorClient:

    def __init__(self, base_url: str = BASE_URL):
        self.base_url = base_url

    # ── 1. ACLED Events ───────────────────────────────────────────────────────
    async def list_acled_events(
        self,
        country:   str  = "",
        page_size: int  = 100,
        start:     Optional[int] = None,
        end:       Optional[int] = None,
        cursor:    str  = "",
    ) -> dict:
        """
        Returns battles, explosions, violence against civilians.
        Each event has: id, eventType, country, location{lat,lon},
                        occurredAt, fatalities, actors, source, admin1
        """
        params = {
            "start":     start or _ago(90),
            "end":       end   or _now(),
            "page_size": page_size,
            "cursor":    cursor,
            "country":   country,
        }
        return await self._get("/api/conflict/v1/list-acled-events", params)

    # ── 2. UCDP Events ────────────────────────────────────────────────────────
    async def list_ucdp_events(
        self,
        country:   str = "",
        page_size: int = 100,
        start:     Optional[int] = None,
        end:       Optional[int] = None,
        cursor:    str = "",
    ) -> dict:
        """
        Returns structured political violence with death estimates.
        Each event has: id, dateStart, dateEnd, location{lat,lon},
                        country, sideA, sideB, deathsBest/Low/High, violenceType
        """
        params = {
            "start":     start or _ago(90),
            "end":       end   or _now(),
            "page_size": page_size,
            "cursor":    cursor,
            "country":   country,
        }
        return await self._get("/api/conflict/v1/list-ucdp-events", params)

    # ── 3. Humanitarian Summary (single country) ──────────────────────────────
    async def get_humanitarian_summary(self, country_code: str) -> dict:
        """
        Returns conflict event counts + fatalities for one country.
        Fields: countryCode, countryName, conflictEventsTotal,
                conflictPoliticalViolenceEvents, conflictFatalities,
                conflictDemonstrations, referencePeriod, updatedAt
        """
        return await self._get(
            "/api/conflict/v1/get-humanitarian-summary",
            {"country_code": country_code}
        )

    # ── 4. Humanitarian Summary Batch ─────────────────────────────────────────
    async def get_humanitarian_summary_batch(self, country_codes: list[str]) -> dict:
        """
        Returns humanitarian summaries for multiple countries in one call.
        Response: { results: { "MX": {...}, "VE": {...} }, fetched, requested }
        """
        return await self._post(
            "/api/conflict/v1/get-humanitarian-summary-batch",
            {"country_codes": country_codes}
        )

    # ── 5. Iran Events ────────────────────────────────────────────────────────
    async def list_iran_events(self) -> dict:
        """
        Returns Iran-specific events with severity scores.
        Each event has: id, title, category, sourceUrl,
                        latitude, longitude, locationName, timestamp, severity
        """
        return await self._get("/api/conflict/v1/list-iran-events", {})

    # ── Convenience: fetch all Gulf countries at once ─────────────────────────
    async def fetch_gulf_snapshot(self) -> dict:
        """
        Fetches ACLED events for all Gulf countries + humanitarian batch.
        Returns combined snapshot for geopolitical.py to consume.
        Runs requests concurrently.
        """
        acled_tasks = [
            self.list_acled_events(country=c, page_size=50)
            for c in GULF_COUNTRIES
        ]

        country_codes = ["MX", "CU", "VE", "CO", "HN", "HT", "GT", "BZ"]

        results = await asyncio.gather(
            *acled_tasks,
            self.get_humanitarian_summary_batch(country_codes),
            self.list_iran_events(),
            return_exceptions=True
        )

        # Flatten ACLED events from all countries
        all_acled_events = []
        for i, r in enumerate(results[:len(GULF_COUNTRIES)]):
            if isinstance(r, Exception):
                print(f"⚠️  ACLED fetch failed for {GULF_COUNTRIES[i]}: {r}")
                continue
            events = r.get("events", [])
            all_acled_events.extend(events)

        humanitarian = results[len(GULF_COUNTRIES)]
        iran         = results[len(GULF_COUNTRIES) + 1]

        return {
            "acled_events":    all_acled_events,
            "humanitarian":    humanitarian if not isinstance(humanitarian, Exception) else {},
            "iran_events":     iran.get("events", []) if not isinstance(iran, Exception) else [],
            "fetched_at":      _now(),
        }

    # ── HTTP helpers ──────────────────────────────────────────────────────────
    async def _get(self, path: str, params: dict) -> dict:
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                r = await client.get(f"{self.base_url}{path}", params=params)
                r.raise_for_status()
                return r.json()
        except Exception as e:
            print(f"⚠️  WorldMonitor GET {path} failed: {e}")
            return {}

    async def _post(self, path: str, body: dict) -> dict:
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                r = await client.post(f"{self.base_url}{path}", json=body)
                r.raise_for_status()
                return r.json()
        except Exception as e:
            print(f"⚠️  WorldMonitor POST {path} failed: {e}")
            return {}


# ── Singleton ─────────────────────────────────────────────────────────────────
wm_client = WorldMonitorClient()
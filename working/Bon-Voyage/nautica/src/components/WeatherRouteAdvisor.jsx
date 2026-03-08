import { useState, useEffect, useCallback, useRef } from "react";

const OWM_KEY = "c6a45015c36ef26a7fd88fb157fe4c48";
const OWM_BASE = "https://api.openweathermap.org/data/2.5";

async function fetchWeatherByCity(city) {
  const res = await fetch(`${OWM_BASE}/weather?q=${encodeURIComponent(city)}&appid=${OWM_KEY}&units=metric`);
  if (!res.ok) throw new Error(`Cannot find: ${city}`);
  return res.json();
}
async function fetchForecastByCoords(lat, lon) {
  const res = await fetch(`${OWM_BASE}/forecast?lat=${lat}&lon=${lon}&appid=${OWM_KEY}&units=metric&cnt=40`);
  if (!res.ok) throw new Error("Forecast fetch failed");
  return res.json();
}
async function fetchWeatherByCoords(lat, lon) {
  const res = await fetch(`${OWM_BASE}/weather?lat=${lat}&lon=${lon}&appid=${OWM_KEY}&units=metric`);
  if (!res.ok) throw new Error("Weather fetch failed");
  return res.json();
}

function calcRiskFromSlot(slot) {
  const wind = (slot.wind?.speed || 0) * 3.6;
  const code = slot.weather?.[0]?.id || 800;
  const vis = slot.visibility || 10000;
  let risk = 0;
  if (wind > 60) risk += 40;
  else if (wind > 40) risk += 25;
  else if (wind > 20) risk += 10;
  if (code >= 200 && code < 300) risk += 35;
  else if (code >= 300 && code < 600) risk += 15;
  else if (code >= 700 && code < 800) risk += 20;
  if (vis < 1000) risk += 20;
  else if (vis < 4000) risk += 8;
  const wave = wind * 0.05;
  if (wave > 4) risk += 25;
  else if (wave > 2) risk += 10;
  return Math.min(risk, 100);
}

function calcRisk(weather) {
  if (!weather) return null;
  const wind = (weather.wind?.speed || 0) * 3.6;
  const code = weather.weather?.[0]?.id || 800;
  const vis = weather.visibility || 10000;
  let risk = 0; let factors = [];

  if (wind > 60) { risk += 40; factors.push({ label: "Storm Winds", value: wind.toFixed(0) + " km/h", sev: "critical" }); }
  else if (wind > 40) { risk += 25; factors.push({ label: "High Winds", value: wind.toFixed(0) + " km/h", sev: "high" }); }
  else if (wind > 20) { risk += 10; factors.push({ label: "Moderate Winds", value: wind.toFixed(0) + " km/h", sev: "medium" }); }
  else factors.push({ label: "Calm Winds", value: wind.toFixed(0) + " km/h", sev: "low" });

  if (code >= 200 && code < 300) { risk += 35; factors.push({ label: "Thunderstorm", value: "Active", sev: "critical" }); }
  else if (code >= 300 && code < 600) { risk += 15; factors.push({ label: "Precipitation", value: "Active", sev: "high" }); }
  else if (code >= 700 && code < 800) { risk += 20; factors.push({ label: "Low Visibility", value: weather.weather[0].main, sev: "high" }); }
  else factors.push({ label: "Clear Conditions", value: "Nominal", sev: "low" });

  if (vis < 1000) { risk += 20; factors.push({ label: "Poor Visibility", value: (vis / 1000).toFixed(1) + " km", sev: "critical" }); }
  else if (vis < 4000) { risk += 8; factors.push({ label: "Reduced Visibility", value: (vis / 1000).toFixed(1) + " km", sev: "medium" }); }
  else factors.push({ label: "Good Visibility", value: (vis / 1000).toFixed(0) + " km", sev: "low" });

  const wave = (wind * 0.05).toFixed(1);
  if (wave > 4) { risk += 25; factors.push({ label: "High Swells", value: wave + "m", sev: "critical" }); }
  else if (wave > 2) { risk += 10; factors.push({ label: "Moderate Swells", value: wave + "m", sev: "medium" }); }
  else factors.push({ label: "Calm Seas", value: wave + "m", sev: "low" });

  const score = Math.min(risk, 100);
  const level = score >= 60 ? "CRITICAL" : score >= 35 ? "HIGH" : score >= 15 ? "MODERATE" : "CLEAR";
  return { score, level, factors, wave };
}

// Find the optimal departure window by scanning merged forecast slots (avg of origin+dest risk)
function findOptimalDeparture(originFc, destFc) {
  if (!originFc?.length || !destFc?.length) return null;
  const slots = originFc.map((slot, i) => {
    const dSlot = destFc[i] || destFc[destFc.length - 1];
    const oRisk = calcRiskFromSlot(slot);
    const dRisk = calcRiskFromSlot(dSlot);
    const avg = Math.round((oRisk + dRisk) / 2);
    return { dt: slot.dt, avg, oRisk, dRisk, slot };
  });
  const best = slots.reduce((a, b) => a.avg < b.avg ? a : b);
  return best;
}

// Insurance deduction: sliding scale based on risk score (no cargo value needed)
function calcInsurance(riskScore, departed) {
  if (!departed) return { deductionPct: 0, verdict: "FULLY COVERED", note: "Advisory followed — full coverage applies." };
  const rawPct = Math.min(riskScore * 0.85, 85);
  const pct = riskScore >= 60 ? Math.max(rawPct, 70)
    : riskScore >= 35 ? Math.max(rawPct, 35)
    : riskScore >= 15 ? Math.max(rawPct, 10)
    : 0;
  const verdict = pct >= 70 ? "CLAIM LARGELY VOID" : pct >= 35 ? "PARTIAL COVERAGE" : pct >= 10 ? "MINOR DEDUCTION" : "FULLY COVERED";
  const note = riskScore >= 60
    ? "Departure during CRITICAL conditions. Insurer likely to void majority of claim under reckless navigation clause."
    : riskScore >= 35
    ? "Departure during HIGH risk conditions against advisory. Significant deduction applied under negligence clause."
    : riskScore >= 15
    ? "Moderate risk conditions at departure. Minor deduction applied for caution non-compliance."
    : "Conditions were within safe range. Full coverage applies.";
  return { deductionPct: pct.toFixed(1), verdict, note };
}

function weatherLabel(id) {
  if (!id) return "CLEAR";
  if (id >= 200 && id < 300) return "STORM";
  if (id >= 300 && id < 400) return "DRIZZLE";
  if (id >= 500 && id < 600) return "RAIN";
  if (id >= 600 && id < 700) return "SNOW";
  if (id >= 700 && id < 800) return "FOG";
  if (id === 800) return "CLEAR";
  return "CLOUDY";
}

const RC = (l) => l === "CRITICAL" ? "#f03050" : l === "HIGH" ? "#f07020" : l === "MODERATE" ? "#e8c030" : "#20d47a";
const SC = (s) => s === "critical" ? "#f03050" : s === "high" ? "#f07020" : s === "medium" ? "#e8c030" : "#20d47a";

const PRESETS = [
  // Cargo — world's busiest container corridor
  { type: "CARGO", name: "Shanghai → Rotterdam", from: { name: "Shanghai", lat: 31.23, lon: 121.47 }, to: { name: "Rotterdam", lat: 51.92, lon: 4.47 } },
  // Oil Tanker — Persian Gulf to Europe via Suez
  { type: "OIL TANKER", name: "Ras Tanura → Rotterdam", from: { name: "Dammam", lat: 26.43, lon: 50.10 }, to: { name: "Rotterdam", lat: 51.92, lon: 4.47 } },
  // Cargo — Trans-Pacific trade lane
  { type: "CARGO", name: "Los Angeles → Busan", from: { name: "Los Angeles", lat: 33.73, lon: -118.26 }, to: { name: "Busan", lat: 35.10, lon: 129.04 } },
  // Cruise — Mediterranean classic
  { type: "CRUISE", name: "Barcelona → Piraeus", from: { name: "Barcelona", lat: 41.38, lon: 2.18 }, to: { name: "Athens", lat: 37.94, lon: 23.64 } },
  // Oil Tanker — Gulf of Guinea to US Gulf Coast
  { type: "OIL TANKER", name: "Lagos → Houston", from: { name: "Lagos", lat: 6.45, lon: 3.39 }, to: { name: "Houston", lat: 29.75, lon: -95.37 } },
  // Cruise — Caribbean loop hub
  { type: "CRUISE", name: "Miami → Nassau", from: { name: "Miami", lat: 25.77, lon: -80.19 }, to: { name: "Nassau", lat: 25.04, lon: -77.35 } },
];

export default function WeatherRouteAdvisor() {
  const [origin, setOrigin] = useState("");
  const [dest, setDest] = useState("");
  const [departedAnyway, setDepartedAnyway] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [recent, setRecent] = useState([]);
  const [scanLine, setScanLine] = useState(0);
  const reportRef = useRef(null);

  useEffect(() => {
    const s = setInterval(() => setScanLine(p => (p + 1) % 100), 28);
    return () => clearInterval(s);
  }, []);

  const analyze = useCallback(async (fromName, toName, fromCoords, toCoords) => {
    setLoading(true); setError(null); setResult(null); setDepartedAnyway(false);
    try {
      const [origW, destW] = await Promise.all([
        fromCoords ? fetchWeatherByCoords(fromCoords.lat, fromCoords.lon) : fetchWeatherByCity(fromName),
        toCoords ? fetchWeatherByCoords(toCoords.lat, toCoords.lon) : fetchWeatherByCity(toName),
      ]);
      const [origF, destF] = await Promise.all([
        fetchForecastByCoords(origW.coord.lat, origW.coord.lon),
        fetchForecastByCoords(destW.coord.lat, destW.coord.lon),
      ]);
      const optimal = findOptimalDeparture(origF.list, destF.list);
      const r = {
        routeName: `${origW.name} → ${destW.name}`,
        origin: origW, dest: destW,
        originForecast: origF.list,
        destForecast: destF.list,
        originRisk: calcRisk(origW),
        destRisk: calcRisk(destW),
        optimal,
        timestamp: new Date(),
      };
      setResult(r);
      setRecent(prev => [
        { name: r.routeName, fromName, toName, fromCoords: origW.coord, toCoords: destW.coord },
        ...prev.filter(x => x.name !== r.routeName)
      ].slice(0, 5));
      setTimeout(() => reportRef.current?.scrollIntoView({ behavior: "smooth" }), 120);
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, []);

  const handleSearch = () => {
    if (!origin.trim() || !dest.trim()) return;
    analyze(origin.trim(), dest.trim());
  };

  const overall = result ? Math.round((result.originRisk.score + result.destRisk.score) / 2) : 0;
  const overallLevel = overall >= 60 ? "CRITICAL" : overall >= 35 ? "HIGH" : overall >= 15 ? "MODERATE" : "CLEAR";
  const insurance = result ? calcInsurance(overall, departedAnyway) : null;

  const optimalDate = result?.optimal ? new Date(result.optimal.dt * 1000) : null;
  const optimalLevel = result?.optimal
    ? (result.optimal.avg >= 60 ? "CRITICAL" : result.optimal.avg >= 35 ? "HIGH" : result.optimal.avg >= 15 ? "MODERATE" : "CLEAR")
    : "CLEAR";

  return (
    <div style={{ fontFamily: "'Courier New', Courier, monospace", background: "#04080f", minHeight: "100vh", color: "#8ecfdf", position: "relative", overflowX: "hidden" }}>

      {/* BG effects */}
      <div style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none", background: "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(0,60,120,0.25) 0%, transparent 70%), radial-gradient(ellipse 60% 40% at 80% 80%, rgba(0,30,80,0.2) 0%, transparent 60%)" }} />
      <div style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none", backgroundImage: "linear-gradient(rgba(0,140,220,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,140,220,0.03) 1px, transparent 1px)", backgroundSize: "48px 48px" }} />
      <div style={{ position: "fixed", left: 0, right: 0, zIndex: 1, top: `${scanLine}%`, height: "1px", background: "linear-gradient(90deg, transparent, rgba(0,180,255,0.18) 40%, rgba(0,220,255,0.28) 50%, rgba(0,180,255,0.18) 60%, transparent)", pointerEvents: "none", transition: "top 0.028s linear" }} />

      <div style={{ position: "relative", zIndex: 2, maxWidth: 1040, margin: "0 auto", padding: "40px 24px 70px" }}>

        {/* HEADER */}
        <div style={{ marginBottom: 44 }}>
          <div style={{ fontSize: 10, letterSpacing: 7, color: "#1a6080", marginBottom: 10 }}>NAUTICA SYSTEMS · MARITIME INTELLIGENCE · v2.4</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 16, flexWrap: "wrap" }}>
            <h1 style={{ fontSize: 32, fontWeight: 900, letterSpacing: 3, color: "#ffffff", textShadow: "0 0 40px rgba(0,160,240,0.5)", margin: 0 }}>Route Weather Advisor</h1>
            <div style={{ fontSize: 10, letterSpacing: 4, color: "#1a6080", paddingBottom: 4 }}>LIVE · OPENWEATHERMAP</div>
          </div>
          <div style={{ marginTop: 10, height: 1, background: "linear-gradient(90deg, rgba(0,140,220,0.4), transparent)" }} />
        </div>

        {/* SEARCH + CARGO INPUT */}
        <div style={{ background: "rgba(0,20,44,0.8)", border: "1px solid rgba(0,120,200,0.2)", borderRadius: 8, padding: "28px 28px 24px", marginBottom: 28, backdropFilter: "blur(8px)" }}>
          <div style={{ fontSize: 9, letterSpacing: 5, color: "#1a6080", marginBottom: 18 }}>◈ VOYAGE DETAILS</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto", gap: 12, alignItems: "end" }}>
            <div>
              <div style={{ fontSize: 9, letterSpacing: 3, color: "#2a7090", marginBottom: 7 }}>ORIGIN PORT / CITY</div>
              <input value={origin} onChange={e => setOrigin(e.target.value)} onKeyDown={e => e.key === "Enter" && handleSearch()} placeholder="e.g. Kochi, Mumbai, Singapore"
                style={{ width: "100%", background: "rgba(0,30,60,0.7)", border: "1px solid rgba(0,100,180,0.25)", borderRadius: 5, color: "#8ecfdf", padding: "11px 14px", fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }} />
            </div>
            <div style={{ color: "#1a5070", fontSize: 20, paddingBottom: 11, textAlign: "center" }}>→</div>
            <div>
              <div style={{ fontSize: 9, letterSpacing: 3, color: "#2a7090", marginBottom: 7 }}>DESTINATION PORT / CITY</div>
              <input value={dest} onChange={e => setDest(e.target.value)} onKeyDown={e => e.key === "Enter" && handleSearch()} placeholder="e.g. Colombo, Dubai, Tokyo"
                style={{ width: "100%", background: "rgba(0,30,60,0.7)", border: "1px solid rgba(0,100,180,0.25)", borderRadius: 5, color: "#8ecfdf", padding: "11px 14px", fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }} />
            </div>
            <button onClick={handleSearch} disabled={loading} style={{ background: "rgba(0,100,200,0.25)", border: "1px solid rgba(0,140,255,0.4)", borderRadius: 5, color: "#7ecfff", padding: "11px 28px", fontSize: 11, letterSpacing: 3, cursor: loading ? "not-allowed" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
              {loading ? "···" : "▶ ANALYSE"}
            </button>
          </div>
        </div>

        {/* PRESET + RECENT */}
        <div style={{ marginBottom: 40 }}>
          <div style={{ fontSize: 9, letterSpacing: 5, color: "#1a5070", marginBottom: 12 }}>COMMON ROUTES</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 10 }}>
          {PRESETS.map(r => {
              const typeColor = r.type === "CRUISE" ? "#5aabcf" : r.type === "OIL TANKER" ? "#c8802a" : "#4a9a6a";
              const typeBg = r.type === "CRUISE" ? "rgba(0,80,140,0.3)" : r.type === "OIL TANKER" ? "rgba(100,50,0,0.3)" : "rgba(0,60,40,0.3)";
              return (
                <button key={r.name} onClick={() => { setOrigin(r.from.name); setDest(r.to.name); analyze(r.from.name, r.to.name, r.from, r.to); }}
                  style={{ background: "rgba(0,18,40,0.8)", border: "1px solid rgba(0,80,140,0.25)", borderRadius: 8, color: "#7ab0c0", padding: "10px 14px", fontSize: 11, cursor: "pointer", fontFamily: "inherit", textAlign: "left", transition: "all 0.2s", minWidth: 180 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 5 }}>
                    <span style={{ background: typeBg, color: typeColor, fontSize: 8, letterSpacing: 2, padding: "2px 8px", borderRadius: 10, fontWeight: 700 }}>{r.type}</span>
                  </div>
                  <div style={{ fontWeight: 700, letterSpacing: 0.5 }}>{r.name}</div>
                </button>
              );
            })}
          </div>
          {recent.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 9, letterSpacing: 5, color: "#1a5070", marginBottom: 10 }}>RECENTLY ANALYSED</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 9 }}>
                {recent.map(r => (
                  <button key={r.name} onClick={() => { setOrigin(r.fromName); setDest(r.toName); analyze(r.fromName, r.toName, r.fromCoords, r.toCoords); }}
                    style={{ background: "rgba(0,40,30,0.5)", border: "1px solid rgba(0,140,80,0.25)", borderRadius: 20, color: "#3aaa70", padding: "8px 18px", fontSize: 11, letterSpacing: 1, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
                    {r.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ERROR */}
        {error && <div style={{ background: "rgba(200,20,40,0.08)", border: "1px solid rgba(200,30,50,0.3)", borderRadius: 6, padding: "14px 20px", color: "#f05060", fontSize: 11, letterSpacing: 2, marginBottom: 28 }}>⚠ {error.toUpperCase()}</div>}

        {/* LOADING */}
        {loading && (
          <div style={{ textAlign: "center", padding: "60px 0" }}>
            <div style={{ fontSize: 36, marginBottom: 18 }}>🌐</div>
            <div style={{ fontSize: 11, letterSpacing: 5, color: "#2a8090" }}>ACQUIRING LIVE ATMOSPHERIC DATA</div>
            <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 14 }}>
              {[0,1,2,3,4,5].map(i => <div key={i} style={{ width: 5, height: 5, borderRadius: "50%", background: "#0088bb", animation: `wdot 1.2s ${i * 0.15}s infinite` }} />)}
            </div>
          </div>
        )}

        {/* REPORT */}
        {!loading && result && (
          <div ref={reportRef}>

            {/* Route title */}
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 9, letterSpacing: 5, color: "#1a5070", marginBottom: 8 }}>VOYAGE WEATHER REPORT</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: "#fff", letterSpacing: 2, marginBottom: 4 }}>{result.routeName}</div>
              <div style={{ fontSize: 10, color: "#1a6070", letterSpacing: 2 }}>Analysed {result.timestamp.toLocaleString()} · OpenWeatherMap Live</div>
              <div style={{ marginTop: 10, height: 1, background: "linear-gradient(90deg, rgba(0,140,220,0.3), transparent)" }} />
            </div>

            {/* Overall Risk Banner */}
            <div style={{ background: `linear-gradient(135deg, rgba(0,18,38,0.97) 0%, ${RC(overallLevel)}0d 100%)`, border: `1px solid ${RC(overallLevel)}33`, borderLeft: `4px solid ${RC(overallLevel)}`, borderRadius: 8, padding: "24px 28px", marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 20 }}>
              <div>
                <div style={{ fontSize: 9, letterSpacing: 4, color: "#1a5070", marginBottom: 8 }}>OVERALL ROUTE RISK</div>
                <div style={{ fontSize: 30, fontWeight: 900, letterSpacing: 5, color: RC(overallLevel), textShadow: `0 0 20px ${RC(overallLevel)}66` }}>{overallLevel}</div>
                <div style={{ fontSize: 13, color: "#7ab0c0", marginTop: 8 }}>
                  {overall >= 60 ? "Hold at Port — Do Not Depart"
                    : overall >= 35 ? "Proceed with Extreme Caution"
                    : overall >= 15 ? "Caution Advised — Monitor Conditions"
                    : "Route Clear — Optimal Sailing Conditions"}
                </div>
              </div>
              <div style={{ textAlign: "center" }}>
                <svg width="100" height="100" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(0,60,100,0.5)" strokeWidth="8" />
                  <circle cx="50" cy="50" r="40" fill="none" stroke={RC(overallLevel)} strokeWidth="8"
                    strokeDasharray={`${overall * 2.51} 251`} strokeDashoffset="62.75" strokeLinecap="round"
                    style={{ filter: `drop-shadow(0 0 8px ${RC(overallLevel)})` }} />
                  <text x="50" y="56" textAnchor="middle" fill={RC(overallLevel)} fontSize="22" fontWeight="900" fontFamily="'Courier New'">{overall}</text>
                </svg>
                <div style={{ fontSize: 9, color: "#1a5070", letterSpacing: 2, marginTop: -2 }}>RISK INDEX</div>
              </div>
            </div>

            {/* Port Cards */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 20 }}>
              {[
                { label: "ORIGIN", w: result.origin, risk: result.originRisk, fc: result.originForecast },
                { label: "DESTINATION", w: result.dest, risk: result.destRisk, fc: result.destForecast },
              ].map(({ label, w, risk, fc }) => (
                <div key={label} style={{ background: "rgba(0,14,32,0.88)", border: `1px solid ${RC(risk.level)}1a`, borderTop: `3px solid ${RC(risk.level)}`, borderRadius: 8, padding: 22 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
                    <div>
                      <div style={{ fontSize: 9, letterSpacing: 4, color: "#1a5070", marginBottom: 6 }}>◈ {label}</div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: "#fff", letterSpacing: 2 }}>{w.name?.toUpperCase()}</div>
                      <div style={{ fontSize: 11, color: "#3a8090", marginTop: 4 }}>{w.weather?.[0]?.description?.replace(/\b\w/g, c => c.toUpperCase())}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 34, fontWeight: 900, color: "#8ecfdf", lineHeight: 1 }}>{Math.round(w.main?.temp)}°<span style={{ fontSize: 16 }}>C</span></div>
                      <div style={{ fontSize: 10, letterSpacing: 2, color: RC(risk.level), marginTop: 4 }}>{risk.level}</div>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 7, marginBottom: 16 }}>
                    {[
                      { label: "Wind", value: ((w.wind?.speed||0)*3.6).toFixed(0)+" km/h" },
                      { label: "Humidity", value: w.main?.humidity+"%" },
                      { label: "Visibility", value: ((w.visibility||0)/1000).toFixed(1)+" km" },
                      { label: "Feels Like", value: Math.round(w.main?.feels_like)+"°C" },
                      { label: "Pressure", value: w.main?.pressure+" hPa" },
                      { label: "Est. Swell", value: risk.wave+"m" },
                    ].map(s => (
                      <div key={s.label} style={{ background: "rgba(0,30,55,0.6)", borderRadius: 5, padding: "9px 10px" }}>
                        <div style={{ fontSize: 8, letterSpacing: 2, color: "#1a5060", marginBottom: 3 }}>{s.label.toUpperCase()}</div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: "#8ecfdf" }}>{s.value}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 9, letterSpacing: 3, color: "#1a5070", marginBottom: 8 }}>RISK BREAKDOWN</div>
                    {risk.factors.map((f, i) => (
                      <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid rgba(0,60,90,0.4)", fontSize: 10 }}>
                        <span style={{ color: "#4a8090" }}>{f.label}</span>
                        <span style={{ color: SC(f.sev), fontWeight: 700 }}>{f.value}</span>
                      </div>
                    ))}
                  </div>
                  {/* 24h forecast strip */}
                  <div>
                    <div style={{ fontSize: 9, letterSpacing: 3, color: "#1a5070", marginBottom: 8 }}>24-HOUR FORECAST</div>
                    <div style={{ display: "flex", gap: 5, overflowX: "auto", paddingBottom: 4 }}>
                      {fc?.slice(0, 8).map((f, i) => {
                        const hr = new Date(f.dt * 1000).getHours().toString().padStart(2,"0") + ":00";
                        const slotRisk = calcRiskFromSlot(f);
                        const slotLv = slotRisk >= 60 ? "CRITICAL" : slotRisk >= 35 ? "HIGH" : slotRisk >= 15 ? "MODERATE" : "CLEAR";
                        return (
                          <div key={i} style={{ minWidth: 52, background: "rgba(0,25,50,0.7)", borderRadius: 5, padding: "7px 5px", textAlign: "center", flexShrink: 0, borderTop: `2px solid ${RC(slotLv)}` }}>
                            <div style={{ fontSize: 9, color: "#1a5070", marginBottom: 3 }}>{hr}</div>
                            <div style={{ fontSize: 9, color: RC(slotLv), letterSpacing: 1, marginBottom: 3 }}>{weatherLabel(f.weather?.[0]?.id)}</div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: "#8ecfdf" }}>{Math.round(f.main?.temp)}°</div>
                            <div style={{ fontSize: 9, color: "#1a6070", marginTop: 2 }}>{((f.wind?.speed||0)*3.6).toFixed(0)} kph</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* ── OPTIMAL DEPARTURE ── */}
            <div style={{ background: "rgba(0,14,32,0.9)", border: `1px solid ${RC(optimalLevel)}33`, borderLeft: `4px solid ${RC(optimalLevel)}`, borderRadius: 8, padding: 24, marginBottom: 20 }}>
              <div style={{ fontSize: 9, letterSpacing: 5, color: "#1a5070", marginBottom: 16 }}>OPTIMAL DEPARTURE WINDOW</div>
              {optimalDate && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 22, fontWeight: 900, color: "#fff", letterSpacing: 1, marginBottom: 6 }}>
                      {optimalDate.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                    </div>
                    <div style={{ fontSize: 16, color: "#8ecfdf", marginBottom: 10 }}>
                      Depart at <strong style={{ color: "#fff" }}>{optimalDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</strong> local time
                    </div>
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                      <div style={{ background: "rgba(0,30,55,0.7)", borderRadius: 5, padding: "8px 14px" }}>
                        <div style={{ fontSize: 8, letterSpacing: 3, color: "#1a5060", marginBottom: 3 }}>FORECAST RISK</div>
                        <div style={{ fontSize: 14, fontWeight: 900, color: RC(optimalLevel) }}>{result.optimal.avg} / 100</div>
                      </div>
                      <div style={{ background: "rgba(0,30,55,0.7)", borderRadius: 5, padding: "8px 14px" }}>
                        <div style={{ fontSize: 8, letterSpacing: 3, color: "#1a5060", marginBottom: 3 }}>RISK LEVEL</div>
                        <div style={{ fontSize: 14, fontWeight: 900, color: RC(optimalLevel) }}>{optimalLevel}</div>
                      </div>
                      <div style={{ background: "rgba(0,30,55,0.7)", borderRadius: 5, padding: "8px 14px" }}>
                        <div style={{ fontSize: 8, letterSpacing: 3, color: "#1a5060", marginBottom: 3 }}>ORIGIN RISK AT WINDOW</div>
                        <div style={{ fontSize: 14, fontWeight: 900, color: "#8ecfdf" }}>{result.optimal.oRisk}</div>
                      </div>
                      <div style={{ background: "rgba(0,30,55,0.7)", borderRadius: 5, padding: "8px 14px" }}>
                        <div style={{ fontSize: 8, letterSpacing: 3, color: "#1a5060", marginBottom: 3 }}>DEST RISK AT WINDOW</div>
                        <div style={{ fontSize: 14, fontWeight: 900, color: "#8ecfdf" }}>{result.optimal.dRisk}</div>
                      </div>
                    </div>
                    <div style={{ marginTop: 12, fontSize: 12, color: "#5a9aaa", lineHeight: 1.6 }}>
                      {result.optimal.avg === 0
                        ? "Perfect conditions forecasted. This is the ideal departure slot within the next 5 days."
                        : result.optimal.avg < 15
                        ? "Near-optimal conditions. Minimal atmospheric hazards expected at this window."
                        : result.optimal.avg < 35
                        ? "This is the best available window, though moderate conditions persist. Departure is viable."
                        : "Even the best forecasted window carries elevated risk. Consider delaying beyond this 5-day window."}
                    </div>
                  </div>
                </div>
              )}
              {/* 5-day forecast mini timeline */}
              <div style={{ marginTop: 20 }}>
                <div style={{ fontSize: 9, letterSpacing: 3, color: "#1a5070", marginBottom: 10 }}>5-DAY RISK TIMELINE (3-HR SLOTS)</div>
                <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                  {result.originForecast?.slice(0, 40).map((slot, i) => {
                    const dSlot = result.destForecast?.[i] || result.destForecast?.[result.destForecast.length - 1];
                    const avgR = Math.round((calcRiskFromSlot(slot) + calcRiskFromSlot(dSlot)) / 2);
                    const lv = avgR >= 60 ? "CRITICAL" : avgR >= 35 ? "HIGH" : avgR >= 15 ? "MODERATE" : "CLEAR";
                    const isOptimal = slot.dt === result.optimal?.dt;
                    const d = new Date(slot.dt * 1000);
                    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + " " + d.getHours().toString().padStart(2,"0") + ":00";
                    return (
                      <div key={i} title={`${label} · Risk: ${avgR}`} style={{
                        width: 16, height: 32, borderRadius: 3,
                        background: RC(lv),
                        opacity: isOptimal ? 1 : 0.45,
                        border: isOptimal ? `2px solid #fff` : "2px solid transparent",
                        cursor: "default",
                        flexShrink: 0,
                        boxShadow: isOptimal ? `0 0 10px ${RC(lv)}` : "none",
                        transition: "opacity 0.2s",
                      }} />
                    );
                  })}
                </div>
                <div style={{ display: "flex", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
                  {[["CLEAR","#20d47a"],["MODERATE","#e8c030"],["HIGH","#f07020"],["CRITICAL","#f03050"]].map(([l, c]) => (
                    <div key={l} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 9, color: "#3a6070" }}>
                      <div style={{ width: 12, height: 12, borderRadius: 2, background: c, opacity: 0.7 }} /> {l}
                    </div>
                  ))}
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 9, color: "#3a6070" }}>
                    <div style={{ width: 12, height: 12, borderRadius: 2, background: "#fff", opacity: 0.9 }} /> OPTIMAL WINDOW
                  </div>
                </div>
              </div>
            </div>

            {/* ── INSURANCE CALCULATOR ── */}
            <div style={{ background: "rgba(0,14,32,0.9)", border: "1px solid rgba(0,100,160,0.2)", borderRadius: 8, padding: 24, marginBottom: 20 }}>
              <div style={{ fontSize: 9, letterSpacing: 5, color: "#1a5070", marginBottom: 18 }}>INSURANCE CLAIM IMPACT</div>

              {/* Toggle */}
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 22, padding: "14px 18px", background: "rgba(0,22,48,0.8)", borderRadius: 6, border: "1px solid rgba(0,80,140,0.2)" }}>
                <div style={{ fontSize: 13, color: "#7ab0c0", flex: 1 }}>
                  Did the vessel depart despite the weather advisory?
                </div>
                <button onClick={() => setDepartedAnyway(p => !p)} style={{
                  background: departedAnyway ? "rgba(200,30,50,0.2)" : "rgba(0,160,80,0.15)",
                  border: `1px solid ${departedAnyway ? "rgba(200,30,50,0.5)" : "rgba(0,160,80,0.4)"}`,
                  borderRadius: 20, color: departedAnyway ? "#f05060" : "#30d470",
                  padding: "8px 22px", fontSize: 11, letterSpacing: 2, cursor: "pointer", fontFamily: "inherit", minWidth: 100, transition: "all 0.3s",
                }}>
                  {departedAnyway ? "YES — DEPARTED" : "NO — HELD"}
                </button>
              </div>

              {insurance && (
                <div>
                  {/* Deduction cards */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 20 }}>
                    {[
                      { label: "DEDUCTION RATE", value: departedAnyway ? insurance.deductionPct + "%" : "0%", color: departedAnyway ? RC(overallLevel) : "#20d47a" },
                      { label: "COVERAGE RETAINED", value: departedAnyway ? (100 - parseFloat(insurance.deductionPct)).toFixed(1) + "%" : "100%", color: "#20d47a" },
                      { label: "CLAIM STATUS", value: insurance.verdict, color: departedAnyway ? RC(overallLevel) : "#20d47a" },
                    ].map(({ label, value, color }) => (
                      <div key={label} style={{ background: "rgba(0,22,48,0.8)", borderRadius: 6, padding: "14px 16px" }}>
                        <div style={{ fontSize: 8, letterSpacing: 3, color: "#1a5070", marginBottom: 5 }}>{label}</div>
                        <div style={{ fontSize: 16, fontWeight: 900, color, letterSpacing: 1 }}>{value}</div>
                      </div>
                    ))}
                  </div>

                  {/* Coverage bar */}
                  {departedAnyway && (
                    <div style={{ marginBottom: 18 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: "#1a5070", letterSpacing: 2, marginBottom: 8 }}>
                        <span>COVERAGE REMAINING</span>
                        <span>{(100 - parseFloat(insurance.deductionPct)).toFixed(1)}%</span>
                      </div>
                      <div style={{ background: "rgba(0,30,55,0.8)", borderRadius: 4, height: 12, overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${100 - parseFloat(insurance.deductionPct)}%`, background: "linear-gradient(90deg, #20d47a, #20b47a)", borderRadius: 4, transition: "width 1s ease" }} />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: "#1a4050", marginTop: 5 }}>
                        <span>DEDUCTED: {insurance.deductionPct}%</span>
                        <span>RETAINED: {(100 - parseFloat(insurance.deductionPct)).toFixed(1)}%</span>
                      </div>
                    </div>
                  )}

                  {/* Verdict */}
                  <div style={{ background: departedAnyway ? `${RC(overallLevel)}0c` : "rgba(0,160,80,0.07)", border: `1px solid ${departedAnyway ? RC(overallLevel) + "30" : "rgba(0,160,80,0.25)"}`, borderRadius: 6, padding: "14px 18px" }}>
                    <div style={{ fontSize: 12, fontWeight: 900, color: departedAnyway ? RC(overallLevel) : "#20d47a", letterSpacing: 2, marginBottom: 8 }}>
                      {insurance.verdict}
                    </div>
                    <div style={{ fontSize: 12, color: "#7ab0c0", lineHeight: 1.6 }}>{insurance.note}</div>
                    {departedAnyway && overall >= 35 && (
                      <div style={{ marginTop: 10, fontSize: 11, color: "#5a8090", lineHeight: 1.6 }}>
                        Under maritime law (ISM Code & SOLAS), departing against a documented weather advisory may constitute <em>reckless navigation</em>, which can void coverage under most P&I Club and H&M insurance policies.
                      </div>
                    )}
                  </div>

                  {/* Deduction breakdown by level */}
                  {departedAnyway && (
                    <div style={{ marginTop: 16 }}>
                      <div style={{ fontSize: 9, letterSpacing: 3, color: "#1a5070", marginBottom: 10 }}>DEDUCTION SCALE REFERENCE</div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
                        {[
                          { level: "CLEAR", range: "0–14", pct: "0%", color: "#20d47a" },
                          { level: "MODERATE", range: "15–34", pct: "~10–28%", color: "#e8c030" },
                          { level: "HIGH", range: "35–59", pct: "~29–50%", color: "#f07020" },
                          { level: "CRITICAL", range: "60–100", pct: "~51–85%", color: "#f03050" },
                        ].map(({ level, range, pct, color }) => (
                          <div key={level} style={{ background: `${color}0d`, border: `1px solid ${color}22`, borderRadius: 5, padding: "10px 12px", textAlign: "center" }}>
                            <div style={{ fontSize: 10, fontWeight: 900, color, marginBottom: 4 }}>{level}</div>
                            <div style={{ fontSize: 9, color: "#3a6070", marginBottom: 3 }}>Risk {range}</div>
                            <div style={{ fontSize: 12, fontWeight: 700, color }}>{pct}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Navigator Advisory */}
            <div style={{ background: `${RC(overallLevel)}09`, border: `1px solid ${RC(overallLevel)}28`, borderRadius: 8, padding: "18px 22px" }}>
              <div style={{ fontSize: 9, letterSpacing: 4, color: RC(overallLevel), marginBottom: 10, opacity: 0.8 }}>NAVIGATOR ADVISORY</div>
              <div style={{ fontSize: 13, color: "#8ecfdf", lineHeight: 1.8 }}>
                {overall >= 60
                  ? `Critical conditions detected on the ${result.routeName} route. Departure is inadvisable. Hold vessel at port, monitor the 5-day risk timeline above, and plan departure around the highlighted optimal window.`
                  : overall >= 35
                  ? `Elevated risk on the ${result.routeName} corridor. If departure cannot be delayed, ensure full safety protocols, maintain constant weather watch, and identify contingency anchorages en route.`
                  : overall >= 15
                  ? `Moderate conditions on the ${result.routeName} route. Departure is viable. Regular weather watch intervals are advised and course adjustment may be needed as conditions evolve.`
                  : `Favourable conditions across the ${result.routeName} route. Proceed as planned. Standard monitoring protocols apply.`}
              </div>
            </div>

          </div>
        )}

        {/* Empty state */}
        {!loading && !result && !error && (
          <div style={{ textAlign: "center", padding: "50px 0", color: "#0e3a50" }}>
            <div style={{ fontSize: 11, letterSpacing: 5 }}>ENTER A ROUTE ABOVE TO BEGIN ANALYSIS</div>
            <div style={{ fontSize: 9, letterSpacing: 2, marginTop: 8, color: "#0a2a38" }}>OR SELECT A COMMON ROUTE FROM THE QUICK-ACCESS CARDS BELOW</div>
          </div>
        )}

        <div style={{ marginTop: 50, paddingTop: 14, borderTop: "1px solid rgba(0,60,100,0.2)", display: "flex", justifyContent: "space-between", fontSize: 9, letterSpacing: 2, color: "#0e3a50", flexWrap: "wrap", gap: 8 }}>
          <span>NAUTICA · WEATHER ROUTE ADVISOR</span>
          <span>DATA: OPENWEATHERMAP API · LIVE</span>
          <span>⬡ SYSTEM NOMINAL</span>
        </div>
      </div>

      <style>{`
        @keyframes wdot { 0%,100%{opacity:.15;transform:scale(.7)} 50%{opacity:1;transform:scale(1.3)} }
        input:focus { border-color: rgba(0,140,220,0.5) !important; }
        input::placeholder { color: #1a4a60; }
        button:hover { opacity: 0.82; }
        ::-webkit-scrollbar { height: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(0,100,160,0.3); border-radius: 2px; }
      `}</style>
    </div>
  );
}

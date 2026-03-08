/**
 * HolographicWorld.jsx
 * Location: /nautica/src/components/HolographicWorld.jsx
 *
 * Changes from original:
 *  1. Fetches conflict zones from GET /api/conflict-zones on mount
 *  2. Renders each zone as a glowing pulsing mesh overlay on the globe
 *  3. Connects to WebSocket and shows live geopolitical zone alerts
 *  4. New GeoPanel HUD shows active conflict zones the vessel is inside
 */

import { useEffect, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sphere, Stars, Html, Line } from '@react-three/drei';
import { motion, AnimatePresence } from 'framer-motion';
import { WifiOff, TrendingUp, ChevronLeft, ShieldAlert } from 'lucide-react';
import * as THREE from 'three';

const API = 'http://127.0.0.1:8000';

// ── Geo Math ──────────────────────────────────────────────────────────────────
const latLonToVec3 = (lat, lon, radius = 2) => {
    const phi   = (90 - lat) * (Math.PI / 180);
    const theta = (lon + 180) * (Math.PI / 180);
    return new THREE.Vector3(
        -(radius * Math.sin(phi) * Math.cos(theta)),
          radius * Math.cos(phi),
          radius * Math.sin(phi) * Math.sin(theta)
    );
};

// ── Heatmap color from fatalities + event type ────────────────────────────────
const eventToScore = (event) => {
    const typeWeights = {
        'Explosions/Remote violence': 90,
        'Battles':                    75,
        'Violence against civilians': 70,
        'Strategic developments':     50,
        'Riots':                      35,
        'Protests':                   20,
    };
    const base       = typeWeights[event.eventType] ?? 40;
    const fatBonus   = Math.min(20, (event.fatalities ?? 0) * 0.5);
    return Math.min(100, base + fatBonus);
};

const scoreToColor = (score) => {
    if (score >= 70) return '#dc2626'; // red
    if (score >= 45) return '#f97316'; // orange
    return '#facc15';                  // yellow
};

// Dot size: larger = more severe
const scoreToSize = (score) => 0.012 + (score / 100) * 0.022;

// ── Single ACLED Event Dot ────────────────────────────────────────────────────
function ConflictEventDot({ event }) {
    const loc = event.location;
    if (!loc?.latitude || !loc?.longitude) return null;

    const score   = eventToScore(event);
    const color   = scoreToColor(score);
    const size    = scoreToSize(score);
    const pos     = latLonToVec3(loc.latitude, loc.longitude, 2.022);

    return (
        <mesh position={pos}>
            <sphereGeometry args={[size, 8, 8]} />
            <meshBasicMaterial
                color={color}
                transparent
                opacity={0.75}
                depthWrite={false}
            />
        </mesh>
    );
}

// ── All Events Layer ──────────────────────────────────────────────────────────
function ConflictEventsLayer({ events }) {
    if (!events.length) return null;
    return (
        <group>
            {events.map((event) => (
                <ConflictEventDot key={event.id} event={event} />
            ))}
        </group>
    );
}

// ── Earth (unchanged) ─────────────────────────────────────────────────────────
function Earth() {
    const earthRef = useRef();
    useFrame(() => (earthRef.current.rotation.y += 0.0005));
    return (
        <Sphere ref={earthRef} args={[2, 64, 64]}>
            <meshBasicMaterial color="#0a1428" />
            <Sphere args={[2.01, 32, 32]}>
                <meshBasicMaterial color="#00f0ff" wireframe transparent opacity={0.1} />
            </Sphere>
        </Sphere>
    );
}

// ── Route Arc (unchanged) ─────────────────────────────────────────────────────
function RouteArc({ isGhost, isStorm }) {
    const points = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-2.2, 0.5, 0),
        new THREE.Vector3(0, 2.5, 1.5),
        new THREE.Vector3(2.2, 0.5, 0)
    ).getPoints(50);

    const color = isGhost ? "#ff003c" : isStorm ? "#ff8800" : "#00f0ff";

    return (
        <group>
            <Line points={points} color={color} lineWidth={3} transparent opacity={0.6} />
            <mesh position={[0, 1.5, 1]}>
                <sphereGeometry args={[0.05, 16, 16]} />
                <meshBasicMaterial color={color} />
                <Html distanceFactor={10}>
                    <div className={`font-mono text-xs px-2 py-1 rounded glass-panel ${isGhost ? 'text-nautica-red' : 'text-white'}`}>
                        {isGhost ? 'SIGNAL LOST' : 'TARGET ACQUIRED'}
                    </div>
                </Html>
            </mesh>
        </group>
    );
}

// ── Geopolitical HUD Panel ─────────────────────────────────────────────────────
function GeoPanel({ wsData }) {
    if (!wsData) return null;

    const inZone   = wsData.in_conflict_zone;
    const zones    = wsData.conflict_zones || [];
    const severity = wsData.geopolitical_severity;
    const flags    = wsData.geopolitical_flags || [];
    const geoScore = wsData.geopolitical_score || 0;

    const severityColor = {
        CRITICAL: '#dc2626',
        HIGH:     '#f97316',
        MEDIUM:   '#facc15',
    }[severity] || '#22c55e';

    return (
        <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            className="absolute bottom-10 right-10 z-20 font-mono glass-panel p-6 rounded-xl min-w-[280px]"
        >
            <h3 className="text-nautica-cyan mb-4 border-b border-nautica-cyan/30 pb-2 flex items-center gap-2">
                <ShieldAlert size={16} /> GEO-POLITICAL STATUS
            </h3>

            <div className="flex justify-between mb-3">
                <span className="text-gray-400">ZONE STATUS:</span>
                <span style={{ color: inZone ? severityColor : '#22c55e' }} className="font-bold">
                    {inZone ? `⚠ ${severity}` : '✓ CLEAR'}
                </span>
            </div>

            <div className="flex justify-between mb-3">
                <span className="text-gray-400">GEO SCORE:</span>
                <span style={{ color: severityColor }} className="font-bold">
                    {geoScore.toFixed(0)}/100
                </span>
            </div>

            {flags.length > 0 && (
                <div className="mb-3">
                    <div className="text-gray-400 mb-1">FLAGS:</div>
                    <div className="flex flex-wrap gap-1">
                        {flags.map(f => (
                            <span key={f} style={{ color: severityColor, borderColor: severityColor + '44' }}
                                className="text-xs border px-2 py-0.5 rounded bg-black/40">
                                {f}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {zones.length > 0 && (
                <div>
                    <div className="text-gray-400 mb-1">ACTIVE ZONES:</div>
                    {zones.map(z => (
                        <div key={z}
                            className="text-xs mb-1 pl-2 border-l-2"
                            style={{ color: severityColor, borderColor: severityColor }}>
                            {z}
                        </div>
                    ))}
                </div>
            )}

            <div className="mt-3 text-xs text-gray-500">
                LAT {wsData.lat?.toFixed(2)} · LON {wsData.lon?.toFixed(2)}
            </div>
        </motion.div>
    );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function HolographicWorld() {
    const location = useLocation();
    const navigate = useNavigate();
    const { route = "Gulf of Mexico", basePrice = 45000 } = location.state || {};

    const [livePremium,    setLivePremium]    = useState(basePrice);
    const [eventTriggered, setEventTriggered] = useState(false);
    const [telemetry,      setTelemetry]      = useState({ wind: 12, wave: 2.1, speed: 18.5 });
    const [conflictEvents, setConflictEvents] = useState([]);   // live ACLED events
    const [wsData,         setWsData]         = useState(null); // live WebSocket payload

    const isWarRisk   = route.includes("Red Sea");
    const isStormRisk = route.includes("Gulf");

    // Fetch live conflict events once on mount
    useEffect(() => {
        fetch(`${API}/api/conflict-events`)
            .then(r => r.json())
            .then(data => setConflictEvents(data.acled_events || []))
            .catch(e => console.warn('Could not fetch conflict events:', e));
    }, []);

    // WebSocket — live vessel telemetry + geopolitical data
    useEffect(() => {
        const ws = new WebSocket(`ws://127.0.0.1:8000/ws`);

        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                setWsData(data);

                // Escalate premium if vessel enters a conflict zone
                if (data.in_conflict_zone && data.geopolitical_score > 60) {
                    setLivePremium(basePrice + data.geopolitical_score * 500);
                }
            } catch (e) {
                console.error('WS parse error:', e);
            }
        };

        ws.onerror = (e) => console.error('WS error:', e);

        return () => {
            if (ws.readyState === WebSocket.OPEN) ws.close();
            else ws.onopen = () => ws.close();
        };
    }, [basePrice]);

    // Scripted event timeline (unchanged)
    useEffect(() => {
        const timer = setTimeout(() => {
            setEventTriggered(true);
            if (isWarRisk) {
                setLivePremium(basePrice + 85000);
                setTelemetry({ wind: 15, wave: 2.5, speed: 0.0 });
            } else if (isStormRisk) {
                setLivePremium(basePrice + 32000);
                setTelemetry({ wind: 65, wave: 8.4, speed: 8.2 });
            }
        }, 4000);
        return () => clearTimeout(timer);
    }, [route, basePrice, isWarRisk, isStormRisk]);

    const riskColor = wsData?.in_conflict_zone
        ? ({ CRITICAL: '#dc2626', HIGH: '#f97316', MEDIUM: '#facc15' }[wsData.geopolitical_severity] || '#00f0ff')
        : '#00f0ff';

    return (
        <div className="w-full h-full relative bg-black">

            {/* Top Bar */}
            <div className="absolute top-0 left-0 w-full p-6 z-20 flex justify-between items-start pointer-events-none">
                <button onClick={() => navigate(-1)}
                    className="pointer-events-auto flex items-center gap-2 text-nautica-cyan font-mono hover:text-white transition-colors">
                    <ChevronLeft /> ABORT MISSION
                </button>
                <div className="text-right font-mono glass-panel p-4 rounded-xl">
                    <div className="text-gray-400 text-xs mb-1">BASE PREMIUM</div>
                    <div className="text-xl text-gray-500 line-through">${basePrice.toLocaleString()}</div>
                    <div className="text-nautica-cyan text-xs mt-4 mb-1">REAL-TIME PREMIUM</div>
                    <motion.div
                        animate={{ color: eventTriggered ? "#ff003c" : riskColor }}
                        className="text-5xl font-bold text-glow-cyan flex items-center gap-4">
                        ${livePremium.toLocaleString()}
                        {eventTriggered && <TrendingUp className="text-nautica-red animate-bounce" size={40} />}
                    </motion.div>
                </div>
            </div>

            {/* HUD Telemetry (Left) — unchanged */}
            <div className="absolute bottom-10 left-10 z-20 font-mono glass-panel p-6 rounded-xl min-w-[250px]">
                <h3 className="text-nautica-cyan mb-4 border-b border-nautica-cyan/30 pb-2">LIVE TELEMETRY</h3>
                <div className="flex justify-between mb-2">
                    <span className="text-gray-400">WIND:</span>
                    <span className={`${eventTriggered && isStormRisk ? 'text-nautica-red font-bold' : 'text-white'}`}>
                        {telemetry.wind} kn
                    </span>
                </div>
                <div className="flex justify-between mb-2">
                    <span className="text-gray-400">WAVE:</span>
                    <span className={`${eventTriggered && isStormRisk ? 'text-nautica-red font-bold' : 'text-white'}`}>
                        {telemetry.wave} m
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-gray-400">SOG:</span>
                    <span className={`${eventTriggered && isWarRisk ? 'text-nautica-red font-bold' : 'text-white'}`}>
                        {telemetry.speed} kn
                    </span>
                </div>

                {/* Live risk score from WS */}
                {wsData && (
                    <div className="flex justify-between mt-4 pt-4 border-t border-nautica-cyan/20">
                        <span className="text-gray-400">RISK:</span>
                        <span style={{ color: riskColor }} className="font-bold">
                            {wsData.risk_score}/100
                        </span>
                    </div>
                )}
            </div>

            {/* NEW: Geopolitical HUD Panel (Right) */}
            <GeoPanel wsData={wsData} />

            {/* Conflict Zone Entry Alert */}
            <AnimatePresence>
                {wsData?.in_conflict_zone && wsData?.geopolitical_severity === 'CRITICAL' && (
                    <motion.div
                        initial={{ opacity: 0, y: -40 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -40 }}
                        className="absolute top-24 left-1/2 -translate-x-1/2 z-40 font-mono text-center px-8 py-4 rounded-xl border border-red-500 bg-red-900/30 backdrop-blur-sm"
                    >
                        <div className="text-red-400 font-bold text-sm animate-pulse">
                            ⚠ VESSEL ENTERED CRITICAL ZONE — {wsData.conflict_zones?.[0]}
                        </div>
                        <div className="text-gray-400 text-xs mt-1">{wsData.geo_summary}</div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Ghost Ship / War Risk modal (unchanged) */}
            <AnimatePresence>
                {eventTriggered && isWarRisk && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-50 glass-panel border border-nautica-red p-10 flex flex-col items-center bg-red-900/20 rounded-2xl shadow-[0_0_100px_rgba(255,0,60,0.3)]"
                    >
                        <WifiOff size={80} className="text-nautica-red mb-6 animate-pulse" />
                        <h1 className="text-4xl font-black text-nautica-red mb-2 text-glow-red">CRITICAL ALERT</h1>
                        <h2 className="text-xl text-white font-mono tracking-widest mb-4">AIS SIGNAL LOST</h2>
                        <p className="text-gray-300 text-center max-w-md font-mono text-sm">
                            Target vessel has gone dark in designated conflict zone. Dark Fleet Protocol engaged. Premium multiplier activated.
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* 3D Canvas */}
            <div className="absolute inset-0 z-0">
                <Canvas camera={{ position: [0, 0, 6] }}>
                    <ambientLight intensity={0.5} />
                    <pointLight position={[10, 10, 10]} />
                    <Stars radius={100} depth={50} count={3000} factor={4} saturation={0} fade speed={1} />
                    <Earth />
                    {/* Live ACLED conflict event heatmap dots */}
                    <ConflictEventsLayer events={conflictEvents} />
                    <RouteArc
                        isGhost={eventTriggered && isWarRisk}
                        isStorm={eventTriggered && isStormRisk}
                    />
                </Canvas>
            </div>
        </div>
    );
}
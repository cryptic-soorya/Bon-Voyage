import { useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Activity, Navigation } from 'lucide-react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sphere, Line, Html } from '@react-three/drei';
import * as THREE from 'three';

// --- 1. GEO-DATA & MATH HELPERS ---
const PORTS = {
    "Houston, USA (Gulf)": { lat: 29.76, lng: -95.36 },
    "Rotterdam, NL (Europe)": { lat: 51.92, lng: 4.47 },
    "Shanghai, CN (Asia)": { lat: 31.23, lng: 121.47 },
    "Singapore, SG (Malacca)": { lat: 1.35, lng: 103.81 },
    "Suez, EG (Red Sea)": { lat: 30.58, lng: 32.26 },
};

// Converts Latitude/Longitude to 3D Sphere Coordinates
const latLongToVector3 = (lat, lng, radius = 2) => {
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lng + 180) * (Math.PI / 180);
    const x = -(radius * Math.sin(phi) * Math.cos(theta));
    const z = (radius * Math.sin(phi) * Math.sin(theta));
    const y = (radius * Math.cos(phi));
    return new THREE.Vector3(x, y, z);
};

// --- 2. 3D COMPONENTS ---

function AnimatedRoute({ start, end }) {
    const lineRef = useRef();
    const [points, setPoints] = useState([]);

    // Calculate the arc when start or end changes
    useEffect(() => {
        const vStart = latLongToVector3(start.lat, start.lng);
        const vEnd = latLongToVector3(end.lat, end.lng);

        // Find the midpoint and push it outwards to create an arc
        const vMid = vStart.clone().add(vEnd).multiplyScalar(0.5);
        const distance = vStart.distanceTo(vEnd);
        vMid.normalize().multiplyScalar(2 + distance * 0.3); // Arc height

        const curve = new THREE.QuadraticBezierCurve3(vStart, vMid, vEnd);
        const curvePoints = curve.getPoints(100);
        setPoints(curvePoints);

        // Reset draw animation
        if (lineRef.current) {
            lineRef.current.geometry.setDrawRange(0, 0);
        }
    }, [start, end]);

    // Animate the line drawing frame-by-frame
    const drawCount = useRef(0);
    useFrame(() => {
        if (lineRef.current && drawCount.current < 100) {
            drawCount.current += 1.5; // Speed of the line drawing
            lineRef.current.geometry.setDrawRange(0, Math.min(100, Math.floor(drawCount.current)));
        }
    });

    // Reset animation counter when points change
    useEffect(() => { drawCount.current = 0; }, [points]);

    if (points.length === 0) return null;

    return (
        <line ref={lineRef}>
            <bufferGeometry>
                <bufferAttribute
                    attach="attributes-position"
                    count={points.length}
                    array={new Float32Array(points.flatMap(p => [p.x, p.y, p.z]))}
                    itemSize={3}
                />
            </bufferGeometry>
            <lineBasicMaterial color="#00f0ff" linewidth={3} transparent opacity={0.8} />
        </line>
    );
}

function HolographicGlobe({ startPoint, endPoint }) {
    const groupRef = useRef();

    // Smoothly rotate the globe to center on the midpoint of the route
    useFrame((state, delta) => {
        const midLat = (startPoint.lat + endPoint.lat) / 2;
        const midLng = (startPoint.lng + endPoint.lng) / 2;

        // Convert lat/lng to target rotation angles
        const targetY = -midLng * (Math.PI / 180);
        const targetX = midLat * (Math.PI / 180);

        // Smooth dampening (lerp) towards the target rotation
        groupRef.current.rotation.y = THREE.MathUtils.damp(groupRef.current.rotation.y, targetY, 3, delta);
        groupRef.current.rotation.x = THREE.MathUtils.damp(groupRef.current.rotation.x, targetX, 3, delta);
    });

    return (
        <group ref={groupRef}>
            {/* Base Dark Earth Sphere */}
            <Sphere args={[1.98, 64, 64]}>
                <meshBasicMaterial color="#050a14" />
            </Sphere>

            {/* Cyber Wireframe Overlay */}
            <Sphere args={[2, 32, 32]}>
                <meshBasicMaterial color="#00f0ff" wireframe transparent opacity={0.15} />
            </Sphere>

            {/* Start Point Marker */}
            <mesh position={latLongToVector3(startPoint.lat, startPoint.lng, 2.01)}>
                <sphereGeometry args={[0.04, 16, 16]} />
                <meshBasicMaterial color="#00ff66" />
                <Html distanceFactor={15}>
                    <div className="text-[#00ff66] font-mono text-xs bg-black/50 px-2 py-1 rounded border border-[#00ff66]/30 backdrop-blur-md">
                        ORIGIN
                    </div>
                </Html>
            </mesh>

            {/* End Point Marker */}
            <mesh position={latLongToVector3(endPoint.lat, endPoint.lng, 2.01)}>
                <sphereGeometry args={[0.04, 16, 16]} />
                <meshBasicMaterial color="#ff003c" />
                <Html distanceFactor={15}>
                    <div className="text-[#ff003c] font-mono text-xs bg-black/50 px-2 py-1 rounded border border-[#ff003c]/30 backdrop-blur-md">
                        TARGET
                    </div>
                </Html>
            </mesh>

            {/* The Animated Line */}
            <AnimatedRoute start={startPoint} end={endPoint} />
        </group>
    );
}

// --- 3. MAIN PAGE UI ---

export default function MissionControl() {
    const navigate = useNavigate();
    const [calculating, setCalculating] = useState(false);
    const [basePrice, setBasePrice] = useState(0);

    // UI State
    const [cargoValue, setCargoValue] = useState(150); // Now dynamic!
    const [startName, setStartName] = useState("Shanghai, CN (Asia)");
    const [endName, setEndName] = useState("Houston, USA (Gulf)");

    const handleCalculate = () => {
        setCalculating(true);
        setBasePrice(0);

        // Fake complex AI loading delay
        setTimeout(() => {
            setCalculating(false);

            // Calculate fake logic based on risk zones
            let target = (cargoValue * 250); // Base math based on cargo
            if (endName.includes('Red Sea') || startName.includes('Red Sea')) target += 40000;
            if (endName.includes('Gulf') || startName.includes('Gulf')) target += 15000;

            // Animate price counter up
            let current = 0;
            const step = target / 30;
            const interval = setInterval(() => {
                current += step;
                if (current >= target) {
                    setBasePrice(target);
                    clearInterval(interval);
                } else {
                    setBasePrice(Math.floor(current));
                }
            }, 30);
        }, 2500);
    };

    return (
        <motion.div initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25 }} className="w-full h-full flex">

            {/* LEFT PANEL: Mission Parameters Form */}
            <div className="w-[450px] h-full glass-panel p-10 flex flex-col justify-center z-10 border-r border-nautica-cyan/30 shadow-[10px_0_50px_rgba(0,0,0,0.5)]">
                <h2 className="text-3xl font-mono text-white mb-2 flex items-center gap-3"><Activity className="text-nautica-cyan" /> Mission Control</h2>
                <p className="text-gray-400 text-sm mb-8">Define voyage parameters for real-time risk underwriting.</p>

                <label className="text-nautica-cyan font-mono text-sm mb-2">VESSEL CLASSIFICATION</label>
                <select className="bg-nautica-800 text-white p-3 rounded border border-gray-700 mb-6 font-mono focus:border-nautica-cyan outline-none transition-colors">
                    <option>Poseidon Glory (Tanker)</option>
                    <option>Evergreen Ace (Container)</option>
                    <option>Sea Spirit (Bulk Carrier)</option>
                </select>

                <div className="grid grid-cols-2 gap-4 mb-6">
                    <div>
                        <label className="text-nautica-cyan font-mono text-sm mb-2 block">START POINT</label>
                        <select value={startName} onChange={(e) => setStartName(e.target.value)} className="w-full bg-nautica-800 text-white p-3 rounded border border-gray-700 font-mono focus:border-nautica-cyan outline-none text-xs">
                            {Object.keys(PORTS).map(port => <option key={`start-${port}`} value={port}>{port}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="text-nautica-cyan font-mono text-sm mb-2 block">END POINT</label>
                        <select value={endName} onChange={(e) => setEndName(e.target.value)} className="w-full bg-nautica-800 text-white p-3 rounded border border-gray-700 font-mono focus:border-nautica-cyan outline-none text-xs">
                            {Object.keys(PORTS).map(port => <option key={`end-${port}`} value={port}>{port}</option>)}
                        </select>
                    </div>
                </div>

                {/* Updated Dynamic Slider */}
                <div className="flex justify-between items-end mb-2">
                    <label className="text-nautica-cyan font-mono text-sm">CARGO VALUE</label>
                    <span className="text-white font-mono font-bold">${cargoValue}M</span>
                </div>
                <input
                    type="range" min="10" max="500"
                    value={cargoValue}
                    onChange={(e) => setCargoValue(e.target.value)}
                    className="mb-10 w-full accent-nautica-cyan cursor-pointer"
                />

                {/* Action Buttons */}
                {!basePrice && !calculating && (
                    <button onClick={handleCalculate} className="bg-white text-black font-bold py-4 rounded hover:bg-nautica-cyan transition-colors shadow-[0_0_15px_rgba(255,255,255,0.2)]">
                        CALCULATE QUOTE
                    </button>
                )}

                {calculating && (
                    <div className="bg-nautica-800 text-center font-mono text-nautica-cyan py-4 rounded animate-pulse border border-nautica-cyan/30">
                        PROCESSING SATELLITE DATA...
                    </div>
                )}

                {basePrice > 0 && !calculating && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-2 bg-nautica-900/50 p-6 rounded-xl border border-nautica-cyan/20">
                        <div className="text-gray-400 text-sm font-mono mb-1">BASE PREMIUM</div>
                        <div className="text-5xl font-bold font-mono text-white mb-2">${basePrice.toLocaleString()}</div>
                        <div className="text-nautica-red text-xs mb-6 flex items-center gap-2 font-mono">
                            <ShieldAlert size={16} /> ⚠️ Subject to Real-Time Adjustments.
                        </div>

                        {/* Pass route data forward to the World Demo page */}
                        <button
                            onClick={() => navigate('/world', { state: { route: endName, basePrice } })}
                            className="w-full bg-nautica-cyan text-black font-bold py-4 rounded hover:bg-white transition-all shadow-[0_0_20px_rgba(0,240,255,0.4)] flex justify-center items-center gap-2"
                        >
                            <Navigation size={18} /> LAUNCH LIVE MONITORING
                        </button>
                    </motion.div>
                )}
            </div>

            {/* RIGHT PANEL: Live 3D Holographic Globe */}
            <div className="flex-1 h-full relative overflow-hidden bg-black flex items-center justify-center cursor-move">

                {/* Subtle background glow */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-nautica-cyan/10 rounded-full blur-[120px] pointer-events-none"></div>

                <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
                    <ambientLight intensity={0.2} />
                    <pointLight position={[10, 10, 10]} intensity={1.5} color="#00f0ff" />

                    <HolographicGlobe
                        startPoint={PORTS[startName]}
                        endPoint={PORTS[endName]}
                    />
                </Canvas>

                {/* Overlay UI on the Map side */}
                <div className="absolute bottom-8 right-8 text-right font-mono text-nautica-cyan/50 text-sm pointer-events-none">
                    <div>ORBITAL TRACKING: <span className="text-white">ACTIVE</span></div>
                    <div>SATELLITE LINK: <span className="text-green-400">SECURE</span></div>
                </div>
            </div>
        </motion.div>
    );
}
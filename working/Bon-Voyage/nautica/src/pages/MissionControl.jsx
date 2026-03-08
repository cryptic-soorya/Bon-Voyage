import { useState, useEffect, useRef, Suspense } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Activity, Navigation } from 'lucide-react';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import { Sphere, Html } from '@react-three/drei';
import * as THREE from 'three';

// --- 1. GEO-DATA & PROPER SPHERICAL MATH ---
const PORTS = {
    "Houston, USA (Gulf)": { lat: 29.76, lng: -95.36 },
    "Rotterdam, NL (Europe)": { lat: 51.92, lng: 4.47 },
    "Shanghai, CN (Asia)": { lat: 31.23, lng: 121.47 },
    "Singapore, SG (Malacca)": { lat: 1.35, lng: 103.81 },
    "Suez, EG (Red Sea)": { lat: 30.58, lng: 32.26 },
};

// Converts Lat/Lng to Vector3 on a Sphere
const latLongToVector3 = (lat, lng, radius = 2) => {
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lng + 180) * (Math.PI / 180);
    return new THREE.Vector3(
        -(radius * Math.sin(phi) * Math.cos(theta)),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta)
    );
};

// --- 2. 3D COMPONENTS ---

function AnimatedGreatCircleRoute({ start, end }) {
    const lineRef = useRef();
    const [points, setPoints] = useState([]);

    // Mathematically perfect curves over a sphere
    useEffect(() => {
        const vStart = latLongToVector3(start.lat, start.lng, 2);
        const vEnd = latLongToVector3(end.lat, end.lng, 2);
        const distance = vStart.distanceTo(vEnd);

        const curvePoints = [];
        const segments = 60; // Smoothness of the line

        for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            // 1. Interpolate along the surface of the sphere
            const pt = new THREE.Vector3().copy(vStart).lerp(vEnd, t).normalize();

            // 2. Parabolic elevation based on distance (arcs higher for longer routes)
            // 4 * t * (1 - t) creates a perfect parabola from 0 -> 1 -> 0
            const elevation = 2 + (4 * t * (1 - t)) * (distance * 0.15);
            pt.multiplyScalar(elevation);

            curvePoints.push(pt);
        }

        setPoints(curvePoints);
        if (lineRef.current) lineRef.current.geometry.setDrawRange(0, 0);
    }, [start, end]);

    // Animate the line drawing
    const drawCount = useRef(0);
    useFrame(() => {
        if (lineRef.current && drawCount.current < points.length) {
            drawCount.current += 1.0; // Draw speed
            lineRef.current.geometry.setDrawRange(0, Math.floor(drawCount.current));
        }
    });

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
            <lineBasicMaterial color="#00f0ff" linewidth={4} transparent opacity={0.9} />
        </line>
    );
}

function TexturedGlobe({ startPoint, endPoint }) {
    const groupRef = useRef();

    // Using a brighter, more reliable Earth Night texture
    const colorMap = useLoader(THREE.TextureLoader, 'https://unpkg.com/three-globe/example/img/earth-night.jpg');

    useFrame((state, delta) => {
        const midLat = (startPoint.lat + endPoint.lat) / 2;
        const midLng = (startPoint.lng + endPoint.lng) / 2;
        const targetY = -midLng * (Math.PI / 180);
        const targetX = midLat * (Math.PI / 180);

        groupRef.current.rotation.y = THREE.MathUtils.damp(groupRef.current.rotation.y, targetY, 3, delta);
        groupRef.current.rotation.x = THREE.MathUtils.damp(groupRef.current.rotation.x, targetX, 3, delta);
    });

    return (
        <group ref={groupRef}>
            {/* Brighter Ambient Light specifically for the globe */}
            <ambientLight intensity={2.5} />

            <Sphere args={[1.99, 64, 64]}>
                <meshStandardMaterial
                    map={colorMap}
                    color="#aaddff"
                    roughness={0.6}
                />
            </Sphere>

            <Sphere args={[2.02, 32, 32]}>
                <meshBasicMaterial color="#00f0ff" transparent opacity={0.08} />
            </Sphere>

            {/* ORIGIN MARKER - Fixed Scaling */}
            <mesh position={latLongToVector3(startPoint.lat, startPoint.lng, 2.01)}>
                <sphereGeometry args={[0.02, 16, 16]} />
                <meshBasicMaterial color="#00ff66" />
                {/* ADDED transform, center, and reduced distanceFactor */}
                <Html transform center distanceFactor={2.5}>
                    <div className="text-[#00ff66] font-mono text-[8px] bg-black/80 px-2 py-0.5 rounded border border-[#00ff66]/50 whitespace-nowrap tracking-widest mt-6">
                        ORIGIN
                    </div>
                </Html>
            </mesh>

            {/* TARGET MARKER - Fixed Scaling */}
            <mesh position={latLongToVector3(endPoint.lat, endPoint.lng, 2.01)}>
                <sphereGeometry args={[0.02, 16, 16]} />
                <meshBasicMaterial color="#ff003c" />
                <Html transform center distanceFactor={2.5}>
                    <div className="text-[#ff003c] font-mono text-[8px] bg-black/80 px-2 py-0.5 rounded border border-[#ff003c]/50 whitespace-nowrap tracking-widest mt-6">
                        TARGET
                    </div>
                </Html>
            </mesh>

            <AnimatedGreatCircleRoute start={startPoint} end={endPoint} />
        </group>
    );
}

// --- 3. MAIN PAGE UI ---

export default function MissionControl() {
    const navigate = useNavigate();
    const [calculating, setCalculating] = useState(false);
    const [basePrice, setBasePrice] = useState(0);

    const [cargoValue, setCargoValue] = useState(150);
    const [startName, setStartName] = useState("Shanghai, CN (Asia)");
    const [endName, setEndName] = useState("Houston, USA (Gulf)");

    const handleCalculate = () => {
        setCalculating(true);
        setBasePrice(0);

        setTimeout(() => {
            setCalculating(false);
            let target = (cargoValue * 250);
            if (endName.includes('Red Sea') || startName.includes('Red Sea')) target += 40000;
            if (endName.includes('Gulf') || startName.includes('Gulf')) target += 15000;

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

            {/* LEFT PANEL */}
            <div className="w-[450px] h-full glass-panel p-10 flex flex-col justify-center z-10 border-r border-nautica-cyan/30 bg-[#050a14]/90 backdrop-blur-xl">
                <h2 className="text-3xl font-mono text-white mb-2 flex items-center gap-3"><Activity className="text-nautica-cyan" /> Mission Control</h2>
                <p className="text-gray-400 text-sm mb-8">Define voyage parameters for real-time risk underwriting.</p>

                <label className="text-nautica-cyan font-mono text-sm mb-2">VESSEL CLASSIFICATION</label>
                <select className="bg-nautica-800 text-white p-3 rounded border border-gray-700 mb-6 font-mono outline-none cursor-pointer hover:border-nautica-cyan">
                    <option>Poseidon Glory (Tanker)</option>
                    <option>Evergreen Ace (Container)</option>
                    <option>Sea Spirit (Bulk Carrier)</option>
                </select>

                <div className="grid grid-cols-2 gap-4 mb-6">
                    <div>
                        <label className="text-nautica-cyan font-mono text-sm mb-2 block">START POINT</label>
                        <select value={startName} onChange={(e) => setStartName(e.target.value)} className="w-full bg-nautica-800 text-white p-3 rounded border border-gray-700 font-mono outline-none text-xs cursor-pointer hover:border-nautica-cyan">
                            {Object.keys(PORTS).map(port => <option key={`start-${port}`} value={port}>{port}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="text-nautica-cyan font-mono text-sm mb-2 block">END POINT</label>
                        <select value={endName} onChange={(e) => setEndName(e.target.value)} className="w-full bg-nautica-800 text-white p-3 rounded border border-gray-700 font-mono outline-none text-xs cursor-pointer hover:border-nautica-cyan">
                            {Object.keys(PORTS).map(port => <option key={`end-${port}`} value={port}>{port}</option>)}
                        </select>
                    </div>
                </div>

                <div className="flex justify-between items-end mb-2">
                    <label className="text-nautica-cyan font-mono text-sm">CARGO VALUE</label>
                    <span className="text-white font-mono font-bold">${cargoValue}M</span>
                </div>
                <input type="range" min="10" max="500" value={cargoValue} onChange={(e) => setCargoValue(e.target.value)} className="mb-10 w-full accent-nautica-cyan cursor-pointer" />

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
                        <button onClick={() => navigate('/dashboard', { state: { route: endName, basePrice, startPort: startName, endPort: endName, cargoValue } })} className="w-full bg-nautica-cyan text-black font-bold py-4 rounded hover:bg-white transition-all shadow-[0_0_20px_rgba(0,240,255,0.4)] flex justify-center items-center gap-2">
                            <Navigation size={18} /> LAUNCH LIVE MONITORING
                        </button>
                    </motion.div>
                )}
            </div>

            {/* RIGHT PANEL: Live 3D Holographic Globe */}
            <div className="flex-1 h-full relative overflow-hidden bg-[#02050a] flex items-center justify-center cursor-move">

                {/* Background Radial Glow */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-nautica-cyan/5 rounded-full blur-[150px] pointer-events-none"></div>

                <Canvas camera={{ position: [0, 0, 5], fov: 45 }}>
                    <ambientLight intensity={1.5} />
                    {/* We wrap the globe in suspense because textures take a fraction of a second to download */}
                    <Suspense fallback={null}>
                        <TexturedGlobe startPoint={PORTS[startName]} endPoint={PORTS[endName]} />
                    </Suspense>
                </Canvas>

                {/* Overlay UI */}
                <div className="absolute top-8 right-8 text-right font-mono text-nautica-cyan/50 text-sm pointer-events-none bg-black/40 p-4 rounded border border-nautica-cyan/10">
                    <div>ORBITAL TRACKING: <span className="text-white">ACTIVE</span></div>
                    <div>SATELLITE LINK: <span className="text-green-400">SECURE</span></div>
                    <div className="text-xs mt-2 text-gray-500">ML_MODEL: XGB_UBJ_V2</div>
                </div>
            </div>
        </motion.div>
    );
}
import { useEffect, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sphere, Stars, Html, Line } from '@react-three/drei';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, WifiOff, TrendingUp, ChevronLeft } from 'lucide-react';
import * as THREE from 'three';

// 3D Scene Components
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

function RouteArc({ isGhost, isStorm }) {
    // Simple bezier curve representation
    const points = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-2.2, 0.5, 0),
        new THREE.Vector3(0, 2.5, 1.5),
        new THREE.Vector3(2.2, 0.5, 0)
    ).getPoints(50);

    const color = isGhost ? "#ff003c" : isStorm ? "#ff8800" : "#00f0ff";

    return (
        <group>
            <Line points={points} color={color} lineWidth={3} transparent opacity={0.6} />
            {/* Moving Ship Dot */}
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

// Main Page Component
export default function HolographicWorld() {
    const location = useLocation();
    const navigate = useNavigate();
    const { route = "Gulf of Mexico", basePrice = 45000 } = location.state || {};

    const [livePremium, setLivePremium] = useState(basePrice);
    const [eventTriggered, setEventTriggered] = useState(false);
    const [telemetry, setTelemetry] = useState({ wind: 12, wave: 2.1, speed: 18.5 });

    const isWarRisk = route.includes("Red Sea");
    const isStormRisk = route.includes("Gulf");

    // Scripted Event Timeline
    useEffect(() => {
        const timer = setTimeout(() => {
            setEventTriggered(true);
            // Spike metrics
            if (isWarRisk) {
                setLivePremium(basePrice + 85000); // Massive jump
                setTelemetry({ wind: 15, wave: 2.5, speed: 0.0 }); // Stopped
            } else if (isStormRisk) {
                setLivePremium(basePrice + 32000);
                setTelemetry({ wind: 65, wave: 8.4, speed: 8.2 }); // Slowed by storm
            }
        }, 4000); // Triggers 4 seconds after page load

        return () => clearTimeout(timer);
    }, [route, basePrice, isWarRisk, isStormRisk]);

    return (
        <div className="w-full h-full relative bg-black">
            {/* Top Bar */}
            <div className="absolute top-0 left-0 w-full p-6 z-20 flex justify-between items-start pointer-events-none">
                <button onClick={() => navigate(-1)} className="pointer-events-auto flex items-center gap-2 text-nautica-cyan font-mono hover:text-white transition-colors">
                    <ChevronLeft /> ABORT MISSION
                </button>
                <div className="text-right font-mono glass-panel p-4 rounded-xl">
                    <div className="text-gray-400 text-xs mb-1">BASE PREMIUM</div>
                    <div className="text-xl text-gray-500 line-through">${basePrice.toLocaleString()}</div>
                    <div className="text-nautica-cyan text-xs mt-4 mb-1">REAL-TIME PREMIUM</div>
                    <motion.div animate={{ color: eventTriggered ? "#ff003c" : "#00f0ff" }} className="text-5xl font-bold text-glow-cyan flex items-center gap-4">
                        ${livePremium.toLocaleString()}
                        {eventTriggered && <TrendingUp className="text-nautica-red animate-bounce" size={40} />}
                    </motion.div>
                </div>
            </div>

            {/* HUD Telemetry (Left) */}
            <div className="absolute bottom-10 left-10 z-20 font-mono glass-panel p-6 rounded-xl min-w-[250px]">
                <h3 className="text-nautica-cyan mb-4 border-b border-nautica-cyan/30 pb-2">LIVE TELEMETRY</h3>
                <div className="flex justify-between mb-2">
                    <span className="text-gray-400">WIND:</span>
                    <span className={`${eventTriggered && isStormRisk ? 'text-nautica-red font-bold' : 'text-white'}`}>{telemetry.wind} kn</span>
                </div>
                <div className="flex justify-between mb-2">
                    <span className="text-gray-400">WAVE:</span>
                    <span className={`${eventTriggered && isStormRisk ? 'text-nautica-red font-bold' : 'text-white'}`}>{telemetry.wave} m</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-gray-400">SOG:</span>
                    <span className={`${eventTriggered && isWarRisk ? 'text-nautica-red font-bold' : 'text-white'}`}>{telemetry.speed} kn</span>
                </div>
            </div>

            {/* Massive Alert Modal (Ghost Ship / War Risk) */}
            <AnimatePresence>
                {eventTriggered && isWarRisk && (
                    <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-50 glass-panel border border-nautica-red p-10 flex flex-col items-center bg-red-900/20 rounded-2xl shadow-[0_0_100px_rgba(255,0,60,0.3)]">
                        <WifiOff size={80} className="text-nautica-red mb-6 animate-pulse" />
                        <h1 className="text-4xl font-black text-nautica-red mb-2 text-glow-red">CRITICAL ALERT</h1>
                        <h2 className="text-xl text-white font-mono tracking-widest mb-4">AIS SIGNAL LOST</h2>
                        <p className="text-gray-300 text-center max-w-md font-mono text-sm">Target vessel has gone dark in designated conflict zone. Dark Fleet Protocol engaged. Premium multiplier activated.</p>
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
                    <RouteArc isGhost={eventTriggered && isWarRisk} isStorm={eventTriggered && isStormRisk} />
                </Canvas>
            </div>
        </div>
    );
}
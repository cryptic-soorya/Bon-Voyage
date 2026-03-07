"use client";
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars, Html, Line, Sphere, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { latLonToVector3 } from '../utils/geoUtils';
import { AlertTriangle, Activity, DollarSign, Wind, EyeOff, ShieldAlert } from 'lucide-react';

// --- CONSTANTS ---
const GLOBE_RADIUS = 5;
const ROUTES = [
    {
        id: 'gulf',
        name: 'GULF OF MEXICO',
        start: [29.3, -94.8], // Houston
        end: [51.9, 4.5],     // Rotterdam
        basePrice: 45000,
        surge: "+$12,400 (Storm Risk)",
        color: '#00ffff'
    },
    {
        id: 'redsea',
        name: 'RED SEA CORRIDOR',
        start: [12.5, 43.5],  // Bab al Mandeb
        end: [30.0, 32.5],    // Suez
        basePrice: 60000,
        surge: "+$35,000 (War Risk)",
        color: '#ff0000'
    },
    {
        id: 'pacific',
        name: 'TRANS-PACIFIC',
        start: [35.6, 139.6], // Tokyo
        end: [33.7, -118.2],  // LA
        basePrice: 55000,
        surge: "+$5,000 (Low Risk)",
        color: '#00ff00'
    }
];

// --- 3D COMPONENTS ---

const RouteArc = ({ route, onSelect, isSelected }) => {
    const startVec = latLonToVector3(route.start[0], route.start[1], GLOBE_RADIUS);
    const endVec = latLonToVector3(route.end[0], route.end[1], GLOBE_RADIUS);

    // Create a curved path
    const midPoint = startVec.clone().add(endVec).multiplyScalar(0.5).normalize().multiplyScalar(GLOBE_RADIUS * 1.5);
    const curve = new THREE.QuadraticBezierCurve3(startVec, midPoint, endVec);
    const points = curve.getPoints(50);

    return (
        <group>
            {/* The Glowing Line */}
            <Line
                points={points}
                color={route.color}
                lineWidth={isSelected ? 5 : 1}
                opacity={isSelected ? 1 : 0.3}
                transparent
            />

            {/* The Interactive Click Zone & Price Tag */}
            <Html position={midPoint.toArray()}>
                <div
                    onClick={() => onSelect(route)}
                    className={`cursor-pointer transition-all duration-300 transform hover:scale-110 ${isSelected ? 'scale-125 z-50' : 'opacity-70'}`}
                >
                    <div className="bg-black/80 backdrop-blur border border-white/20 p-2 rounded text-xs whitespace-nowrap">
                        <div className="font-bold text-white">{route.name}</div>
                        <div className={`font-mono ${route.id === 'redsea' ? 'text-red-500' : 'text-cyan-400'}`}>
                            {route.surge}
                        </div>
                    </div>
                    {/* Glowing Dot */}
                    <div className={`w-3 h-3 rounded-full mx-auto mt-1 animate-pulse ${route.id === 'redsea' ? 'bg-red-500' : 'bg-cyan-500'}`} />
                </div>
            </Html>
        </group>
    );
};

const ShipModel = ({ position, rotation }) => {
    return (
        <mesh position={position} rotation={rotation}>
            <coneGeometry args={[0.1, 0.4, 8]} />
            <meshStandardMaterial color="orange" emissive="orange" emissiveIntensity={2} />
        </mesh>
    );
};

// --- MAIN DASHBOARD COMPONENT ---

const ThreeDashboard = () => {
    const [activeRoute, setActiveRoute] = useState(null);
    const [telemetry, setTelemetry] = useState(null);

    // Connect to Backend Simulation when a route is active
    useEffect(() => {
        if (!activeRoute) return;

        const ws = new WebSocket("ws://localhost:8000/ws/stream");
        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            setTelemetry(data);
        };
        return () => ws.close();
    }, [activeRoute]);

    return (
        <div className="w-full h-screen bg-black text-white overflow-hidden relative font-mono">

            {/* --- 3D CANVAS --- */}
            <Canvas>
                <PerspectiveCamera makeDefault position={[0, 0, 16]} />
                <OrbitControls enablePan={false} minDistance={8} maxDistance={20} autoRotate={!activeRoute} autoRotateSpeed={0.5} />
                <ambientLight intensity={0.5} />
                <pointLight position={[10, 10, 10]} intensity={1} />
                <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />

                {/* THE GLOBE */}
                <Sphere args={[GLOBE_RADIUS, 64, 64]}>
                    <meshPhongMaterial
                        color="#050a14"
                        emissive="#001133"
                        specular="#111111"
                        shininess={10}
                        wireframe={false}
                    />
                </Sphere>
                {/* Wireframe Overlay */}
                <Sphere args={[GLOBE_RADIUS + 0.05, 32, 32]}>
                    <meshBasicMaterial color="#1a2b4b" wireframe transparent opacity={0.3} />
                </Sphere>

                {/* RENDER ROUTES */}
                {ROUTES.map(route => (
                    <RouteArc
                        key={route.id}
                        route={route}
                        isSelected={activeRoute?.id === route.id}
                        onSelect={setActiveRoute}
                    />
                ))}

                {/* RENDER ACTIVE SHIP */}
                {activeRoute && telemetry && (
                    <group>
                        {/* Convert Sim Lat/Lon to 3D Position */}
                        <mesh position={latLonToVector3(telemetry.lat, telemetry.lon, GLOBE_RADIUS).toArray()}>
                            <sphereGeometry args={[0.15, 16, 16]} />
                            <meshBasicMaterial color={telemetry.risk_score > 75 ? "red" : "#00ff00"} />
                            {/* Ping Effect */}
                            <Html>
                                <div className={`w-8 h-8 -ml-4 -mt-4 rounded-full animate-ping opacity-50 ${telemetry.risk_score > 75 ? "bg-red-600" : "bg-green-500"}`} />
                            </Html>
                        </mesh>
                    </group>
                )}
            </Canvas>

            {/* --- HUD OVERLAY (The "Iron Man" Interface) --- */}
            {activeRoute && telemetry ? (
                <div className="absolute inset-0 pointer-events-none p-8 flex justify-between">

                    {/* LEFT: FLIGHT DATA */}
                    <div className="flex flex-col gap-4 animate-in slide-in-from-left duration-700">
                        <div className="bg-black/60 backdrop-blur border-l-4 border-cyan-500 p-6 rounded-r-xl w-80">
                            <h2 className="text-2xl font-bold text-cyan-400 mb-1">VOYAGE: {activeRoute.name}</h2>
                            <div className="text-xs text-gray-400 mb-4">IMO: 945678 • TANKER • ACTIVE</div>

                            <div className="grid grid-cols-2 gap-4 mb-4">
                                <div>
                                    <div className="text-gray-500 text-xs flex items-center gap-1"><Wind size={12} /> WIND</div>
                                    <div className="text-xl">{telemetry.wind_speed} kn</div>
                                </div>
                                <div>
                                    <div className="text-gray-500 text-xs flex items-center gap-1"><Activity size={12} /> WAVE</div>
                                    <div className="text-xl">{telemetry.wave_height} m</div>
                                </div>
                            </div>
                        </div>

                        {/* ALERTS */}
                        <div className="w-80 space-y-2">
                            {telemetry.alerts.map((alert, i) => (
                                <div key={i} className="bg-red-900/40 border border-red-500/50 p-3 rounded text-red-200 text-sm flex items-center gap-2 animate-pulse">
                                    <AlertTriangle size={16} />
                                    {alert}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* RIGHT: RISK & MONEY */}
                    <div className="flex flex-col gap-4 items-end animate-in slide-in-from-right duration-700">
                        {/* Risk Score */}
                        <div className="bg-black/60 backdrop-blur border-r-4 border-cyan-500 p-6 rounded-l-xl text-right">
                            <div className="text-gray-400 text-xs">REAL-TIME RISK INDEX</div>
                            <div className={`text-7xl font-bold ${telemetry.risk_score > 75 ? 'text-red-500 drop-shadow-[0_0_10px_rgba(220,38,38,0.8)]' : 'text-green-500'}`}>
                                {telemetry.risk_score}
                            </div>
                        </div>

                        {/* Money Ticker */}
                        <div className="bg-black/60 backdrop-blur border border-white/10 p-6 rounded-xl text-right">
                            <div className="text-gray-400 text-xs flex items-center justify-end gap-1">
                                <DollarSign size={12} /> DYNAMIC PREMIUM
                            </div>
                            <div className={`text-4xl font-bold ${telemetry.risk_score > 75 ? 'text-red-400' : 'text-green-400'}`}>
                                ${telemetry.premium.toLocaleString()}
                            </div>
                        </div>

                        {/* GHOST WARNING OVERLAY */}
                        {telemetry.is_ghost && (
                            <div className="mt-10 bg-red-600 text-black font-bold p-4 text-2xl tracking-widest animate-bounce flex items-center gap-4">
                                <EyeOff size={32} />
                                AIS SIGNAL LOST
                            </div>
                        )}
                    </div>

                </div>
            ) : (
                /* INSTRUCTION OVERLAY */
                <div className="absolute top-10 left-0 w-full text-center pointer-events-none">
                    <h1 className="text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-white tracking-[0.5em]">GLOBAL RISK MAP</h1>
                    <p className="text-cyan-500/60 mt-2">SELECT A VOYAGE ROUTE TO INITIALIZE SIMULATION</p>
                </div>
            )}
        </div>
    );
};

export default ThreeDashboard;
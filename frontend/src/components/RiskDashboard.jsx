import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, TrendingUp, Ship, Activity, DollarSign, Wind, Map, Shield } from 'lucide-react';

import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
});

const MapUpdater = ({ center }) => {
    const map = useMap();
    useEffect(() => {
        map.setView(center, map.getZoom(), { animate: true });
    }, [center, map]);
    return null;
};

// Animated Number Component
const AnimatedNumber = ({ value, prefix = "", suffix = "" }) => {
    return (
        <motion.span
            key={value}
            initial={{ y: 20, opacity: 0, filter: "blur(5px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            exit={{ y: -20, opacity: 0, filter: "blur(5px)" }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className="inline-block"
        >
            {prefix}{value}{suffix}
        </motion.span>
    );
};

const RiskDashboard = () => {
    const [data, setData] = useState({
        lat: 29.0,
        lon: -94.0,
        risk: 10,
        premium: 45000,
        alert: "Normal",
        speed: 12.0,
        wave: 1.5
    });

    const [isConnected, setIsConnected] = useState(false);

    useEffect(() => {
        const ws = new WebSocket("ws://localhost:8000/ws/simulation");

        ws.onopen = () => setIsConnected(true);
        ws.onclose = () => setIsConnected(false);

        ws.onmessage = (event) => {
            const parsed = JSON.parse(event.data);
            setData(parsed);
        };

        return () => ws.close();
    }, []);

    const getRiskColor = (risk) => {
        if (risk >= 80) return "text-red-500 shadow-red-500";
        if (risk >= 40) return "text-yellow-400 shadow-yellow-400";
        return "text-cyan-400 shadow-cyan-400";
    };

    const getRiskBg = (risk) => {
        if (risk >= 80) return "from-red-900/40 to-black border-red-500/50 shadow-[0_0_30px_rgba(239,68,68,0.2)]";
        if (risk >= 40) return "from-yellow-900/40 to-black border-yellow-400/50 shadow-[0_0_30px_rgba(250,204,21,0.2)]";
        return "from-cyan-900/30 to-black border-cyan-500/30 shadow-[0_0_30px_rgba(6,182,212,0.15)]";
    };

    return (
        <div className="min-h-screen bg-[#020202] text-white p-6 font-mono relative overflow-hidden selection:bg-cyan-900">
            {/* Visual Noise & Gradients */}
            <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.15] mix-blend-overlay pointer-events-none z-0"></div>
            <motion.div
                className={`absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] ${getRiskBg(data.risk).split(' ')[0]} via-transparent to-transparent opacity-20 transition-colors duration-1000 z-0 pointer-events-none`}
            />

            <header className="flex justify-between items-center mb-8 relative z-10 border-b border-white/5 pb-6">
                <motion.div
                    initial={{ x: -50, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{ duration: 0.8 }}
                    className="flex items-center gap-4"
                >
                    <div className="p-3 bg-white/5 rounded-xl border border-white/10 hidden md:block">
                        <Shield className="w-8 h-8 text-cyan-400" />
                    </div>
                    <div>
                        <h1 className="text-3xl md:text-4xl font-bold tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-blue-500 to-cyan-700">
                            AEGIS COMMAND
                        </h1>
                        <p className="text-xs text-cyan-200/50 tracking-widest mt-1">VOYAGE: VSS AEGIS // SECTOR ALPHA</p>
                    </div>
                </motion.div>

                <motion.div
                    initial={{ x: 50, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{ duration: 0.8 }}
                    className="flex flex-col items-end gap-2"
                >
                    <div className="flex items-center gap-3 bg-white/5 backdrop-blur-md px-4 py-2 border border-white/10 rounded-lg shadow-lg">
                        <div className="relative">
                            <div className={`absolute -inset-1 rounded-full blur-sm ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
                            <div className={`relative w-2 h-2 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-500'}`}></div>
                        </div>
                        <span className="text-sm font-bold tracking-widest">{isConnected ? 'SAT-LINK ACTIVE' : 'NO SIGNAL'}</span>
                    </div>
                    <span className="text-[10px] text-gray-500 tracking-[0.2em]">{new Date().toISOString()}</span>
                </motion.div>
            </header>

            <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-3 xl:grid-cols-4 gap-6 relative z-10 max-w-[1800px] mx-auto"
            >
                {/* Left Panel - Map */}
                <div className="lg:col-span-2 xl:col-span-3 h-[650px] rounded-2xl border border-white/10 overflow-hidden relative group shadow-2xl bg-[#050505]">
                    {/* Animated Map Overlay Corner */}
                    <motion.div
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}
                        className="absolute top-4 left-4 z-[400] bg-black/60 backdrop-blur-lg px-4 py-3 border border-cyan-500/30 rounded-xl shadow-[0_4px_30px_rgba(0,0,0,0.5)] flex flex-col gap-1"
                    >
                        <span className="text-[10px] text-cyan-500/70 tracking-widest mb-1 flex items-center gap-2"><Map className="w-3 h-3" /> GPS TELEMETRY</span>
                        <div className="text-sm text-cyan-300 font-bold">LAT: <AnimatedNumber value={data.lat.toFixed(4)} /></div>
                        <div className="text-sm text-cyan-300 font-bold">LON: <AnimatedNumber value={data.lon.toFixed(4)} /></div>
                    </motion.div>

                    {/* Scan line effect over map */}
                    <motion.div
                        className="absolute inset-0 z-[399] pointer-events-none bg-gradient-to-b from-cyan-400/5 via-transparent to-transparent"
                        animate={{ top: ['-100%', '100%'] }}
                        transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
                        style={{ height: '30%' }}
                    />

                    <MapContainer
                        center={[data.lat, data.lon]}
                        zoom={6}
                        style={{ height: "100%", width: "100%", background: "#060606" }}
                        zoomControl={false}
                    >
                        <TileLayer
                            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                            attribution='&copy; CARTO'
                        />
                        <Marker position={[data.lat, data.lon]}>
                            <Popup className="font-mono text-sm bg-black/80 text-white backdrop-blur-md border border-cyan-500/30">
                                <div className="p-2">
                                    <strong className="text-cyan-400 block mb-1">VSS AEGIS</strong>
                                    SPD: {data.speed.toFixed(1)} kn<br />
                                    WAVE: {data.wave.toFixed(1)} m
                                </div>
                            </Popup>
                        </Marker>
                        <MapUpdater center={[data.lat, data.lon]} />
                    </MapContainer>
                </div>

                {/* Right Panel - Telemetry */}
                <div className="flex flex-col gap-6 xl:col-span-1">

                    {/* Primary Alert Widget */}
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={data.alert}
                            initial={{ scale: 0.9, opacity: 0, rotateX: 90 }}
                            animate={{ scale: 1, opacity: 1, rotateX: 0 }}
                            exit={{ scale: 0.9, opacity: 0, rotateX: -90 }}
                            transition={{ type: "spring", stiffness: 200, damping: 15 }}
                            className={`p-6 rounded-2xl border bg-gradient-to-br backdrop-blur-xl transition-all duration-700 flex flex-col justify-center relative overflow-hidden ${getRiskBg(data.risk)}`}
                        >
                            {data.risk >= 80 && (
                                <motion.div
                                    className="absolute inset-0 bg-red-500/10 z-0 pointer-events-none"
                                    animate={{ opacity: [0, 1, 0] }}
                                    transition={{ repeat: Infinity, duration: 1 }}
                                />
                            )}

                            <div className="flex justify-between items-start mb-4 relative z-10">
                                <h3 className="text-[10px] tracking-[0.3em] text-white/50">SYSTEM STATUS</h3>
                                <motion.div animate={{ rotate: data.risk >= 80 ? [0, -10, 10, -10, 10, 0] : 0 }} transition={{ repeat: Infinity, duration: 2 }}>
                                    <AlertTriangle className={`w-6 h-6 ${getRiskColor(data.risk)} drop-shadow-lg`} />
                                </motion.div>
                            </div>
                            <div className={`text-2xl md:text-3xl font-black mb-2 relative z-10 tracking-tight ${getRiskColor(data.risk)}`}>
                                {data.alert}
                            </div>
                        </motion.div>
                    </AnimatePresence>

                    {/* Threat Level */}
                    <motion.div
                        whileHover={{ scale: 1.02 }}
                        className="bg-black/40 border border-white/5 p-6 rounded-2xl backdrop-blur-xl flex-1 flex flex-col justify-center shadow-lg group hover:border-white/10 transition-all"
                    >
                        <h3 className="text-[10px] tracking-[0.3em] text-gray-400 mb-6 flex items-center gap-3">
                            <Activity className="w-4 h-4 group-hover:text-cyan-400 transition-colors" /> THREAT LEVEL
                        </h3>
                        <div className="flex items-end gap-3 mb-6">
                            <span className={`text-7xl font-black tracking-tighter ${getRiskColor(data.risk)} drop-shadow-xl min-w-[100px] inline-block`}>
                                <AnimatedNumber value={data.risk} />
                            </span>
                            <span className="text-xl text-white/30 font-medium mb-2">/100</span>
                        </div>

                        <div className="w-full bg-white/5 h-3 rounded-full overflow-hidden border border-white/5 relative">
                            {/* Grid markers inside bar */}
                            <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAiIGhlaWdodD0iMTAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTE5IDB2MTBIMTBWMHoiIGZpbGw9InJnYmEoMjU1LDI1NSwyNTUsMC4xKSIgZmlsbC1ydWxlPSJldmVub2RkIi8+PC9zdmc+')] opacity-20 z-10"></div>
                            <motion.div
                                className="h-full relative z-0"
                                initial={{ width: 0 }}
                                animate={{
                                    width: `${data.risk}%`,
                                    backgroundColor: data.risk >= 80 ? '#ef4444' : data.risk >= 40 ? '#facc15' : '#22d3ee',
                                    boxShadow: `0 0 20px ${data.risk >= 80 ? '#ef4444' : data.risk >= 40 ? '#facc15' : '#22d3ee'}`
                                }}
                                transition={{ type: "spring", stiffness: 50, damping: 15 }}
                            />
                        </div>
                    </motion.div>

                    {/* Financial Widget */}
                    <motion.div
                        whileHover={{ scale: 1.02 }}
                        className="bg-black/40 border border-white/5 p-6 rounded-2xl backdrop-blur-xl flex-1 flex flex-col justify-center shadow-lg hover:border-white/10 transition-all relative overflow-hidden"
                    >
                        {/* Shimmer effect */}
                        <motion.div
                            className="absolute top-0 -inset-full h-full w-1/2 z-0 block transform -skew-x-12 bg-gradient-to-r from-transparent to-white opacity-5"
                            animate={{ left: ['-100%', '200%'] }}
                            transition={{ repeat: Infinity, duration: 3, ease: "easeInOut", repeatDelay: 5 }}
                        />

                        <h3 className="text-[10px] tracking-[0.3em] text-gray-400 mb-4 flex items-center gap-3 relative z-10">
                            <DollarSign className="w-4 h-4 text-green-400/70" /> LIVE PREMIUM
                        </h3>
                        <div className="text-4xl md:text-5xl font-black text-green-400 font-mono tracking-tighter relative z-10 min-h-[60px] drop-shadow-[0_0_15px_rgba(74,222,128,0.3)]">
                            <AnimatedNumber value={data.premium} prefix="$" />
                        </div>
                    </motion.div>

                    {/* Telemetry Grid */}
                    <div className="grid grid-cols-2 gap-4 flex-1">
                        <motion.div whileHover={{ scale: 1.05 }} className="bg-black/40 border border-white/5 p-5 rounded-2xl backdrop-blur-xl flex flex-col justify-between hover:border-cyan-500/30 transition-all group overflow-hidden relative">
                            <div className="absolute -right-4 -top-4 opacity-5 group-hover:opacity-10 transition-opacity"><Ship className="w-20 h-20" /></div>
                            <span className="text-[10px] tracking-[0.2em] text-gray-500 flex items-center gap-2 relative z-10">
                                <Ship className="w-3 h-3 group-hover:text-cyan-400 transition-colors" /> SOG
                            </span>
                            <div className="text-3xl font-bold text-white relative z-10 mt-2">
                                <AnimatedNumber value={data.speed.toFixed(1)} /> <span className="text-sm text-gray-500 font-normal">kn</span>
                            </div>
                        </motion.div>
                        <motion.div whileHover={{ scale: 1.05 }} className="bg-black/40 border border-white/5 p-5 rounded-2xl backdrop-blur-xl flex flex-col justify-between hover:border-blue-500/30 transition-all group overflow-hidden relative">
                            <div className="absolute -right-4 -top-4 opacity-5 group-hover:opacity-10 transition-opacity"><Wind className="w-20 h-20" /></div>
                            <span className="text-[10px] tracking-[0.2em] text-gray-500 flex items-center gap-2 relative z-10">
                                <Wind className="w-3 h-3 group-hover:text-blue-400 transition-colors" /> WAVE
                            </span>
                            <div className="text-3xl font-bold text-white relative z-10 mt-2">
                                <AnimatedNumber value={data.wave.toFixed(1)} /> <span className="text-sm text-gray-500 font-normal">m</span>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </motion.div>

            {/* Grid background base */}
            <div className="absolute bottom-0 left-0 w-full h-[30%] bg-gradient-to-t from-cyan-900/10 to-transparent pointer-events-none z-0"></div>
        </div>
    );
};

export default RiskDashboard;

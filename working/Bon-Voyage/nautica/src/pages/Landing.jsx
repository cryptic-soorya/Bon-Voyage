import { motion } from 'framer-motion';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sphere } from '@react-three/drei';
import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ship } from 'lucide-react';

function WireframeGlobe() {
    const globeRef = useRef();
    useFrame(() => (globeRef.current.rotation.y += 0.002));
    return (
        <Sphere ref={globeRef} args={[2, 32, 32]} scale={2.5}>
            <meshBasicMaterial color="#00f0ff" wireframe transparent opacity={0.15} />
        </Sphere>
    );
}

export default function Landing() {
    const navigate = useNavigate();

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative w-full h-full flex flex-col items-center justify-center">

            {/* 3D Background */}
            <div className="absolute inset-0 z-0">
                <Canvas camera={{ position: [0, 0, 5] }}>
                    <WireframeGlobe />
                </Canvas>
            </div>

            <div className="z-10 text-center flex flex-col items-center">
                {/* Animated Title */}
                <div className="flex items-center text-7xl md:text-9xl font-black tracking-widest text-white mb-4">
                    {"NA".split('').map((char, i) => (
                        <motion.span key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}>{char}</motion.span>
                    ))}

                    {/* The Special 'U' */}
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="relative inline-flex items-end justify-center w-24 h-24 md:w-32 md:h-32 mx-2 border-b-8 border-l-8 border-r-8 border-white rounded-b-3xl overflow-hidden">
                        {/* Small blue waves inside U */}
                        <motion.div animate={{ y: [10, -5, 10] }} transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }} className="absolute bottom-0 w-full h-1/2 bg-nautica-cyan/40 rounded-b-xl backdrop-blur-sm" />
                        {/* Ship floating inside */}
                        <motion.div animate={{ y: [-2, 2, -2], rotate: [-2, 2, -2] }} transition={{ repeat: Infinity, duration: 2 }} className="absolute bottom-4 text-white z-10">
                            <Ship size={32} />
                        </motion.div>
                    </motion.div>

                    {"TICA".split('').map((char, i) => (
                        <motion.span key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + (i * 0.1) }}>{char}</motion.span>
                    ))}
                </div>

                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="text-nautica-cyan font-mono text-xl md:text-2xl mb-12 tracking-widest">
                    NAVIGATE THE UNKNOWN.
                </motion.p>

                {/* Value Props */}
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.5 }} className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mb-12 px-6">
                    <div className="glass-panel p-6 rounded-xl text-left border-t-2 border-t-nautica-cyan">
                        <h3 className="text-white font-bold mb-2">Dynamic Underwriting</h3>
                        <p className="text-gray-400 text-sm">Premiums that adapt to storms, war zones, and dark fleets in real-time.</p>
                    </div>
                    <div className="glass-panel p-6 rounded-xl text-left border-t-2 border-t-nautica-red">
                        <h3 className="text-white font-bold mb-2">Ghost Ship Detection</h3>
                        <p className="text-gray-400 text-sm">Identify AIS signal gaps and sanction evasion instantly.</p>
                    </div>
                    <div className="glass-panel p-6 rounded-xl text-left border-t-2 border-t-white">
                        <h3 className="text-white font-bold mb-2">Global Compliance</h3>
                        <p className="text-gray-400 text-sm">Live geopolitical geofencing for the Red Sea & Black Sea.</p>
                    </div>
                </motion.div>

                {/* CTA */}
                <motion.button
                    initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 2, type: "spring" }}
                    whileHover={{ scale: 1.05, boxShadow: "0px 0px 20px 0px rgba(0,240,255,0.5)" }}
                    onClick={() => navigate('/control')}
                    className="px-8 py-4 bg-transparent border border-nautica-cyan text-nautica-cyan font-mono font-bold text-lg rounded hover:bg-nautica-cyan hover:text-black transition-all duration-300">
                    INITIALIZE SYSTEM &gt;_
                </motion.button>
            </div>

            {/* Footer Status */}
            <div className="absolute bottom-4 left-6 font-mono text-xs text-gray-500 flex items-center gap-4">
                <span className="flex items-center gap-2"><div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" /> System Status: ONLINE</span>
                <span>// Latency: 12ms</span>
                <span>// Model: ISOLATION_FOREST_V4</span>
            </div>
        </motion.div>
    );
}
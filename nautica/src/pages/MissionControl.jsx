import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Activity, Navigation } from 'lucide-react';

export default function MissionControl() {
    const navigate = useNavigate();
    const [calculating, setCalculating] = useState(false);
    const [basePrice, setBasePrice] = useState(0);
    const [route, setRoute] = useState("Gulf of Mexico (Hurricane Risk)");

    const handleCalculate = () => {
        setCalculating(true);
        setBasePrice(0);
        // Fake loading delay
        setTimeout(() => {
            setCalculating(false);
            // Animate price counter
            let start = 0;
            const target = route.includes('Red Sea') ? 85000 : 45000;
            const interval = setInterval(() => {
                start += 1500;
                if (start >= target) {
                    setBasePrice(target);
                    clearInterval(interval);
                } else {
                    setBasePrice(start);
                }
            }, 30);
        }, 2000);
    };

    return (
        <motion.div initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25 }} className="w-full h-full flex">

            {/* Left Panel: Controls */}
            <div className="w-1/3 min-w-[400px] h-full glass-panel p-10 flex flex-col justify-center z-10 border-r border-nautica-cyan/30">
                <h2 className="text-3xl font-mono text-white mb-2 flex items-center gap-3"><Activity className="text-nautica-cyan" /> Mission Control</h2>
                <p className="text-gray-400 text-sm mb-10">Define voyage parameters for real-time risk underwriting.</p>

                <label className="text-nautica-cyan font-mono text-sm mb-2">VESSEL SELECTOR</label>
                <select className="bg-nautica-800 text-white p-3 rounded border border-gray-700 mb-6 font-mono focus:border-nautica-cyan outline-none">
                    <option>Poseidon Glory (Tanker)</option>
                    <option>Evergreen Ace (Container)</option>
                    <option>Sea Spirit (Bulk Carrier)</option>
                </select>

                <label className="text-nautica-cyan font-mono text-sm mb-2">ROUTE SELECTOR</label>
                <select value={route} onChange={(e) => setRoute(e.target.value)} className="bg-nautica-800 text-white p-3 rounded border border-gray-700 mb-6 font-mono focus:border-nautica-cyan outline-none">
                    <option>Gulf of Mexico (Hurricane Risk)</option>
                    <option>Red Sea Transit (War Risk)</option>
                    <option>Trans-Pacific (Low Risk)</option>
                </select>

                <label className="text-nautica-cyan font-mono text-sm mb-2">CARGO VALUE ($10M - $500M)</label>
                <input type="range" min="10" max="500" defaultValue="150" className="mb-10 accent-nautica-cyan" />

                {!basePrice && !calculating && (
                    <button onClick={handleCalculate} className="bg-white text-black font-bold py-4 rounded hover:bg-nautica-cyan transition-colors">
                        CALCULATE QUOTE
                    </button>
                )}

                {calculating && (
                    <div className="text-center font-mono text-nautica-cyan animate-pulse">
                        ANALYZING HISTORICAL DATA...
                    </div>
                )}

                {basePrice > 0 && !calculating && (
                    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="mt-4">
                        <div className="text-gray-400 text-sm font-mono mb-1">BASE PREMIUM</div>
                        <div className="text-5xl font-bold font-mono text-white mb-2">${basePrice.toLocaleString()}</div>
                        <div className="text-nautica-red text-xs mb-6 flex items-center gap-1"><ShieldAlert size={14} /> ⚠️ Subject to Real-Time Adjustments.</div>
                        <button onClick={() => navigate('/world', { state: { route, basePrice } })} className="w-full bg-nautica-cyan text-black font-bold py-4 rounded hover:bg-white transition-colors flex justify-center items-center gap-2">
                            <Navigation size={18} /> LAUNCH LIVE MONITORING
                        </button>
                    </motion.div>
                )}
            </div>

            {/* Right Panel: Stylized Map Map placeholder */}
            <div className="flex-1 h-full relative overflow-hidden flex items-center justify-center">
                <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'url("https://upload.wikimedia.org/wikipedia/commons/8/80/World_map_-_low_resolution.svg")', backgroundSize: 'cover', backgroundPosition: 'center', filter: 'invert(1)' }}></div>
                <div className="z-10 text-center font-mono text-nautica-cyan/50 text-2xl tracking-[1em]">AWAITING TELEMETRY</div>
            </div>
        </motion.div>
    );
}
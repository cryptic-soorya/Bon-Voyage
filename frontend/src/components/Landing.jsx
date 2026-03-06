import React from 'react';
import { motion, useAnimation } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Anchor, ShieldAlert, Zap, Compass, Navigation } from 'lucide-react';

const containerVariants = {
    hidden: { opacity: 0 },
    show: {
        opacity: 1,
        transition: { staggerChildren: 0.2, delayChildren: 0.5 }
    }
};

const itemVariants = {
    hidden: { opacity: 0, y: 50, scale: 0.9 },
    show: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { type: "spring", stiffness: 100, damping: 12 }
    }
};

const pulseVariants = {
    animate: {
        scale: [1, 1.2, 1],
        opacity: [0.5, 1, 0.5],
        transition: { repeat: Infinity, duration: 2, ease: "easeInOut" }
    }
};

const Landing = () => {
    const navigate = useNavigate();

    const scenarios = [
        {
            id: 1,
            title: "GULF OF MEXICO",
            sub: "Hurricane Idalia Evasion",
            risk: "WEATHER: CRITICAL",
            icon: <Zap className="w-10 h-10 text-yellow-400 group-hover:drop-shadow-[0_0_15px_rgba(250,204,21,0.8)] transition-all duration-500" />,
            color: "from-yellow-500/20 to-transparent",
            borderColor: "hover:border-yellow-400/50"
        },
        {
            id: 2,
            title: "RED SEA CORRIDOR",
            sub: "Geopolitical Conflict Zone",
            risk: "WAR RISK: HIGH",
            icon: <ShieldAlert className="w-10 h-10 text-red-500 group-hover:drop-shadow-[0_0_15px_rgba(239,68,68,0.8)] transition-all duration-500" />,
            color: "from-red-600/20 to-transparent",
            borderColor: "hover:border-red-500/50"
        },
        {
            id: 3,
            title: "ATLANTIC TRANSIT",
            sub: "Dark Fleet / Sanctions",
            risk: "COMPLIANCE: UNKNOWN",
            icon: <Anchor className="w-10 h-10 text-blue-400 group-hover:drop-shadow-[0_0_15px_rgba(96,165,250,0.8)] transition-all duration-500" />,
            color: "from-blue-600/20 to-transparent",
            borderColor: "hover:border-blue-400/50"
        },
    ];

    return (
        <div className="min-h-screen bg-[#020202] text-white flex flex-col items-center justify-center relative overflow-hidden font-mono selection:bg-cyan-900">

            {/* Dynamic Background */}
            <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
                <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 150, ease: "linear" }}
                    className="absolute -top-[50%] -left-[50%] w-[200%] h-[200%] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cyan-900/10 via-[#020202] to-[#020202] opacity-60"
                />
                <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-10 mix-blend-overlay"></div>

                {/* Scanner line */}
                <motion.div
                    animate={{ top: ['-10%', '110%'] }}
                    transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
                    className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-cyan-500/30 to-transparent shadow-[0_0_15px_rgba(6,182,212,0.3)] z-0"
                />
            </div>

            <motion.div
                initial={{ opacity: 0, scale: 0.8, filter: "blur(10px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                transition={{ duration: 1.5, ease: "easeOut" }}
                className="z-10 text-center mb-16 relative"
            >
                <div className="flex justify-center mb-6 relative">
                    <motion.div variants={pulseVariants} animate="animate" className="absolute w-24 h-24 bg-cyan-500/20 rounded-full blur-xl"></motion.div>
                    <Navigation className="w-16 h-16 text-cyan-400 relative z-10" />
                </div>

                <h1 className="text-7xl md:text-8xl font-black tracking-tighter mb-4 text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-blue-500 to-purple-600 drop-shadow-[0_0_20px_rgba(34,211,238,0.3)]">
                    AEGIS MARINE
                </h1>

                <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "100%" }}
                    transition={{ delay: 1, duration: 1 }}
                    className="h-[1px] bg-gradient-to-r from-transparent via-cyan-500 to-transparent mx-auto mb-6 max-w-lg"
                />

                <p className="text-xl md:text-2xl text-cyan-100/70 tracking-[0.5em] font-light">REAL-TIME RISK INTELLIGENCE</p>
            </motion.div>

            <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="show"
                className="grid grid-cols-1 md:grid-cols-3 gap-8 z-10 max-w-7xl w-full px-8"
            >
                {scenarios.map((item, i) => (
                    <motion.div
                        key={item.id}
                        variants={itemVariants}
                        whileHover={{ y: -10, scale: 1.02 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => navigate('/dashboard')}
                        className={`cursor-pointer bg-black/40 backdrop-blur-xl border border-white/5 p-8 rounded-2xl hover:bg-white/5 transition-all duration-500 group relative overflow-hidden ${item.borderColor} shadow-lg hover:shadow-cyan-500/20`}
                    >
                        {/* Hover Gradient Background */}
                        <div className={`absolute inset-0 bg-gradient-to-br ${item.color} opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none`}></div>

                        <div className="relative z-10">
                            <motion.div
                                className="mb-6 flex justify-between items-start"
                            >
                                <div className="p-3 bg-white/5 rounded-xl border border-white/10 group-hover:border-white/20 transition-colors">
                                    {item.icon}
                                </div>
                                <Compass className="w-5 h-5 text-gray-600 group-hover:text-white/40 transition-colors animate-[spin_10s_linear_infinite]" />
                            </motion.div>

                            <h2 className="text-2xl font-bold mb-2 group-hover:text-white transition-colors tracking-tight">{item.title}</h2>
                            <p className="text-gray-400 mb-6 font-sans text-sm">{item.sub}</p>

                            <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
                                <div className="text-xs font-bold tracking-widest text-white/70">
                                    {item.risk}
                                </div>
                            </div>
                        </div>
                    </motion.div>
                ))}
            </motion.div>

            <motion.div
                animate={{ opacity: [0.3, 0.8, 0.3] }}
                transition={{ repeat: Infinity, duration: 3 }}
                className="absolute bottom-10 z-10 flex flex-col items-center gap-2"
            >
                <div className="text-[10px] tracking-[0.3em] text-cyan-500/60">SYSTEM STATUS: INITIALIZED // WAITING FOR ENGAGEMENT</div>
            </motion.div>

            {/* Corner Accents */}
            <div className="absolute top-0 left-0 w-32 h-32 border-l border-t border-cyan-500/30 m-6 pointer-events-none opacity-50"></div>
            <div className="absolute top-0 right-0 w-32 h-32 border-r border-t border-cyan-500/30 m-6 pointer-events-none opacity-50"></div>
            <div className="absolute bottom-0 left-0 w-32 h-32 border-l border-b border-cyan-500/30 m-6 pointer-events-none opacity-50"></div>
            <div className="absolute bottom-0 right-0 w-32 h-32 border-r border-b border-cyan-500/30 m-6 pointer-events-none opacity-50"></div>
        </div>
    );
};

export default Landing;
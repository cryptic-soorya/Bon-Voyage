"use client";

import { useEffect, useRef, useState } from "react";
import { useScroll, useTransform, motion } from "framer-motion";

const FRAME_COUNT = 120;

export default function ShipScroll() {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [images, setImages] = useState<HTMLImageElement[]>([]);
    const [loaded, setLoaded] = useState(false);

    // Scroll bindings
    const { scrollYProgress } = useScroll({
        target: containerRef,
        offset: ["start start", "end end"]
    });

    // Map 0-1 to 1-120
    const frameIndex = useTransform(scrollYProgress, [0, 1], [1, FRAME_COUNT]);

    useEffect(() => {
        let loadedCount = 0;
        const loadedImages: HTMLImageElement[] = [];

        for (let i = 1; i <= FRAME_COUNT; i++) {
            const img = new Image();
            const num = i.toString().padStart(3, "0");
            img.src = `/ship-sequence/frame_${num}.webp`;
            img.onload = () => {
                loadedCount++;
                if (loadedCount === FRAME_COUNT) {
                    setImages(loadedImages);
                    setLoaded(true);
                }
            };
            // Error fallback in case the local FS mock is missing some images
            img.onerror = () => {
                loadedCount++;
                if (loadedCount === FRAME_COUNT) {
                    setImages(loadedImages);
                    setLoaded(true);
                }
            };
            loadedImages[i - 1] = img;
        }
    }, []);

    const drawScaledImage = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) => {
        if (!img.complete || img.naturalWidth === 0) return; // Ignore broken images
        const scale = Math.max(w / img.width, h / img.height);
        const x = (w / 2) - (img.width / 2) * scale;
        const y = (h / 2) - (img.height / 2) * scale;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
    };

    useEffect(() => {
        if (!loaded || !canvasRef.current || images.length === 0) return;

        const context = canvasRef.current.getContext("2d");
        if (!context) return;

        // Size Canvas correctly
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;

        // Draw initial frame
        const img = images[0];
        if (img) {
            drawScaledImage(context, img, canvasRef.current.width, canvasRef.current.height);
        }

        // Subscribe to frame changes tightly on the Framer Motion animation loop
        const unsubscribe = frameIndex.on("change", (latest) => {
            // Ensure idx strictly stays between 0 and 119
            let idx = Math.floor(latest) - 1;
            if (idx < 0) idx = 0;
            if (idx >= FRAME_COUNT) idx = FRAME_COUNT - 1;

            const currentImg = images[idx];
            if (currentImg && canvasRef.current) {
                drawScaledImage(context, currentImg, canvasRef.current.width, canvasRef.current.height);
            }
        });

        const handleResize = () => {
            if (canvasRef.current) {
                canvasRef.current.width = window.innerWidth;
                canvasRef.current.height = window.innerHeight;
                const idx = Math.floor(frameIndex.get()) - 1;
                if (images[idx >= 0 ? idx : 0]) {
                    drawScaledImage(context, images[idx >= 0 ? idx : 0], window.innerWidth, window.innerHeight);
                }
            }
        };

        window.addEventListener("resize", handleResize);
        return () => {
            unsubscribe();
            window.removeEventListener("resize", handleResize);
        };
    }, [loaded, frameIndex, images]);

    // --- Overlay Opacity Transitions ---
    const o1 = useTransform(scrollYProgress, [0, 0.1, 0.2], [1, 1, 0]);      // 0%: Title
    const o2 = useTransform(scrollYProgress, [0.2, 0.3, 0.45], [0, 1, 0]);   // 30%: Risk
    const y2 = useTransform(scrollYProgress, [0.2, 0.3, 0.45], [50, 0, -50]);
    const o3 = useTransform(scrollYProgress, [0.45, 0.6, 0.75], [0, 1, 0]);  // 60%: Routing
    const y3 = useTransform(scrollYProgress, [0.45, 0.6, 0.75], [50, 0, -50]);
    const o4 = useTransform(scrollYProgress, [0.8, 0.9, 1], [0, 1, 1]);      // 90%: CTA
    const s4 = useTransform(scrollYProgress, [0.8, 0.9, 1], [0.8, 1, 1]);

    return (
        <div ref={containerRef} className="relative w-full h-[400vh] bg-[#050505]">
            <div className="sticky top-0 w-full h-screen overflow-hidden">

                {/* Loading State Spinner */}
                {!loaded && (
                    <div className="absolute inset-0 flex items-center justify-center z-50 bg-[#050505]">
                        <motion.div
                            animate={{ opacity: [0.5, 1, 0.5] }}
                            transition={{ repeat: Infinity, duration: 1.5 }}
                            className="text-white/60 font-mono tracking-widest text-sm"
                        >
                            CALIBRATING GEOSPATIAL ENGINE...
                        </motion.div>
                    </div>
                )}

                {/* 60% opacity overlay applied directly to canvas so the bright sequence fades perfectly into dark mode */}
                <canvas ref={canvasRef} className="absolute inset-0 z-0 opacity-60" />

                {/* Grain Overlay for premium cinematic feel */}
                <div className="absolute inset-0 z-0 pointer-events-none mix-blend-overlay opacity-20 bg-[url('https://grainy-gradients.vercel.app/noise.svg')]"></div>

                {/* Text Overlays */}
                <div className="absolute inset-0 pointer-events-none z-10 font-sans">

                    {/* 0% Overlay */}
                    <motion.div
                        style={{ opacity: o1 }}
                        className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
                    >
                        <h1 className="text-5xl md:text-7xl font-bold tracking-tighter text-white/90 mb-4 text-center drop-shadow-[0_0_15px_rgba(0,0,0,0.5)]">
                            Aegis-Marine.
                        </h1>
                        <p className="text-xl md:text-2xl text-white/60 font-light tracking-wide">
                            Voyage Intelligence.
                        </p>
                    </motion.div>

                    {/* 30% Overlay */}
                    <motion.div
                        style={{ opacity: o2, y: y2 }}
                        className="absolute inset-0 flex flex-col justify-center px-10 md:px-24"
                    >
                        <div className="max-w-md">
                            <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-white/90 mb-4 drop-shadow-[0_0_10px_rgba(0,0,0,0.5)]">
                                Dynamic Risk Scoring.
                            </h2>
                            <p className="text-lg text-white/60 leading-relaxed font-light drop-shadow-md">
                                Real-time threat assessment mapping geopolitical tensions, severe weather, and maritime piracy zones to your fleet's exact coordinates.
                            </p>
                        </div>
                    </motion.div>

                    {/* 60% Overlay */}
                    <motion.div
                        style={{ opacity: o3, y: y3 }}
                        className="absolute inset-0 flex flex-col justify-center items-end px-10 md:px-24 text-right"
                    >
                        <div className="max-w-md">
                            <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-white/90 mb-4 drop-shadow-[0_0_10px_rgba(0,0,0,0.5)]">
                                Prescriptive Routing.
                            </h2>
                            <p className="text-lg text-white/60 leading-relaxed font-light drop-shadow-md">
                                Continuously optimizing fuel efficiency, ETA, and vessel safety through predictive modeling and live AIS data telemetry.
                            </p>
                        </div>
                    </motion.div>

                    {/* 90% Overlay */}
                    <motion.div
                        style={{ opacity: o4, scale: s4 }}
                        className="absolute inset-0 flex flex-col items-center justify-center"
                    >
                        <h2 className="text-5xl md:text-6xl font-bold tracking-tight text-white/90 mb-8 drop-shadow-[0_0_15px_rgba(0,0,0,0.5)]">
                            Navigate with Certainty.
                        </h2>
                        <div className="pointer-events-auto">
                            <button className="px-8 py-4 bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white/90 font-medium rounded-full transition-all duration-300 transform hover:scale-105">
                                Initialize Dashboard
                            </button>
                        </div>
                    </motion.div>

                </div>
            </div>
        </div>
    );
}

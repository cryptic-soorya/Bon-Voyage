import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

export default function CursorTrail() {
    const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

    useEffect(() => {
        const handleMouseMove = (e) => {
            setMousePos({ x: e.clientX, y: e.clientY });
        };
        window.addEventListener('mousemove', handleMouseMove);
        return () => window.removeEventListener('mousemove', handleMouseMove);
    }, []);

    return (
        <motion.div
            className="fixed top-0 left-0 w-8 h-8 rounded-full bg-nautica-cyan mix-blend-screen pointer-events-none z-[9999]"
            style={{ filter: 'blur(8px)' }}
            animate={{ x: mousePos.x - 16, y: mousePos.y - 16 }}
            transition={{ type: 'spring', mass: 0.1, stiffness: 100, damping: 10 }}
        />
    );
}
import { useEffect, useRef, useReducer } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';

function Ripple({ x, y, id, onDone }) {
    return (
        <motion.div
            key={id}
            className="fixed rounded-full border border-nautica-cyan pointer-events-none z-[9999]"
            style={{
                left: x,
                top: y,
                translateX: '-50%',
                translateY: '-50%',
                mixBlendMode: 'screen',
            }}
            initial={{ width: 0, height: 0, opacity: 0.8 }}
            animate={{ width: 80, height: 80, opacity: 0 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            onAnimationComplete={onDone}
        />
    );
}

export default function CursorTrail() {
    const cursorX = useMotionValue(-100);
    const cursorY = useMotionValue(-100);

    const springX = useSpring(cursorX, { stiffness: 400, damping: 30, mass: 0.1 });
    const springY = useSpring(cursorY, { stiffness: 400, damping: 30, mass: 0.1 });

    const ripplesState = useRef([]);
    const [, forceUpdate] = useReducer(x => x + 1, 0);

    useEffect(() => {
        let lastSpawn = 0;

        const handleMouseMove = (e) => {
            cursorX.set(e.clientX);
            cursorY.set(e.clientY);

            const now = Date.now();
            if (now - lastSpawn > 80) {
                lastSpawn = now;
                ripplesState.current = [
                    ...ripplesState.current,
                    { id: now, x: e.clientX, y: e.clientY },
                ];
                forceUpdate();
            }
        };

        window.addEventListener('mousemove', handleMouseMove);
        return () => window.removeEventListener('mousemove', handleMouseMove);
    }, []);

    const removeRipple = (id) => {
        ripplesState.current = ripplesState.current.filter(r => r.id !== id);
        forceUpdate();
    };

    return (
        <>
            <motion.div
                className="fixed top-0 left-0 w-4 h-4 rounded-full bg-nautica-cyan pointer-events-none z-[9999]"
                style={{
                    x: springX,
                    y: springY,
                    translateX: '-50%',
                    translateY: '-50%',
                    filter: 'blur(3px)',
                    mixBlendMode: 'screen',
                }}
            />

            {ripplesState.current.map(r => (
                <Ripple
                    key={r.id}
                    id={r.id}
                    x={r.x}
                    y={r.y}
                    onDone={() => removeRipple(r.id)}
                />
            ))}
        </>
    );
}

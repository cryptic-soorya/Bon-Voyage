import { useEffect, useRef } from 'react';

const WaterTrail = () => {
    const canvasRef = useRef(null);
    const trails = useRef([]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');

        const resize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };
        window.addEventListener('resize', resize);
        resize();

        const handleMouseMove = (e) => {
            trails.current.push({
                x: e.clientX,
                y: e.clientY,
                vx: (Math.random() - 0.5) * 2,
                vy: (Math.random() - 0.5) * 2,
                age: 0,
                maxAge: 50 + Math.random() * 50,
                size: Math.random() * 2 + 1
            });
        };
        window.addEventListener('mousemove', handleMouseMove);

        const animate = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            // Draw connections
            ctx.lineWidth = 0.5;
            for (let i = 0; i < trails.current.length; i++) {
                for (let j = i + 1; j < Math.min(i + 5, trails.current.length); j++) {
                    const dx = trails.current[i].x - trails.current[j].x;
                    const dy = trails.current[i].y - trails.current[j].y;
                    const dist = Math.sqrt(dx * dx + dy * dy);

                    if (dist < 100) {
                        const opacity = 1 - (dist / 100);
                        const fadeOut = 1 - (trails.current[i].age / trails.current[i].maxAge);
                        ctx.beginPath();
                        ctx.moveTo(trails.current[i].x, trails.current[i].y);
                        ctx.lineTo(trails.current[j].x, trails.current[j].y);
                        ctx.strokeStyle = `rgba(34, 211, 238, ${opacity * fadeOut * 0.5})`; // Cyan lines
                        ctx.stroke();
                    }
                }
            }

            // Draw dots and update
            trails.current.forEach((trail, index) => {
                trail.age++;
                trail.x += trail.vx;
                trail.y += trail.vy;

                const fadeOut = 1 - (trail.age / trail.maxAge);

                ctx.beginPath();
                ctx.arc(trail.x, trail.y, trail.size, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(6, 182, 212, ${fadeOut})`; // Cyan dots
                ctx.fill();

                // Outer glow
                ctx.beginPath();
                ctx.arc(trail.x, trail.y, trail.size * 3, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(6, 182, 212, ${fadeOut * 0.2})`;
                ctx.fill();

                if (trail.age > trail.maxAge) {
                    trails.current.splice(index, 1);
                }
            });
            requestAnimationFrame(animate);
        };
        animate();

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('resize', resize);
        };
    }, []);

    return <canvas ref={canvasRef} className="fixed top-0 left-0 pointer-events-none z-[100] transition-opacity duration-1000" />;
};

export default WaterTrail;
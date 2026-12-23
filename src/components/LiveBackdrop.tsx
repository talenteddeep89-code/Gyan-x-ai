import React, { useEffect, useRef, useState } from 'react';

const LIVE_SCENES = [
  { src: '/assets/bg/bg-5.jpg', alt: 'Quantum portal horizon' },
  { src: '/assets/bg/bg-1.jpg', alt: 'Quantum aurora horizon' },
  { src: '/assets/bg/bg-6.jpg', alt: 'Futuristic sky metropolis' },
  { src: '/assets/bg/bg-2.jpg', alt: 'Luminous cosmic nebula' },
  { src: '/assets/bg/bg-7.jpg', alt: 'Glowing crystal nexus' },
  { src: '/assets/bg/bg-3.jpg', alt: 'Bioluminescent twilight ocean' },
  { src: '/assets/bg/bg-8.jpg', alt: 'Deep-space warp horizon' },
  { src: '/assets/bg/bg-4.jpg', alt: 'Orbital sunrise horizon' },
];

const ROTATION_INTERVAL_MS = 60 * 1000; // Every 1 minute

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  color: 'cyan' | 'gold';
}

export const LiveBackdrop: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % LIVE_SCENES.length);
    }, ROTATION_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];

    const initSize = () => {
      const parent = canvas.parentElement;
      width = parent?.clientWidth || window.innerWidth;
      height = parent?.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = width < 640 ? 26 : 46;
      particles = Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.42,
        vy: (Math.random() - 0.5) * 0.36 - 0.08,
        r: Math.random() * 1.8 + 0.9,
        alpha: Math.random() * 0.5 + 0.25,
        color: idx % 4 === 0 ? 'gold' : 'cyan',
      }));
    };

    initSize();
    window.addEventListener('resize', initSize);

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);
      const isDark = document.documentElement.classList.contains('dark');

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;

        // Faint neural connections between nearby drifting nodes
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 15000) {
            const strength = (1 - distSq / 15000) * (isDark ? 0.18 : 0.1);
            ctx.strokeStyle =
              p.color === 'gold' && q.color === 'gold'
                ? `rgba(251, 191, 36, ${strength})`
                : `rgba(56, 189, 248, ${strength})`;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        const glowAlpha = isDark ? p.alpha : p.alpha * 0.65;
        ctx.fillStyle =
          p.color === 'gold'
            ? `rgba(251, 191, 36, ${glowAlpha})`
            : `rgba(56, 189, 248, ${glowAlpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      animId = window.requestAnimationFrame(drawFrame);
    };

    animId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', initSize);
    };
  }, []);

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
      aria-hidden="true"
    >
      {LIVE_SCENES.map((scene, idx) => {
        const isActive = idx === activeIndex;
        const driftVariant = idx % 3;
        return (
          <img
            key={scene.src}
            src={scene.src}
            alt=""
            loading={idx < 2 ? 'eager' : 'lazy'}
            decoding="async"
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[2200ms] ease-in-out live-backdrop-drift-${driftVariant} ${
              isActive
                ? 'opacity-[0.24] dark:opacity-[0.38]'
                : 'opacity-0'
            }`}
          />
        );
      })}

      {/* Dark/Light atmospheric vignette so the live moving scenes stay luminous without sacrificing contrast */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#F4F7FB]/50 via-[#F4F7FB]/62 to-[#F4F7FB]/82 dark:from-[#070B14]/45 dark:via-[#070B14]/56 dark:to-[#070B14]/82" />

      {/* Live shifting holographic starfield & neural constellation particles */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
};

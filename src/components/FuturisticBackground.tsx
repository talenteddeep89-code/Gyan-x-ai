import React, { memo, useEffect, useRef } from 'react';
import { useMinutePalette } from '../hooks/useMinutePalette';

interface FuturisticBackgroundProps {
  theme: 'light' | 'dark';
}

interface AmbientDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  colorIdx: number;
  alpha: number;
}

export const FuturisticBackground: React.FC<FuturisticBackgroundProps> = memo(({ theme }) => {
  const { palette } = useMinutePalette();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteRef = useRef(palette);
  const themeRef = useRef(theme);

  useEffect(() => {
    paletteRef.current = palette;
  }, [palette]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    let rafId = 0;
    let isRunning = document.visibilityState === 'visible';
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isMobile = window.innerWidth < 640;
    const count = isMobile ? 12 : 22;

    const dots: AmbientDot[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.2,
      vy: (Math.random() - 0.5) * 0.2,
      radius: 1.0 + Math.random() * 1.7,
      colorIdx: idx % 4,
      alpha: 0.2 + Math.random() * 0.28,
    }));

    const renderFrame = () => {
      if (!isRunning) {
        rafId = 0;
        return;
      }

      const w = window.innerWidth;
      const h = window.innerHeight;
      const currentPalette = paletteRef.current;
      const colors =
        themeRef.current === 'dark' ? currentPalette.particlesDark : currentPalette.particlesLight;
      const alphaScale = themeRef.current === 'dark' ? 1 : 0.45;

      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        d.x += d.vx;
        d.y += d.vy;
        if (d.x < -8) d.x = w + 8;
        if (d.x > w + 8) d.x = -8;
        if (d.y < -8) d.y = h + 8;
        if (d.y > h + 8) d.y = -8;

        ctx.globalAlpha = d.alpha * alphaScale;
        ctx.fillStyle = colors[d.colorIdx % colors.length];
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(renderFrame);
    };

    const startLoop = () => {
      if (!rafId && isRunning) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibility = () => {
      isRunning = document.visibilityState === 'visible';
      if (isRunning) {
        startLoop();
      } else {
        stopLoop();
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();

    return () => {
      stopLoop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const isDark = theme === 'dark';
  const orbA = isDark ? palette.orbA : palette.lightOrbA;
  const orbB = isDark ? palette.orbB : palette.lightOrbB;
  const orbC = isDark ? palette.orbC : palette.lightOrbC;
  const gridTint = isDark ? palette.gridTintDark : palette.gridTintLight;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden z-0 gpu-layer"
      data-minute-palette={palette.id}
      aria-hidden="true"
    >
      {/* Subtle Neural Dot Grid (color smoothly shifts every minute) */}
      <div
        className="absolute inset-0 transition-opacity duration-1000"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, ${gridTint} 1px, transparent 0)`,
          backgroundSize: '32px 32px',
          opacity: isDark ? 0.42 : 0.5,
        }}
      />

      {/* Battery-friendly radial gradient orbs (no expensive filter blur repaints) */}
      <div
        className="absolute -top-36 -left-28 h-[420px] w-[420px] sm:h-[560px] sm:w-[560px] rounded-full aurora-orb-a transition-[background] duration-[1800ms] ease-out gpu-layer"
        style={{
          background: `radial-gradient(circle, ${orbA} 0%, transparent 68%)`,
        }}
      />
      <div
        className="absolute top-[16%] -right-32 h-[380px] w-[380px] sm:h-[520px] sm:w-[520px] rounded-full aurora-orb-b transition-[background] duration-[1800ms] ease-out gpu-layer"
        style={{
          background: `radial-gradient(circle, ${orbB} 0%, transparent 68%)`,
        }}
      />
      <div
        className="absolute -bottom-40 left-[22%] h-[360px] w-[440px] sm:h-[480px] sm:w-[600px] rounded-full aurora-orb-c transition-[background] duration-[1800ms] ease-out gpu-layer"
        style={{
          background: `radial-gradient(circle, ${orbC} 0%, transparent 68%)`,
        }}
      />

      {/* Lightweight Drifting Particle Canvas (pauses when tab/app is hidden) */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
});

FuturisticBackground.displayName = 'FuturisticBackground';

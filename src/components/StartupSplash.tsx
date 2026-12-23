import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { GyanXLogo } from './GyanXLogo';

interface StartupSplashProps {
  onComplete: () => void;
}

interface Particle {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
  mode: 'converge' | 'orbit';
}

const BRAND_LETTERS = 'GYAN X AI'.split('');
const PARTICLE_COLORS = ['#38BDF8', '#22D3EE', '#818CF8', '#A855F7', '#E879F9', '#E0F2FE'];

export const StartupSplash: React.FC<StartupSplashProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const [phase, setPhase] = useState<'particles' | 'reveal' | 'text' | 'exit'>('particles');

  const triggerComplete = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const quickTimer = window.setTimeout(triggerComplete, 350);
      return () => window.clearTimeout(quickTimer);
    }

    const t1 = window.setTimeout(() => setPhase('reveal'), 180);
    const t2 = window.setTimeout(() => setPhase('text'), 460);
    const t3 = window.setTimeout(() => setPhase('exit'), 1180);
    const t4 = window.setTimeout(() => triggerComplete(), 1420);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const width = window.innerWidth;
    const height = window.innerHeight;
    const cx = width / 2;
    const cy = height / 2 - Math.min(34, height * 0.04);
    const isMobile = width < 640;
    const count = isMobile ? 46 : 74;

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const angle = (Math.PI * 2 * idx) / count + Math.random() * 0.5;
      const dist = Math.max(width, height) * (0.28 + Math.random() * 0.34);
      const orbitRadius = 64 + Math.random() * (isMobile ? 68 : 118);
      return {
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        targetX: cx + Math.cos(angle) * orbitRadius,
        targetY: cy + Math.sin(angle) * orbitRadius,
        vx: 0,
        vy: 0,
        size: 1.4 + Math.random() * 2.5,
        color: PARTICLE_COLORS[idx % PARTICLE_COLORS.length],
        alpha: 0.4 + Math.random() * 0.6,
        orbitAngle: angle,
        orbitRadius,
        orbitSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.008 + Math.random() * 0.015),
        mode: idx % 3 === 0 ? 'orbit' : 'converge',
      };
    });

    const startTime = performance.now();

    const draw = (now: number) => {
      const elapsed = now - startTime;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const centerX = w / 2;
      const centerY = h / 2 - Math.min(34, h * 0.04);

      ctx.clearRect(0, 0, w, h);

      // Expanding digital energy pulse wave as logo forms
      if (elapsed > 260 && elapsed < 1800) {
        const waveProgress = (elapsed - 260) / 1540;
        const radius = 20 + waveProgress * Math.min(w, h) * 0.42;
        const alpha = (1 - waveProgress) * 0.38;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        if (elapsed > 440) {
          const w2 = (elapsed - 440) / 1360;
          const r2 = 16 + w2 * Math.min(w, h) * 0.32;
          const a2 = (1 - w2) * 0.3;
          ctx.beginPath();
          ctx.arc(centerX, centerY, r2, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(168, 85, 247, ${a2.toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      // Move particles inward then gently orbit
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.orbitAngle += p.orbitSpeed;

        if (elapsed < 1050) {
          const pull = p.mode === 'converge' ? 0.055 : 0.04;
          const goalX = centerX + Math.cos(p.orbitAngle) * p.orbitRadius;
          const goalY = centerY + Math.sin(p.orbitAngle) * p.orbitRadius;
          p.x += (goalX - p.x) * pull;
          p.y += (goalY - p.y) * pull;
        } else {
          const breathe = 1 + Math.sin(elapsed * 0.002 + i) * 0.08;
          const goalX = centerX + Math.cos(p.orbitAngle) * p.orbitRadius * breathe;
          const goalY = centerY + Math.sin(p.orbitAngle) * p.orbitRadius * breathe;
          p.x += (goalX - p.x) * 0.08;
          p.y += (goalY - p.y) * 0.08;
        }

        // Draw glowing particle
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Draw subtle digital connecting lines to nearby particles
        for (let j = i + 1; j < particles.length; j += 2) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 9200) {
            const lineAlpha = (1 - distSq / 9200) * 0.28;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle =
              i % 2 === 0
                ? `rgba(56, 189, 248, ${lineAlpha.toFixed(3)})`
                : `rgba(168, 85, 247, ${lineAlpha.toFixed(3)})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
      }

      if (!completedRef.current) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: phase === 'exit' ? 0 : 1, scale: phase === 'exit' ? 1.04 : 1 }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#030714] text-white select-none"
      role="dialog"
      aria-label="Gyan X AI Startup"
      onClick={triggerComplete}
    >
      {/* Ambient Deep Cosmic Gradients */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 54% at 50% 42%, rgba(56,189,248,0.22), transparent 62%), radial-gradient(ellipse 52% 42% at 24% 28%, rgba(99,102,241,0.24), transparent 60%), radial-gradient(ellipse 48% 42% at 78% 72%, rgba(168,85,247,0.24), transparent 60%)',
        }}
        aria-hidden="true"
      />

      {/* Subtle Neural Grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56,189,248,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(168,85,247,0.1) 1px, transparent 1px)',
          backgroundSize: '42px 42px',
          maskImage: 'radial-gradient(circle at 50% 45%, black 18%, transparent 72%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 45%, black 18%, transparent 72%)',
        }}
        aria-hidden="true"
      />

      {/* Glowing Particle & Digital Line Convergence Canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* 3D Logo Stage */}
      <div className="relative z-10 flex flex-col items-center justify-center px-6 -mt-6">
        <div className="relative flex items-center justify-center splash-3d-stage">
          {/* Volumetric Glow Aura */}
          <motion.div
            initial={{ scale: 0.2, opacity: 0 }}
            animate={{
              scale: phase === 'particles' ? 0.55 : 1.15,
              opacity: phase === 'particles' ? 0.25 : 0.85,
            }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute h-52 w-52 sm:h-64 sm:w-64 rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(34,211,238,0.55) 0%, rgba(99,102,241,0.4) 45%, rgba(168,85,247,0.28) 72%, transparent 100%)',
            }}
            aria-hidden="true"
          />

          {/* Outer Conic Rotating Light Sweep Ring */}
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{
              scale: phase === 'particles' ? 0.75 : 1,
              opacity: phase === 'particles' ? 0 : 1,
            }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute h-[188px] w-[188px] sm:h-[222px] sm:w-[222px] rounded-full splash-conic-ring"
            aria-hidden="true"
          />

          {/* Inner Precision Ring */}
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{
              scale: phase === 'particles' ? 0.6 : 1,
              opacity: phase === 'particles' ? 0 : 0.75,
            }}
            transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute h-[158px] w-[158px] sm:h-[186px] sm:w-[186px] rounded-full border border-cyan-300/35 futuristic-orbit-ring-reverse"
            aria-hidden="true"
          />

          {/* Centerpiece Animated Custom AI Logo */}
          <motion.div
            initial={{ scale: 0.32, opacity: 0, rotateY: -36, rotateX: 18, filter: 'blur(14px)' }}
            animate={{
              scale: phase === 'particles' ? 0.45 : 1,
              opacity: phase === 'particles' ? 0.15 : 1,
              rotateY: 0,
              rotateX: 0,
              filter: 'blur(0px)',
            }}
            transition={{ duration: 0.78, ease: [0.16, 1, 0.3, 1] }}
            className="relative splash-logo-float"
          >
            <div className="rounded-[30%] p-1.5 bg-gradient-to-tr from-cyan-400/75 via-indigo-500/70 to-purple-500/80 shadow-[0_0_55px_rgba(56,189,248,0.5),0_0_90px_rgba(168,85,247,0.35)]">
              <GyanXLogo
                size={124}
                className="sm:hidden"
                state={phase === 'reveal' ? 'thinking' : 'responding'}
                sweep
              />
              <GyanXLogo
                size={146}
                className="hidden sm:inline-flex"
                state={phase === 'reveal' ? 'thinking' : 'responding'}
                sweep
              />
            </div>
          </motion.div>
        </div>

        {/* Brand Wordmark Smooth Reveal */}
        <div className="mt-8 flex flex-col items-center text-center space-y-2.5">
          <div
            className="flex items-center justify-center gap-[2px] sm:gap-1"
            aria-label="GYAN X AI"
          >
            {BRAND_LETTERS.map((char, index) => (
              <motion.span
                key={`${char}-${index}`}
                initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                animate={
                  phase === 'text' || phase === 'exit'
                    ? { opacity: 1, y: 0, filter: 'blur(0px)' }
                    : { opacity: 0, y: 18, filter: 'blur(8px)' }
                }
                transition={{
                  duration: 0.42,
                  delay: index * 0.045,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={`text-3xl sm:text-5xl font-bold tracking-[0.14em] bg-gradient-to-r from-cyan-200 via-sky-300 to-purple-300 bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(56,189,248,0.55)] ${
                  char === ' ' ? 'w-3 sm:w-4' : ''
                }`}
              >
                {char}
              </motion.span>
            ))}
          </div>

          {/* Tagline Smooth Reveal */}
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={
              phase === 'text' || phase === 'exit'
                ? { opacity: 1, y: 0 }
                : { opacity: 0, y: 10 }
            }
            transition={{ duration: 0.5, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="text-sm sm:text-base font-medium tracking-[0.06em] text-sky-100/85"
          >
            Your Intelligent AI Companion
          </motion.p>

          {/* Luminous Loading Progress Beam */}
          <motion.div
            initial={{ opacity: 0, scaleX: 0.5 }}
            animate={{
              opacity: phase === 'text' || phase === 'exit' ? 0.9 : 0.35,
              scaleX: 1,
            }}
            transition={{ duration: 0.5 }}
            className="mt-3 h-[2px] w-40 sm:w-52 overflow-hidden rounded-full bg-white/10"
            aria-hidden="true"
          >
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-purple-400 splash-energy-bar" />
          </motion.div>
        </div>
      </div>

      {/* Subtle Skip Button for Fast Access */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          triggerComplete();
        }}
        className="absolute bottom-7 right-6 z-20 rounded-xl border border-white/15 bg-white/[0.06] backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-sky-100/80 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
      >
        Skip
      </button>
    </motion.div>
  );
};

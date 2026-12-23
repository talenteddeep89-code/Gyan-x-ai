import React, { useEffect, useRef } from 'react';
import type { LiveConnectionState } from '../types/live';

interface LiveVoiceOrbProps {
  state: LiveConnectionState;
  audioLevelRef: React.MutableRefObject<number>;
  muted?: boolean;
  onTap?: () => void;
}

interface OrbParticle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  color: string;
  alpha: number;
  wobble: number;
}

interface Shockwave {
  radius: number;
  alpha: number;
  color: string;
  speed: number;
}

export const LiveVoiceOrb: React.FC<LiveVoiceOrbProps> = ({
  state,
  audioLevelRef,
  muted = false,
  onTap,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<LiveConnectionState>(state);
  const mutedRef = useRef<boolean>(muted);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let smoothedLevel = 0;
    let waveCooldown = 0;

    const size = 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;

    const particleColors = ['#22D3EE', '#38BDF8', '#6366F1', '#A855F7', '#E879F9'];
    const particles: OrbParticle[] = Array.from({ length: 42 }, (_, i) => ({
      angle: (Math.PI * 2 * i) / 42 + Math.random() * 0.25,
      radius: 92 + Math.random() * 44,
      speed: (Math.random() > 0.5 ? 1 : -1) * (0.004 + Math.random() * 0.011),
      size: 1.3 + Math.random() * 2.2,
      color: particleColors[i % particleColors.length],
      alpha: 0.45 + Math.random() * 0.5,
      wobble: Math.random() * Math.PI * 2,
    }));

    const shockwaves: Shockwave[] = [];

    const draw = (time: number) => {
      const currentState = stateRef.current;
      const isMuted = mutedRef.current;
      const t = time * 0.001;

      const rawLevel =
        isMuted && currentState === 'listening'
          ? 0
          : Math.max(0, Math.min(1, audioLevelRef.current));

      // Smooth audio level for organic, punchy reactivity
      const attack = rawLevel > smoothedLevel ? 0.34 : 0.12;
      smoothedLevel += (rawLevel - smoothedLevel) * attack;

      // Synthetic subtle pulse when thinking/connecting so orb always feels alive
      const ambientPulse =
        currentState === 'thinking'
          ? 0.24 + Math.sin(t * 5.2) * 0.14
          : currentState === 'connecting'
            ? 0.16 + Math.sin(t * 3.1) * 0.1
            : currentState === 'speaking'
              ? Math.max(smoothedLevel, 0.18 + Math.sin(t * 6.5) * 0.08)
              : currentState === 'listening'
                ? Math.max(smoothedLevel, isMuted ? 0.02 : 0.06 + Math.sin(t * 2.4) * 0.03)
                : 0.04;

      const energy = prefersReduced ? Math.min(ambientPulse, 0.12) : ambientPulse;

      ctx.clearRect(0, 0, size, size);

      // Spawn reactive shockwave rings
      waveCooldown -= 1;
      const shouldPulseWave =
        !prefersReduced &&
        waveCooldown <= 0 &&
        ((currentState === 'speaking' && energy > 0.22) ||
          (currentState === 'listening' && !isMuted && rawLevel > 0.18) ||
          currentState === 'thinking');

      if (shouldPulseWave) {
        shockwaves.push({
          radius: 76 + energy * 16,
          alpha: currentState === 'thinking' ? 0.38 : 0.5 + energy * 0.35,
          color:
            currentState === 'speaking'
              ? Math.random() > 0.45
                ? '168, 85, 247'
                : '34, 211, 238'
              : currentState === 'thinking'
                ? '129, 140, 248'
                : '56, 189, 248',
          speed: currentState === 'thinking' ? 1.15 : 1.5 + energy * 1.4,
        });
        waveCooldown = currentState === 'speaking' ? 18 : currentState === 'thinking' ? 28 : 20;
      }

      // 1. Massive Soft Ambient Aura Glow
      const outerGlow = ctx.createRadialGradient(cx, cy, 18, cx, cy, 168);
      if (currentState === 'error') {
        outerGlow.addColorStop(0, 'rgba(244, 63, 94, 0.42)');
        outerGlow.addColorStop(0.55, 'rgba(136, 19, 55, 0.18)');
        outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else if (isMuted && currentState === 'listening') {
        outerGlow.addColorStop(0, 'rgba(100, 116, 139, 0.35)');
        outerGlow.addColorStop(0.55, 'rgba(51, 65, 85, 0.18)');
        outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else if (currentState === 'speaking') {
        outerGlow.addColorStop(0, `rgba(168, 85, 247, ${(0.45 + energy * 0.25).toFixed(3)})`);
        outerGlow.addColorStop(0.42, `rgba(56, 189, 248, ${(0.28 + energy * 0.18).toFixed(3)})`);
        outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else if (currentState === 'thinking') {
        outerGlow.addColorStop(0, 'rgba(129, 140, 248, 0.48)');
        outerGlow.addColorStop(0.45, 'rgba(168, 85, 247, 0.28)');
        outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        outerGlow.addColorStop(0, `rgba(34, 211, 238, ${(0.36 + energy * 0.3).toFixed(3)})`);
        outerGlow.addColorStop(0.48, `rgba(99, 102, 241, ${(0.22 + energy * 0.18).toFixed(3)})`);
        outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, 168, 0, Math.PI * 2);
      ctx.fill();

      // 2. Expanding Shockwave Rings
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const w = shockwaves[i];
        w.radius += w.speed;
        w.alpha -= 0.014;
        if (w.alpha <= 0 || w.radius > 176) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(cx, cy, w.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${w.color}, ${w.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // 3. Reactive Circular Frequency Waveform Bars
      const barCount = 64;
      const baseRingR = 84 + energy * 18;
      for (let i = 0; i < barCount; i++) {
        const angle = (Math.PI * 2 * i) / barCount + (currentState === 'thinking' ? t * 1.4 : t * 0.2);
        const harmonic =
          Math.sin(i * 0.45 + t * (currentState === 'speaking' ? 10 : 4.2)) * 0.5 +
          Math.cos(i * 0.9 - t * 6.5) * 0.5;
        const barLen =
          (isMuted && currentState === 'listening') || currentState === 'idle'
            ? 3
            : 4 + Math.abs(harmonic) * (10 + energy * 38);

        const x1 = cx + Math.cos(angle) * baseRingR;
        const y1 = cy + Math.sin(angle) * baseRingR;
        const x2 = cx + Math.cos(angle) * (baseRingR + barLen);
        const y2 = cy + Math.sin(angle) * (baseRingR + barLen);

        const hueRatio = i / barCount;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.1;
        if (currentState === 'error') {
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.72)';
        } else if (isMuted && currentState === 'listening') {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        } else if (currentState === 'speaking') {
          ctx.strokeStyle =
            hueRatio < 0.5
              ? `rgba(34, 211, 238, ${(0.55 + energy * 0.4).toFixed(2)})`
              : `rgba(192, 132, 252, ${(0.55 + energy * 0.4).toFixed(2)})`;
        } else if (currentState === 'thinking') {
          ctx.strokeStyle =
            hueRatio < 0.5 ? 'rgba(129, 140, 248, 0.78)' : 'rgba(232, 121, 249, 0.78)';
        } else {
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.45 + energy * 0.45).toFixed(2)})`;
        }
        ctx.stroke();
      }

      // 4. Orbital Energy Ribbons (3D-style rotated ellipses)
      const ribbonCount = 3;
      for (let r = 0; r < ribbonCount; r++) {
        ctx.save();
        ctx.translate(cx, cy);
        const rot =
          t * (currentState === 'thinking' ? 1.8 : 0.65) * (r % 2 === 0 ? 1 : -1) +
          (r * Math.PI) / 3;
        ctx.rotate(rot);
        ctx.beginPath();
        const rx = 74 + r * 7 + energy * 10;
        const ry = 30 + r * 9 + energy * 8;
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle =
          r === 0
            ? 'rgba(34, 211, 238, 0.55)'
            : r === 1
              ? 'rgba(99, 102, 241, 0.52)'
              : 'rgba(192, 132, 252, 0.55)';
        ctx.lineWidth = currentState === 'speaking' ? 1.9 : 1.3;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Flowing Energy Particles
      if (!prefersReduced) {
        const speedBoost =
          currentState === 'thinking'
            ? 2.8
            : currentState === 'speaking'
              ? 1.7 + energy * 2.2
              : 1 + energy * 1.1;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.angle += p.speed * speedBoost;
          const r = p.radius + Math.sin(t * 2 + p.wobble) * 8 + energy * 22;
          const px = cx + Math.cos(p.angle) * r;
          const py = cy + Math.sin(p.angle) * r;

          ctx.save();
          ctx.globalAlpha = Math.min(1, p.alpha * (0.65 + energy * 0.6));
          ctx.fillStyle = isMuted && currentState === 'listening' ? '#94A3B8' : p.color;
          ctx.shadowColor = isMuted && currentState === 'listening' ? '#94A3B8' : p.color;
          ctx.shadowBlur = 9;
          ctx.beginPath();
          ctx.arc(px, py, p.size + energy * 1.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 6. Main Glossy 3D Plasma Core Sphere
      const coreR = 62 + energy * 15;
      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.3,
        cy - coreR * 0.32,
        coreR * 0.12,
        cx,
        cy,
        coreR
      );

      if (currentState === 'error') {
        coreGrad.addColorStop(0, '#FFE4E6');
        coreGrad.addColorStop(0.35, '#FB7185');
        coreGrad.addColorStop(0.75, '#BE123C');
        coreGrad.addColorStop(1, '#4C0519');
      } else if (isMuted && currentState === 'listening') {
        coreGrad.addColorStop(0, '#E2E8F0');
        coreGrad.addColorStop(0.4, '#64748B');
        coreGrad.addColorStop(0.8, '#334155');
        coreGrad.addColorStop(1, '#0F172A');
      } else if (currentState === 'speaking') {
        coreGrad.addColorStop(0, '#F0FDFF');
        coreGrad.addColorStop(0.28, '#38BDF8');
        coreGrad.addColorStop(0.62, '#6366F1');
        coreGrad.addColorStop(0.9, '#9333EA');
        coreGrad.addColorStop(1, '#2E1065');
      } else if (currentState === 'thinking') {
        coreGrad.addColorStop(0, '#F5F3FF');
        coreGrad.addColorStop(0.3, '#A78BFA');
        coreGrad.addColorStop(0.68, '#4F46E5');
        coreGrad.addColorStop(1, '#1E1B4B');
      } else {
        coreGrad.addColorStop(0, '#ECFEFF');
        coreGrad.addColorStop(0.32, '#22D3EE');
        coreGrad.addColorStop(0.68, '#3B82F6');
        coreGrad.addColorStop(1, '#1E1B4B');
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.shadowColor =
        currentState === 'speaking'
          ? 'rgba(168,85,247,0.8)'
          : currentState === 'error'
            ? 'rgba(244,63,94,0.65)'
            : 'rgba(34,211,238,0.75)';
      ctx.shadowBlur = 32 + energy * 24;
      ctx.fill();
      ctx.restore();

      // 7. Expressive Friendly Eyes Inside the Orb (connects to GYAN X AI personality!)
      ctx.save();
      const eyeOffsetX = 16;
      const eyeY = cy - 2;
      const blinkCycle = t % 4.8;
      const isBlinking = currentState !== 'speaking' && blinkCycle > 4.62;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.shadowColor = 'rgba(255, 255, 255, 0.85)';
      ctx.shadowBlur = 12;

      if (currentState === 'thinking') {
        // Curious animated dots while thinking
        for (let d = -1; d <= 1; d++) {
          const bounce = Math.sin(t * 7.5 - d * 1.1) * 5;
          ctx.beginPath();
          ctx.arc(cx + d * 14, cy + bounce, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (currentState === 'speaking') {
        // Happy smiling soundwave mouth + joyful arc eyes
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx - eyeOffsetX, eyeY - 2, 7.5, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + eyeOffsetX, eyeY - 2, 7.5, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();

        // Reactive voice bar mouth
        const mouthBars = [-12, -6, 0, 6, 12];
        mouthBars.forEach((dx, idx) => {
          const h = 4 + Math.abs(Math.sin(t * 14 + idx * 0.9)) * (6 + energy * 14);
          ctx.fillRect(cx + dx - 1.6, cy + 14 - h / 2, 3.2, h);
        });
      } else if (isMuted && currentState === 'listening') {
        // Calm sleepy closed line eyes when muted
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - eyeOffsetX - 6, eyeY);
        ctx.lineTo(cx - eyeOffsetX + 6, eyeY);
        ctx.moveTo(cx + eyeOffsetX - 6, eyeY);
        ctx.lineTo(cx + eyeOffsetX + 6, eyeY);
        ctx.stroke();
      } else {
        // Friendly sparkling orb eyes + warm smile
        const eyeH = isBlinking ? 2 : 12 + energy * 2.5;
        const drawPill = (ex: number, ey: number, w: number, h: number) => {
          ctx.beginPath();
          const r = Math.min(w, h) / 2;
          ctx.roundRect(ex - w / 2, ey - h / 2, w, h, r);
          ctx.fill();
        };
        drawPill(cx - eyeOffsetX, eyeY, 9.5, eyeH);
        drawPill(cx + eyeOffsetX, eyeY, 9.5, eyeH);

        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy + 10, 9.5, Math.PI * 0.16, Math.PI * 0.84);
        ctx.stroke();
      }
      ctx.restore();

      // 8. Glossy Top Glass Specular Highlight
      const gloss = ctx.createLinearGradient(cx, cy - coreR, cx, cy - coreR * 0.1);
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gloss;
      ctx.beginPath();
      ctx.ellipse(cx, cy - coreR * 0.56, coreR * 0.55, coreR * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [audioLevelRef]);

  return (
    <button
      type="button"
      onClick={onTap}
      className="relative flex items-center justify-center rounded-full focus:outline-none cursor-pointer group active:scale-[0.98] transition-transform"
      aria-label={
        state === 'speaking'
          ? 'Tap to interrupt AI'
          : state === 'listening'
            ? muted
              ? 'Microphone muted — tap to unmute'
              : 'Listening to you'
            : 'GYAN X LIVE voice orb'
      }
    >
      <canvas
        ref={canvasRef}
        className="w-[290px] h-[290px] sm:w-[350px] sm:h-[350px] max-w-[82vw] max-h-[82vw] select-none pointer-events-none"
      />
    </button>
  );
};

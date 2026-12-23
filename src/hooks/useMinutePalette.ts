import { useEffect, useState } from 'react';

export interface MinuteAmbientPalette {
  id: string;
  orbA: string;
  orbB: string;
  orbC: string;
  lightOrbA: string;
  lightOrbB: string;
  lightOrbC: string;
  particlesDark: string[];
  particlesLight: string[];
  gridTintDark: string;
  gridTintLight: string;
}

export const MINUTE_PALETTES: MinuteAmbientPalette[] = [
  {
    id: 'obsidian-cyan',
    orbA: 'rgba(34, 211, 238, 0.22)',
    orbB: 'rgba(139, 92, 246, 0.2)',
    orbC: 'rgba(59, 130, 246, 0.16)',
    lightOrbA: 'rgba(56, 189, 248, 0.16)',
    lightOrbB: 'rgba(168, 85, 247, 0.12)',
    lightOrbC: 'rgba(99, 102, 241, 0.1)',
    particlesDark: ['#22D3EE', '#38BDF8', '#818CF8', '#C084FC'],
    particlesLight: ['#0284C7', '#6366F1', '#9333EA', '#06B6D4'],
    gridTintDark: 'rgba(56, 189, 248, 0.14)',
    gridTintLight: 'rgba(79, 70, 229, 0.12)',
  },
  {
    id: 'quantum-violet',
    orbA: 'rgba(168, 85, 247, 0.22)',
    orbB: 'rgba(56, 189, 248, 0.18)',
    orbC: 'rgba(236, 72, 153, 0.13)',
    lightOrbA: 'rgba(168, 85, 247, 0.14)',
    lightOrbB: 'rgba(56, 189, 248, 0.12)',
    lightOrbC: 'rgba(236, 72, 153, 0.08)',
    particlesDark: ['#C084FC', '#818CF8', '#38BDF8', '#F472B6'],
    particlesLight: ['#9333EA', '#6366F1', '#0284C7', '#DB2777'],
    gridTintDark: 'rgba(168, 85, 247, 0.14)',
    gridTintLight: 'rgba(147, 51, 234, 0.11)',
  },
  {
    id: 'aurora-teal',
    orbA: 'rgba(20, 184, 166, 0.2)',
    orbB: 'rgba(56, 189, 248, 0.18)',
    orbC: 'rgba(99, 102, 241, 0.16)',
    lightOrbA: 'rgba(20, 184, 166, 0.13)',
    lightOrbB: 'rgba(14, 165, 233, 0.12)',
    lightOrbC: 'rgba(99, 102, 241, 0.09)',
    particlesDark: ['#2DD4BF', '#22D3EE', '#60A5FA', '#A78BFA'],
    particlesLight: ['#0D9488', '#0284C7', '#4F46E5', '#7C3AED'],
    gridTintDark: 'rgba(45, 212, 191, 0.13)',
    gridTintLight: 'rgba(13, 148, 136, 0.11)',
  },
  {
    id: 'cyber-sapphire',
    orbA: 'rgba(59, 130, 246, 0.22)',
    orbB: 'rgba(34, 211, 238, 0.18)',
    orbC: 'rgba(124, 58, 237, 0.18)',
    lightOrbA: 'rgba(59, 130, 246, 0.14)',
    lightOrbB: 'rgba(6, 182, 212, 0.12)',
    lightOrbC: 'rgba(124, 58, 237, 0.1)',
    particlesDark: ['#60A5FA', '#38BDF8', '#A78BFA', '#22D3EE'],
    particlesLight: ['#2563EB', '#0891B2', '#7C3AED', '#4F46E5'],
    gridTintDark: 'rgba(96, 165, 250, 0.14)',
    gridTintLight: 'rgba(37, 99, 235, 0.11)',
  },
  {
    id: 'midnight-nebula',
    orbA: 'rgba(99, 102, 241, 0.22)',
    orbB: 'rgba(192, 132, 252, 0.18)',
    orbC: 'rgba(45, 212, 191, 0.14)',
    lightOrbA: 'rgba(99, 102, 241, 0.13)',
    lightOrbB: 'rgba(168, 85, 247, 0.12)',
    lightOrbC: 'rgba(20, 184, 166, 0.09)',
    particlesDark: ['#818CF8', '#E879F9', '#2DD4BF', '#38BDF8'],
    particlesLight: ['#4F46E5', '#A21CAF', '#0D9488', '#0284C7'],
    gridTintDark: 'rgba(129, 140, 248, 0.14)',
    gridTintLight: 'rgba(79, 70, 229, 0.11)',
  },
  {
    id: 'deep-amethyst',
    orbA: 'rgba(147, 51, 234, 0.22)',
    orbB: 'rgba(14, 165, 233, 0.18)',
    orbC: 'rgba(79, 70, 229, 0.16)',
    lightOrbA: 'rgba(147, 51, 234, 0.13)',
    lightOrbB: 'rgba(14, 165, 233, 0.12)',
    lightOrbC: 'rgba(79, 70, 229, 0.1)',
    particlesDark: ['#A855F7', '#38BDF8', '#6366F1', '#22D3EE'],
    particlesLight: ['#7E22CE', '#0284C7', '#4338CA', '#0891B2'],
    gridTintDark: 'rgba(168, 85, 247, 0.13)',
    gridTintLight: 'rgba(126, 34, 206, 0.11)',
  },
];

function getMinuteIndex(): number {
  return Math.floor(Date.now() / 60_000) % MINUTE_PALETTES.length;
}

export function useMinutePalette(): {
  palette: MinuteAmbientPalette;
  minuteIndex: number;
} {
  const [minuteIndex, setMinuteIndex] = useState<number>(getMinuteIndex);

  useEffect(() => {
    let timeoutId: number | null = null;
    let cancelled = false;

    const scheduleNextMinuteTick = () => {
      if (cancelled) return;
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      const msUntilNextMinute = Math.max(1000, 60_000 - (now % 60_000) + 50);
      timeoutId = window.setTimeout(() => {
        if (!cancelled && document.visibilityState === 'visible') {
          setMinuteIndex(getMinuteIndex());
        }
        scheduleNextMinuteTick();
      }, msUntilNextMinute);
    };

    const handleVisibility = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (document.visibilityState === 'visible') {
        setMinuteIndex(getMinuteIndex());
        scheduleNextMinuteTick();
      }
    };

    scheduleNextMinuteTick();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return {
    palette: MINUTE_PALETTES[minuteIndex],
    minuteIndex,
  };
}

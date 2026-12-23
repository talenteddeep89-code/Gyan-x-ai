import React from 'react';

interface FormulaItem {
  formula: string;
  trick: string;
  positionClass: string;
  accent: 'sky' | 'amber' | 'indigo';
  delay: string;
  duration: string;
  hideOnMobile?: boolean;
}

const FORMULA_TRICKS: FormulaItem[] = [
  {
    formula: 'x% of y = y% of x',
    trick: 'Swap % Trick · 16% of 25 = 25% of 16 = 4',
    positionClass: 'top-[8%] left-[4%] sm:left-[6%]',
    accent: 'sky',
    delay: '0s',
    duration: '12s',
  },
  {
    formula: '(n5)² = n(n+1) | 25',
    trick: 'Fast Square · 75² = (7×8)|25 = 5625',
    positionClass: 'top-[10%] right-[4%] sm:right-[6%]',
    accent: 'amber',
    delay: '1.5s',
    duration: '14s',
  },
  {
    formula: '11 × ab = a (a+b) b',
    trick: '11× Trick · 11 × 35 = 385',
    positionClass: 'top-[29%] left-[2%] sm:left-[5%]',
    accent: 'indigo',
    delay: '2.2s',
    duration: '13s',
    hideOnMobile: true,
  },
  {
    formula: 'e^(iπ) + 1 = 0',
    trick: "Euler's Identity",
    positionClass: 'top-[28%] right-[3%] sm:right-[6%]',
    accent: 'sky',
    delay: '0.8s',
    duration: '15s',
    hideOnMobile: true,
  },
  {
    formula: 'a² − b² = (a + b)(a − b)',
    trick: 'Mental Calc · 52×48 = 50² − 2² = 2496',
    positionClass: 'top-[52%] left-[3%] sm:left-[4%]',
    accent: 'amber',
    delay: '3s',
    duration: '16s',
    hideOnMobile: true,
  },
  {
    formula: 'E = mc²',
    trick: 'Mass–Energy Equivalence',
    positionClass: 'top-[50%] right-[4%] sm:right-[5%]',
    accent: 'indigo',
    delay: '1.1s',
    duration: '13.5s',
    hideOnMobile: true,
  },
  {
    formula: 'x = (−b ± √(b² − 4ac)) / 2a',
    trick: 'Quadratic Formula',
    positionClass: 'bottom-[18%] left-[4%] sm:left-[6%]',
    accent: 'sky',
    delay: '2.6s',
    duration: '14.5s',
  },
  {
    formula: 'sin²θ + cos²θ = 1',
    trick: 'Trigonometry Core',
    positionClass: 'bottom-[17%] right-[4%] sm:right-[6%]',
    accent: 'amber',
    delay: '0.4s',
    duration: '12.5s',
  },
  {
    formula: 'PV = nRT  ·  F = ma',
    trick: 'Physics Constants & Motion',
    positionClass: 'top-[70%] left-[6%]',
    accent: 'sky',
    delay: '1.9s',
    duration: '15.5s',
    hideOnMobile: true,
  },
  {
    formula: '∫ eˣ dx = eˣ + C',
    trick: 'Calculus Shortcut',
    positionClass: 'top-[71%] right-[6%]',
    accent: 'indigo',
    delay: '3.4s',
    duration: '14s',
    hideOnMobile: true,
  },
];

const ACCENT_STYLES: Record<FormulaItem['accent'], string> = {
  sky: 'text-sky-700/35 dark:text-sky-300/30 border-sky-500/15 dark:border-sky-400/15',
  amber: 'text-amber-700/35 dark:text-amber-300/30 border-amber-500/15 dark:border-amber-400/15',
  indigo: 'text-indigo-700/35 dark:text-indigo-300/30 border-indigo-500/15 dark:border-indigo-400/15',
};

export const FormulaBackground: React.FC = () => {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
      aria-hidden="true"
    >
      {FORMULA_TRICKS.map((item, idx) => (
        <div
          key={idx}
          style={{
            animationDelay: item.delay,
            animationDuration: item.duration,
          }}
          className={`absolute ${item.positionClass} ${
            item.hideOnMobile ? 'hidden md:block' : 'block'
          } formula-float-node rounded-xl border bg-white/20 dark:bg-sky-950/15 backdrop-blur-[2px] px-3 py-1.5 ${
            ACCENT_STYLES[item.accent]
          }`}
        >
          <div className="font-mono text-[11px] sm:text-xs font-semibold tracking-tight whitespace-nowrap">
            {item.formula}
          </div>
          <div className="text-[9.5px] sm:text-[10px] font-medium opacity-80 whitespace-nowrap">
            {item.trick}
          </div>
        </div>
      ))}
    </div>
  );
};

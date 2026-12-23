import React, { useId } from 'react';

export type GyanXLogoState = 'idle' | 'thinking' | 'responding' | 'listening' | 'speaking';

interface GyanXLogoProps {
  size?: number;
  className?: string;
  state?: GyanXLogoState;
  showRings?: boolean;
  sweep?: boolean;
}

export const GyanXLogo: React.FC<GyanXLogoProps> = ({
  size = 40,
  className = '',
  state = 'idle',
  showRings = false,
  sweep = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const bgGradId = `${uid}-bg`;
  const rimGradId = `${uid}-rim`;
  const shellGradId = `${uid}-shell`;
  const visorGradId = `${uid}-visor`;
  const brainGradId = `${uid}-brain`;
  const eyeGradId = `${uid}-eye`;
  const glowFilterId = `${uid}-glow`;
  const clipId = `${uid}-clip`;
  const earLeftId = `${uid}-earL`;
  const earRightId = `${uid}-earR`;

  const isActive = state !== 'idle';
  const isThinking = state === 'thinking';
  const isResponding = state === 'responding';
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';

  const auraClass = isListening
    ? 'shadow-[0_0_26px_rgba(244,63,94,0.45),0_0_40px_rgba(56,189,248,0.3)]'
    : isSpeaking
      ? 'shadow-[0_0_26px_rgba(168,85,247,0.55),0_0_38px_rgba(56,189,248,0.45)]'
      : isThinking || isResponding
        ? 'shadow-[0_0_24px_rgba(56,189,248,0.55),0_0_36px_rgba(99,102,241,0.4)]'
        : '';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${auraClass} ${className}`}
      style={{ width: size, height: size }}
      aria-label="Gyan X AI"
    >
      {showRings && (
        <>
          <span
            className={`pointer-events-none absolute -inset-[10%] rounded-full border border-cyan-400/50 ${
              isActive ? 'logo-ring-fast' : 'futuristic-orbit-ring'
            }`}
            style={{
              borderTopColor: 'rgba(56, 189, 248, 0.95)',
              borderRightColor: 'rgba(168, 85, 247, 0.45)',
              borderBottomColor: 'rgba(99, 102, 241, 0.25)',
              borderLeftColor: 'rgba(34, 211, 238, 0.6)',
            }}
            aria-hidden="true"
          />
          <span
            className={`pointer-events-none absolute -inset-[20%] rounded-full border border-dashed border-purple-400/40 ${
              isActive ? 'logo-ring-reverse-fast' : 'futuristic-orbit-ring-reverse'
            }`}
            aria-hidden="true"
          />
        </>
      )}

      <div
        className={`relative h-full w-full overflow-hidden rounded-[26%] ${
          isThinking
            ? 'logo-state-thinking'
            : isResponding
              ? 'logo-state-responding'
              : isListening
                ? 'logo-state-listening'
                : isSpeaking
                  ? 'logo-state-speaking'
                  : ''
        }`}
      >
        <svg
          viewBox="0 0 120 120"
          className="h-full w-full block"
          role="img"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={bgGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#050A1F" />
              <stop offset="50%" stopColor="#0E1538" />
              <stop offset="100%" stopColor="#1B1040" />
            </linearGradient>

            <linearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="50%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#C084FC" />
            </linearGradient>

            <linearGradient id={shellGradId} x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#F0F9FF" />
              <stop offset="42%" stopColor="#BAE6FD" />
              <stop offset="78%" stopColor="#A5B4FC" />
              <stop offset="100%" stopColor="#C084FC" />
            </linearGradient>

            <linearGradient id={visorGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#06102A" />
              <stop offset="55%" stopColor="#0B1538" />
              <stop offset="100%" stopColor="#181244" />
            </linearGradient>

            <linearGradient id={brainGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="52%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#E879F9" />
            </linearGradient>

            <linearGradient id={eyeGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ECFEFF" />
              <stop offset="45%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>

            <linearGradient id={earLeftId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>

            <linearGradient id={earRightId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#E879F9" />
            </linearGradient>

            <filter id={glowFilterId} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <clipPath id={clipId}>
              <rect x="0" y="0" width="120" height="120" rx="31" />
            </clipPath>
          </defs>

          <g clipPath={`url(#${clipId})`}>
            {/* Deep Cosmic Background */}
            <rect x="0" y="0" width="120" height="120" fill={`url(#${bgGradId})`} />

            {/* Ambient Interior Energy Blobs */}
            <circle cx="24" cy="22" r="34" fill="#22D3EE" opacity="0.2" />
            <circle cx="96" cy="96" r="38" fill="#A855F7" opacity="0.24" />
            <circle cx="94" cy="24" r="24" fill="#6366F1" opacity="0.2" />

            {/* Subtle Orbital Circuit Halo Behind Assistant */}
            <ellipse
              cx="60"
              cy="64"
              rx="48"
              ry="20"
              fill="none"
              stroke={`url(#${rimGradId})`}
              strokeWidth="1.2"
              strokeDasharray="4 4"
              opacity="0.4"
              transform="rotate(-14 60 64)"
            />

            {/* Top Neural Brain Energy Crown & Synaptic Nodes */}
            <g className={isActive ? 'logo-brain-active' : 'logo-brain-idle'} filter={`url(#${glowFilterId})`}>
              {/* Left Brain Lobe Arc */}
              <path
                d="M60 22 C54 14, 39 14, 35 23 C28 24, 24 31, 29 37"
                fill="none"
                stroke={`url(#${brainGradId})`}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {/* Right Brain Lobe Arc */}
              <path
                d="M60 22 C66 14, 81 14, 85 23 C92 24, 96 31, 91 37"
                fill="none"
                stroke={`url(#${brainGradId})`}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {/* Inner Neural Circuits */}
              <path
                d="M44 26 Q52 21 60 29 Q68 21 76 26"
                fill="none"
                stroke="#E0F2FE"
                strokeWidth="1.6"
                strokeLinecap="round"
                opacity="0.88"
              />
              {/* Synaptic Sparkle Stem */}
              <line
                x1="60"
                y1="10"
                x2="60"
                y2="24"
                stroke="#38BDF8"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="60" cy="9.5" r="3.6" fill="#22D3EE" />
              <circle cx="60" cy="9.5" r="1.5" fill="#FFFFFF" />
              {/* Side Synapse Nodes */}
              <circle cx="35" cy="22" r="2.2" fill="#38BDF8" />
              <circle cx="85" cy="22" r="2.2" fill="#E879F9" />
            </g>

            {/* Cute Glowing Side Assistant Ear Pods */}
            <rect
              x="14"
              y="55"
              width="9"
              height="22"
              rx="4.5"
              fill={`url(#${earLeftId})`}
            />
            <rect
              x="97"
              y="55"
              width="9"
              height="22"
              rx="4.5"
              fill={`url(#${earRightId})`}
            />
            {/* Tiny Ear Highlights */}
            <rect x="16.2" y="59" width="2.2" height="10" rx="1.1" fill="#FFFFFF" opacity="0.65" />
            <rect x="99.2" y="59" width="2.2" height="10" rx="1.1" fill="#FFFFFF" opacity="0.65" />

            {/* Soft Drop Shadow Under Head */}
            <ellipse cx="60" cy="103" rx="28" ry="4.5" fill="#020617" opacity="0.45" />

            {/* Glossy 3D Assistant Head Shell */}
            <rect
              x="21"
              y="32"
              width="78"
              height="64"
              rx="29"
              fill={`url(#${shellGradId})`}
            />
            {/* 3D Bottom Contour Shade */}
            <path
              d="M27 77 C35 90, 85 90, 93 77 C90 91, 78 96, 60 96 C42 96, 30 91, 27 77 Z"
              fill="#6366F1"
              opacity="0.28"
            />
            {/* Cute Neural X Micro-Emblem on Forehead */}
            <g opacity="0.72">
              <path
                d="M56.2 38.2 L63.8 43.4 M63.8 38.2 L56.2 43.4"
                stroke="#4F46E5"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </g>

            {/* Dark Glossy Face Visor Screen */}
            <rect
              x="29"
              y="47"
              width="62"
              height="40"
              rx="18"
              fill={`url(#${visorGradId})`}
              stroke={`url(#${rimGradId})`}
              strokeWidth="1.6"
            />

            {/* Visor Top Glass Reflection */}
            <path
              d="M40 52 C51 48.5, 69 48.5, 80 52 C70 54.5, 50 54.5, 40 52 Z"
              fill="#FFFFFF"
              opacity="0.16"
            />

            {/* Friendly Glowing Cheek Blush */}
            <ellipse cx="38.5" cy="72" rx="4.2" ry="2.2" fill="#E879F9" opacity="0.48" />
            <ellipse cx="81.5" cy="72" rx="4.2" ry="2.2" fill="#38BDF8" opacity="0.48" />

            {/* Expressive Eyes + Mouth */}
            <g filter={`url(#${glowFilterId})`}>
              {isThinking ? (
                <>
                  {/* Thinking Orbiting Energy Dots */}
                  <circle cx="44" cy="64" r="4.3" fill={`url(#${eyeGradId})`} className="logo-dot-1" />
                  <circle cx="60" cy="64" r="4.3" fill="#A5B4FC" className="logo-dot-2" />
                  <circle cx="76" cy="64" r="4.3" fill="#E879F9" className="logo-dot-3" />
                  <path
                    d="M53 76 Q60 74.2 67 76"
                    fill="none"
                    stroke="#67E8F9"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </>
              ) : isSpeaking || isListening ? (
                <>
                  {/* Friendly Soundwave Happy Eyes */}
                  <path
                    d="M40 65 Q46.5 57.5 53 65"
                    fill="none"
                    stroke={`url(#${eyeGradId})`}
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M67 65 Q73.5 57.5 80 65"
                    fill="none"
                    stroke={`url(#${eyeGradId})`}
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  {/* Live Voice Equalizer Smile */}
                  <g className="origin-center">
                    <rect x="50" y="72.5" width="2.8" height="7" rx="1.4" fill="#38BDF8" className="voice-wave-bar" style={{ animationDelay: '0ms' }} />
                    <rect x="54.8" y="70.5" width="2.8" height="11" rx="1.4" fill="#67E8F9" className="voice-wave-bar" style={{ animationDelay: '120ms' }} />
                    <rect x="59.6" y="71.5" width="2.8" height="9" rx="1.4" fill="#A5B4FC" className="voice-wave-bar" style={{ animationDelay: '240ms' }} />
                    <rect x="64.4" y="70.5" width="2.8" height="11" rx="1.4" fill="#E879F9" className="voice-wave-bar" style={{ animationDelay: '160ms' }} />
                    <rect x="69.2" y="73" width="2.8" height="6" rx="1.4" fill="#38BDF8" className="voice-wave-bar" style={{ animationDelay: '80ms' }} />
                  </g>
                </>
              ) : (
                <>
                  {/* Cute Friendly Blinking Eyes */}
                  <g className={isResponding ? 'logo-eyes-happy' : 'logo-eyes-blink'} style={{ transformOrigin: '60px 64px' }}>
                    <rect x="39.5" y="57.5" width="12.5" height="14" rx="6.25" fill={`url(#${eyeGradId})`} />
                    <rect x="68" y="57.5" width="12.5" height="14" rx="6.25" fill={`url(#${eyeGradId})`} />
                    {/* Eye Sparkles */}
                    <circle cx="43.5" cy="61.5" r="2.1" fill="#FFFFFF" />
                    <circle cx="72" cy="61.5" r="2.1" fill="#FFFFFF" />
                    <circle cx="48" cy="67.5" r="1.1" fill="#FFFFFF" opacity="0.85" />
                    <circle cx="76.5" cy="67.5" r="1.1" fill="#FFFFFF" opacity="0.85" />
                  </g>
                  {/* Warm Friendly Smile */}
                  <path
                    d={isResponding ? 'M51 74.5 Q60 82 69 74.5' : 'M52.5 75 Q60 80.2 67.5 75'}
                    fill="none"
                    stroke="#67E8F9"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </>
              )}
            </g>

            {/* Inner Gloss Border Ring */}
            <rect
              x="1.5"
              y="1.5"
              width="117"
              height="117"
              rx="29.5"
              fill="none"
              stroke={`url(#${rimGradId})`}
              strokeWidth="2.2"
              opacity="0.72"
            />
          </g>
        </svg>

        {sweep && (
          <span
            className="pointer-events-none absolute inset-0 logo-light-sweep"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useRef } from 'react';

function Blossom({ x, y, scale = 1, rot = 0, className = '' }: { x: number; y: number; scale?: number; rot?: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} className={className}>
      {[0, 72, 144, 216, 288].map(deg => (
        <g key={deg} transform={`rotate(${deg})`}>
          <path
            d="M0,-2 C-6,-6 -7,-14 -2.5,-17.5 L0,-14.5 L2.5,-17.5 C7,-14 6,-6 0,-2 Z"
            fill="url(#fqSakuraPetal)"
            stroke="rgba(190, 24, 93, 0.28)"
            strokeWidth="0.6"
          />
        </g>
      ))}
      <circle cx="0" cy="0" r="3" fill="#9d174d" />
      {[0, 60, 120, 180, 240, 300].map(deg => {
        const rad = (deg * Math.PI) / 180;
        return (
          <g key={deg}>
            <line
              x1={Math.cos(rad) * 1.4}
              y1={Math.sin(rad) * 1.4}
              x2={Math.cos(rad) * 4.5}
              y2={Math.sin(rad) * 4.5}
              stroke="#fff1f6"
              strokeWidth="0.6"
            />
            <circle cx={Math.cos(rad) * 4.8} cy={Math.sin(rad) * 4.8} r="0.85" fill="#fde047" />
          </g>
        );
      })}
    </g>
  );
}

/**
 * Corner cherry blossom branches & fallen petals for the Cherry Blossom theme.
 * Sits statically at zero CPU idle cost and sways gently on periodic bursts,
 * staying non-interactive above the player dock without obstructing controls.
 */
export const SakuraDecor: React.FC<{ isLight?: boolean }> = React.memo(({ isLight = true }) => {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let next = 0;
    let off = 0;
    const burst = () => {
      const el = rootRef.current;
      if (el && !document.hidden) {
        el.classList.add('is-active');
        off = window.setTimeout(() => el.classList.remove('is-active'), 2600);
      }
      next = window.setTimeout(burst, 9500 + Math.random() * 6500);
    };
    next = window.setTimeout(burst, 2200);
    return () => {
      window.clearTimeout(next);
      window.clearTimeout(off);
    };
  }, []);

  return (
    <div ref={rootRef} className="fq-sakura-decor">
      <style>{`
        .fq-sakura-branch-right {
          position: fixed;
          right: 10px;
          bottom: var(--playerbar-height, 104px);
          pointer-events: none;
          filter: ${isLight ? 'drop-shadow(0 6px 14px rgba(157, 23, 77, 0.14))' : 'drop-shadow(0 6px 16px rgba(255, 108, 168, 0.24))'};
          transform-origin: bottom right;
        }
        .fq-sakura-branch-left {
          position: fixed;
          left: 8px;
          bottom: var(--playerbar-height, 104px);
          pointer-events: none;
          opacity: 0.92;
          filter: ${isLight ? 'drop-shadow(0 5px 12px rgba(157, 23, 77, 0.12))' : 'drop-shadow(0 5px 14px rgba(255, 108, 168, 0.22))'};
          transform-origin: bottom left;
        }
        .fq-sakura-decor.is-active .fq-sakura-branch-right {
          animation: fqSakuraSwayR 2.5s ease-in-out 1;
        }
        .fq-sakura-decor.is-active .fq-sakura-branch-left {
          animation: fqSakuraSwayL 2.4s ease-in-out 0.2s 1;
        }
        .fq-sakura-decor.is-active .fq-sakura-bloom {
          animation: fqSakuraBloom 2.2s ease-in-out 1;
          transform-box: fill-box;
          transform-origin: center;
        }
        @keyframes fqSakuraSwayR {
          0%, 100% { transform: rotate(0deg); }
          40% { transform: rotate(-1.6deg); }
          75% { transform: rotate(0.9deg); }
        }
        @keyframes fqSakuraSwayL {
          0%, 100% { transform: rotate(0deg); }
          45% { transform: rotate(1.5deg); }
          80% { transform: rotate(-0.7deg); }
        }
        @keyframes fqSakuraBloom {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          .fq-sakura-decor.is-active .fq-sakura-branch-right,
          .fq-sakura-decor.is-active .fq-sakura-branch-left,
          .fq-sakura-decor.is-active .fq-sakura-bloom {
            animation: none !important;
          }
        }
        @media (max-width: 820px) {
          .fq-sakura-branch-right { transform: scale(0.78); transform-origin: bottom right; right: 6px; }
          .fq-sakura-branch-left { display: none; }
        }
      `}</style>

      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <linearGradient id="fqSakuraPetal" x1="0" y1="0" x2="0" y2="-18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isLight ? '#ffe7f0' : '#fff0f7'} />
            <stop offset="55%" stopColor={isLight ? '#f9a8d4' : '#fbcfe8'} />
            <stop offset="100%" stopColor={isLight ? '#ec4899' : '#ff6ca8'} />
          </linearGradient>
        </defs>
      </svg>

      {/* Bottom-left sakura sprig & resting petals */}
      <div className="fq-sakura-branch-left">
        <svg width="112" height="68" viewBox="0 0 112 68" fill="none">
          <path d="M2 66 C22 50, 48 40, 82 26" stroke={isLight ? '#7c3d56' : '#a85d7b'} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M36 47 C44 34, 52 24, 62 15" stroke={isLight ? '#8a4762' : '#b76b89'} strokeWidth="2.1" strokeLinecap="round" />
          <ellipse cx="76" cy="21" rx="6" ry="3.2" transform="rotate(-24 76 21)" fill="#f472b6" opacity="0.88" />
          <ellipse cx="90" cy="60" rx="4.5" ry="2.6" transform="rotate(14 90 60)" fill="#f9a8d4" opacity="0.85" />
          <ellipse cx="66" cy="62" rx="4" ry="2.3" transform="rotate(-18 66 62)" fill="#fda4af" opacity="0.82" />
          <Blossom x={82} y={26} scale={0.9} rot={18} className="fq-sakura-bloom" />
          <Blossom x={60} y={18} scale={0.72} rot={-12} />
          <Blossom x={34} y={47} scale={0.85} rot={26} className="fq-sakura-bloom" />
        </svg>
      </div>

      {/* Bottom-right flowering cherry blossom bough */}
      <div className="fq-sakura-branch-right">
        <svg width="164" height="108" viewBox="0 0 164 108" fill="none">
          <path d="M162 104 C132 82, 102 64, 52 44 C34 37, 20 26, 12 18" stroke={isLight ? '#743750' : '#a85d7b'} strokeWidth="4" strokeLinecap="round" />
          <path d="M108 68 C100 48, 86 30, 74 16" stroke={isLight ? '#84435d' : '#b76b89'} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M72 52 C56 64, 42 74, 28 80" stroke={isLight ? '#84435d' : '#b76b89'} strokeWidth="2.2" strokeLinecap="round" />
          {/* Rose buds */}
          <path d="M12 18 C8 12, 13 6, 18 11 C21 14, 17 19, 12 18 Z" fill="#ec4899" />
          <path d="M28 80 C22 83, 22 90, 29 89 C33 88, 32 82, 28 80 Z" fill="#f472b6" />
          {/* Resting fallen petals */}
          <ellipse cx="56" cy="98" rx="5.5" ry="3" transform="rotate(-12 56 98)" fill="#f472b6" opacity="0.85" />
          <ellipse cx="88" cy="100" rx="5" ry="2.7" transform="rotate(20 88 100)" fill="#f9a8d4" opacity="0.88" />
          <ellipse cx="118" cy="96" rx="4.5" ry="2.5" transform="rotate(-8 118 96)" fill="#fda4af" opacity="0.85" />
          {/* Layered 5-petal blossoms */}
          <Blossom x={74} y={20} scale={0.95} rot={-14} className="fq-sakura-bloom" />
          <Blossom x={46} y={42} scale={1.12} rot={16} className="fq-sakura-bloom" />
          <Blossom x={108} y={66} scale={1.06} rot={8} className="fq-sakura-bloom" />
          <Blossom x={136} y={84} scale={0.86} rot={-20} />
          <Blossom x={82} y={56} scale={0.78} rot={32} />
        </svg>
      </div>
    </div>
  );
});

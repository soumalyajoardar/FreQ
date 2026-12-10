import React, { useEffect, useRef } from 'react';

// The snowmen and the little snow bank in the corners.
// They sit perfectly still and play a short wave / blink / twinkle every so often,
// instead of animating forever. Idle cost is zero; it only animates in bursts.
export const ChristmasDecor: React.FC<{ isLight: boolean }> = React.memo(({ isLight }) => {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let next = 0;
    let off = 0;
    const burst = () => {
      const el = rootRef.current;
      if (el && !document.hidden) {
        el.classList.add('is-active');
        off = window.setTimeout(() => el.classList.remove('is-active'), 2200);
      }
      next = window.setTimeout(burst, 9000 + Math.random() * 7000);
    };
    next = window.setTimeout(burst, 2500);
    return () => {
      window.clearTimeout(next);
      window.clearTimeout(off);
    };
  }, []);

  const snowFill = isLight ? '#ffffff' : '#f8fafc';
  const snowShade = isLight ? '#dbeafe' : '#cbd5e1';
  const outlineStroke = isLight ? 'rgba(148, 163, 184, 0.55)' : 'rgba(255, 255, 255, 0.35)';

  return (
    <div ref={rootRef} className="fq-xmas-decor">
      <style>{`
        .fq-xmas-snowmen {
          position: fixed;
          right: 18px;
          bottom: var(--playerbar-height, 84px);
          display: flex;
          align-items: flex-end;
          gap: 6px;
          pointer-events: none;
          filter: drop-shadow(0 8px 18px rgba(0, 0, 0, 0.25));
        }
        .fq-xmas-bank-left {
          position: fixed;
          left: 4px;
          bottom: var(--playerbar-height, 84px);
          pointer-events: none;
          opacity: 0.92;
        }
        /* Nothing runs until .is-active is added for a couple of seconds. */
        .fq-xmas-bob, .fq-xmas-bob-buddy { transform-origin: bottom center; }
        .fq-xmas-arm { transform-origin: 68px 66px; }
        .fq-xmas-eye { transform-box: fill-box; transform-origin: center; }
        .fq-xmas-decor.is-active .fq-xmas-bob { animation: fqXmasBob 1.8s ease-in-out 1; }
        .fq-xmas-decor.is-active .fq-xmas-bob-buddy { animation: fqXmasBob 1.6s ease-in-out 0.3s 1; }
        .fq-xmas-decor.is-active .fq-xmas-arm { animation: fqXmasWave 1.8s ease-in-out 1; }
        .fq-xmas-decor.is-active .fq-xmas-eye { animation: fqXmasBlink 1.6s ease-in-out 1; }
        .fq-xmas-decor.is-active .fq-xmas-star { animation: fqXmasTwinkle 1.4s ease-in-out 1; }
        @keyframes fqXmasBob {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-2.5px) rotate(1.2deg); }
        }
        @keyframes fqXmasWave {
          0%, 100% { transform: rotate(0deg); }
          30% { transform: rotate(-16deg); }
          55% { transform: rotate(6deg); }
          80% { transform: rotate(-12deg); }
        }
        @keyframes fqXmasBlink {
          0%, 40%, 100% { transform: scaleY(1); }
          20%, 60% { transform: scaleY(0.12); }
        }
        @keyframes fqXmasTwinkle {
          0%, 100% { opacity: 0.55; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.18); }
        }
        @media (max-width: 820px) {
          .fq-xmas-snowmen { transform: scale(0.8); transform-origin: bottom right; right: 12px; }
          .fq-xmas-bank-left { display: none; }
        }
      `}</style>

      {/* Left corner snowy drift & miniature festive pine */}
      <div className="fq-xmas-bank-left">
        <svg width="96" height="36" viewBox="0 0 96 36" fill="none">
          <path d="M4 36 C12 20, 32 18, 48 26 C60 19, 78 21, 92 36 Z" fill={snowFill} stroke={outlineStroke} strokeWidth="1" />
          <polygon points="24,25 32,7 40,25" fill="#15803d" />
          <polygon points="26,18 32,4 38,18" fill="#16a34a" />
          <circle cx="32" cy="4" r="2.2" fill="#facc15" className="fq-xmas-star" />
          <circle cx="29" cy="15" r="1.4" fill="#ef4444" />
          <circle cx="35" cy="20" r="1.4" fill="var(--accent-vivid, var(--accent-cyan))" />
        </svg>
      </div>

      {/* Right corner: snowman and mini snowman buddy */}
      <div className="fq-xmas-snowmen">
        <svg width="46" height="62" viewBox="0 0 60 80" fill="none" className="fq-xmas-bob-buddy">
          <ellipse cx="30" cy="75" rx="22" ry="5" fill={snowShade} opacity="0.85" />
          <circle cx="30" cy="56" r="16" fill={snowFill} stroke={outlineStroke} strokeWidth="1.2" />
          <circle cx="30" cy="33" r="12" fill={snowFill} stroke={outlineStroke} strokeWidth="1.2" />
          <rect x="20" y="42" width="20" height="5" rx="2.5" fill="var(--accent-vivid, var(--accent-cyan))" />
          <rect x="33" y="45" width="5" height="10" rx="2.2" fill="var(--accent-vivid, var(--accent-cyan))" />
          <circle cx="25.5" cy="31" r="1.6" fill="#1e293b" className="fq-xmas-eye" />
          <circle cx="34.5" cy="31" r="1.6" fill="#1e293b" className="fq-xmas-eye" />
          <polygon points="30,33 38,35 30,36.5" fill="#f97316" />
          <path d="M18 27 C19 14, 41 14, 42 27 Z" fill="#dc2626" />
          <rect x="17" y="24" width="26" height="5" rx="2.5" fill={snowFill} stroke={outlineStroke} strokeWidth="0.9" />
          <circle cx="30" cy="14" r="3.6" fill={snowFill} stroke={outlineStroke} strokeWidth="0.9" />
        </svg>

        <svg width="74" height="92" viewBox="0 0 96 116" fill="none" className="fq-xmas-bob">
          <path d="M8 116 C16 101, 40 99, 52 104 C64 98, 84 102, 92 116 Z" fill={snowFill} stroke={outlineStroke} strokeWidth="1.2" />
          <circle cx="16" cy="40" r="2" fill="#fde047" className="fq-xmas-star" />
          <circle cx="82" cy="30" r="1.8" fill="#bae6fd" className="fq-xmas-star" />
          <path d="M29 67 L12 58 M18 61 L14 53" stroke="#78350f" strokeWidth="2.6" strokeLinecap="round" />
          <g className="fq-xmas-arm">
            <path d="M67 67 L84 53 M78 58 L83 49" stroke="#78350f" strokeWidth="2.6" strokeLinecap="round" />
          </g>
          <circle cx="48" cy="87" r="22" fill={snowFill} stroke={outlineStroke} strokeWidth="1.3" />
          <circle cx="48" cy="59" r="16.5" fill={snowFill} stroke={outlineStroke} strokeWidth="1.3" />
          <circle cx="48" cy="36" r="12.5" fill={snowFill} stroke={outlineStroke} strokeWidth="1.3" />
          <circle cx="48" cy="57" r="2.1" fill="#1e293b" />
          <circle cx="48" cy="65" r="2.1" fill="#1e293b" />
          <circle cx="48" cy="81" r="2.1" fill="#1e293b" />
          <rect x="34" y="45" width="28" height="6.5" rx="3.2" fill="#ef4444" />
          <rect x="38" y="49" width="7" height="16" rx="3" fill="#ef4444" />
          <rect x="38" y="54" width="7" height="3" fill="#ffffff" opacity="0.85" />
          <circle cx="43.2" cy="33" r="1.8" fill="#0f172a" className="fq-xmas-eye" />
          <circle cx="52.8" cy="33" r="1.8" fill="#0f172a" className="fq-xmas-eye" />
          <polygon points="48,35.5 59,37.8 48,39.4" fill="#f97316" />
          <path d="M43 41.5 Q48 45 53 41.5" stroke="#0f172a" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <g transform="rotate(-7 48 25)">
            <rect x="31" y="22" width="34" height="4.5" rx="2.2" fill="#1e293b" />
            <rect x="37" y="7" width="22" height="16" rx="3" fill="#0f172a" />
            <rect x="37" y="18" width="22" height="4" fill="#ef4444" />
            <ellipse cx="56" cy="20" rx="3.5" ry="1.8" fill="#22c55e" transform="rotate(-24 56 20)" />
            <circle cx="54.5" cy="21" r="1.8" fill="#ef4444" />
          </g>
        </svg>
      </div>
    </div>
  );
});

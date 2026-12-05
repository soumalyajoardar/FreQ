import React, { useEffect, useRef, useState } from 'react';
import { CHRISTMAS_EVENT, MODE_EVENT, getChristmasEnabled, resolveColorMode } from '../services/theme';
import { useHyperMode, useLowPowerMode } from '../services/powerMode';

interface Flake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  speedX: number;
  phase: number;
  freq: number;
  alpha: number;
  crystal: boolean;
  rot: number;
  rotSpeed: number;
}

function drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineWidth = Math.max(0.8, r * 0.28);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 3; i += 1) {
    const angle = (i * Math.PI) / 3;
    const dx = Math.cos(angle) * r;
    const dy = Math.sin(angle) * r;
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
  }
  ctx.stroke();
  ctx.restore();
}

export const ChristmasOverlay: React.FC = React.memo(() => {
  const [enabled, setEnabled] = useState<boolean>(() => getChristmasEnabled());
  const [isLight, setIsLight] = useState<boolean>(() => resolveColorMode() === 'light');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  const hyperMode = useHyperMode();
  const lowPower = useLowPowerMode();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onXmas = () => setEnabled(getChristmasEnabled());
    const onMode = () => setIsLight(resolveColorMode() === 'light');
    window.addEventListener(CHRISTMAS_EVENT, onXmas);
    window.addEventListener(MODE_EVENT, onMode);

    let mq: MediaQueryList | null = null;
    const onMotion = () => {
      if (mq) setReducedMotion(mq.matches);
    };
    try {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      mq.addEventListener('change', onMotion);
    } catch {}

    return () => {
      window.removeEventListener(CHRISTMAS_EVENT, onXmas);
      window.removeEventListener(MODE_EVENT, onMode);
      try {
        mq?.removeEventListener('change', onMotion);
      } catch {}
    };
  }, []);

  const active = enabled && !hyperMode && !lowPower && !reducedMotion;

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let flakes: Flake[] = [];

    const makeFlake = (randomY = false): Flake => {
      const crystal = Math.random() < 0.22;
      const depth = 0.4 + Math.random() * 0.6;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -12 - Math.random() * 30,
        r: crystal ? (3.2 + depth * 2.8) : (1.2 + depth * 2.4),
        speedY: 22 + depth * 42,
        speedX: (Math.random() - 0.5) * 14,
        phase: Math.random() * Math.PI * 2,
        freq: 0.7 + Math.random() * 0.9,
        alpha: 0.35 + depth * 0.55,
        crystal,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.9,
      };
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.min(92, Math.max(42, Math.floor((width * height) / 22000)));
      while (flakes.length < targetCount) flakes.push(makeFlake(true));
      if (flakes.length > targetCount) flakes.length = targetCount;
    };

    resize();
    window.addEventListener('resize', resize);

    let last = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      if (document.hidden) {
        last = now;
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        f.y += f.speedY * dt;
        f.x += (f.speedX + Math.sin(elapsed * f.freq + f.phase) * 16) * dt;
        f.rot += f.rotSpeed * dt;

        if (f.y > height + 14) {
          flakes[i] = makeFlake(false);
          continue;
        }
        if (f.x < -16) f.x = width + 14;
        else if (f.x > width + 16) f.x = -14;

        // Soft fade in bottom dock zone so lyrics/player text stays clean.
        const dockFade = f.y > height - 110 ? Math.max(0.18, (height - f.y) / 110) : 1;
        const a = f.alpha * dockFade;

        if (isLight) {
          ctx.fillStyle = i % 3 === 0 ? `rgba(59, 130, 246, ${(a * 0.55).toFixed(3)})` : `rgba(147, 197, 253, ${(a * 0.85).toFixed(3)})`;
          ctx.strokeStyle = `rgba(96, 165, 250, ${(a * 0.72).toFixed(3)})`;
        } else {
          ctx.fillStyle = i % 4 === 0 ? `rgba(186, 230, 253, ${a.toFixed(3)})` : `rgba(255, 255, 255, ${a.toFixed(3)})`;
          ctx.strokeStyle = `rgba(224, 242, 254, ${(a * 0.85).toFixed(3)})`;
        }

        if (f.crystal) {
          drawCrystal(ctx, f.x, f.y, f.r, f.rot);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active, isLight]);

  if (!enabled || hyperMode || lowPower) return null;

  const snowFill = isLight ? '#ffffff' : '#f8fafc';
  const snowShade = isLight ? '#dbeafe' : '#cbd5e1';
  const outlineStroke = isLight ? 'rgba(148, 163, 184, 0.55)' : 'rgba(255, 255, 255, 0.35)';

  return (
    <div className="fq-xmas-layer" aria-hidden="true">
      <style>{`
        .fq-xmas-layer {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 42;
          overflow: hidden;
        }
        .fq-xmas-snowmen {
          position: fixed;
          right: 22px;
          bottom: calc(var(--playerbar-height, 92px) - 2px);
          display: flex;
          align-items: flex-end;
          gap: 6px;
          pointer-events: none;
          filter: drop-shadow(0 8px 18px rgba(0, 0, 0, 0.25));
        }
        .fq-xmas-bank-left {
          position: fixed;
          left: 10px;
          bottom: calc(var(--playerbar-height, 92px) - 2px);
          pointer-events: none;
          opacity: 0.92;
        }
        .fq-xmas-bob {
          transform-origin: bottom center;
          animation: fqXmasBob 3.6s ease-in-out infinite;
        }
        .fq-xmas-bob-buddy {
          transform-origin: bottom center;
          animation: fqXmasBob 3.1s ease-in-out 0.7s infinite;
        }
        .fq-xmas-arm {
          transform-origin: 68px 66px;
          animation: fqXmasWave 2.6s ease-in-out infinite;
        }
        .fq-xmas-eye {
          transform-box: fill-box;
          transform-origin: center;
          animation: fqXmasBlink 5.2s ease-in-out infinite;
        }
        .fq-xmas-star {
          animation: fqXmasTwinkle 2.4s ease-in-out infinite;
        }
        .fq-xmas-star.s2 {
          animation-delay: 1.1s;
        }
        @keyframes fqXmasBob {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-2.5px) rotate(1.2deg); }
        }
        @keyframes fqXmasWave {
          0%, 100% { transform: rotate(0deg); }
          45% { transform: rotate(-16deg); }
          75% { transform: rotate(6deg); }
        }
        @keyframes fqXmasBlink {
          0%, 92%, 100% { transform: scaleY(1); }
          96% { transform: scaleY(0.12); }
        }
        @keyframes fqXmasTwinkle {
          0%, 100% { opacity: 0.45; transform: scale(0.9); }
          50% { opacity: 1; transform: scale(1.18); }
        }
        @media (max-width: 820px) {
          .fq-xmas-snowmen { transform: scale(0.8); transform-origin: bottom right; right: 12px; }
          .fq-xmas-bank-left { display: none; }
        }
      `}</style>

      {!reducedMotion && <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%' }} />}

      {/* Left corner snowy drift & miniature festive pine */}
      <div className="fq-xmas-bank-left">
        <svg width="96" height="36" viewBox="0 0 96 36" fill="none">
          <path
            d="M4 36 C12 20, 32 18, 48 26 C60 19, 78 21, 92 36 Z"
            fill={snowFill}
            stroke={outlineStroke}
            strokeWidth="1"
          />
          <polygon points="24,25 32,7 40,25" fill="#15803d" />
          <polygon points="26,18 32,4 38,18" fill="#16a34a" />
          <circle cx="32" cy="4" r="2.2" fill="#facc15" className="fq-xmas-star" />
          <circle cx="29" cy="15" r="1.4" fill="#ef4444" />
          <circle cx="35" cy="20" r="1.4" fill="var(--accent-vivid, var(--accent-cyan))" />
        </svg>
      </div>

      {/* Right corner cozy Snowman + Mini Snowman Buddy */}
      <div className="fq-xmas-snowmen">
        {/* Mini Snowman Buddy with knit beanie */}
        <svg width="46" height="62" viewBox="0 0 60 80" fill="none" className="fq-xmas-bob-buddy">
          <ellipse cx="30" cy="75" rx="22" ry="5" fill={snowShade} opacity="0.85" />
          <circle cx="30" cy="56" r="16" fill={snowFill} stroke={outlineStroke} strokeWidth="1.2" />
          <circle cx="30" cy="33" r="12" fill={snowFill} stroke={outlineStroke} strokeWidth="1.2" />
          {/* Scarf */}
          <rect x="20" y="42" width="20" height="5" rx="2.5" fill="var(--accent-vivid, var(--accent-cyan))" />
          <rect x="33" y="45" width="5" height="10" rx="2.2" fill="var(--accent-vivid, var(--accent-cyan))" />
          {/* Face */}
          <circle cx="25.5" cy="31" r="1.6" fill="#1e293b" className="fq-xmas-eye" />
          <circle cx="34.5" cy="31" r="1.6" fill="#1e293b" className="fq-xmas-eye" />
          <polygon points="30,33 38,35 30,36.5" fill="#f97316" />
          {/* Santa / Holiday Beanie */}
          <path d="M18 27 C19 14, 41 14, 42 27 Z" fill="#dc2626" />
          <rect x="17" y="24" width="26" height="5" rx="2.5" fill={snowFill} stroke={outlineStroke} strokeWidth="0.9" />
          <circle cx="30" cy="14" r="3.6" fill={snowFill} stroke={outlineStroke} strokeWidth="0.9" />
        </svg>

        {/* Main Hero Snowman with waving twig arm, scarf & top hat */}
        <svg width="74" height="92" viewBox="0 0 96 116" fill="none" className="fq-xmas-bob">
          {/* Snow drift base */}
          <path d="M8 116 C16 101, 40 99, 52 104 C64 98, 84 102, 92 116 Z" fill={snowFill} stroke={outlineStroke} strokeWidth="1.2" />
          {/* Twinkle sparkles */}
          <circle cx="16" cy="40" r="2" fill="#fde047" className="fq-xmas-star" />
          <circle cx="82" cy="30" r="1.8" fill="#bae6fd" className="fq-xmas-star s2" />
          {/* Left twig arm */}
          <path d="M29 67 L12 58 M18 61 L14 53" stroke="#78350f" strokeWidth="2.6" strokeLinecap="round" />
          {/* Right waving twig arm */}
          <g className="fq-xmas-arm">
            <path d="M67 67 L84 53 M78 58 L83 49" stroke="#78350f" strokeWidth="2.6" strokeLinecap="round" />
          </g>
          {/* Snowballs */}
          <circle cx="48" cy="87" r="22" fill={snowFill} stroke={outlineStroke} strokeWidth="1.3" />
          <circle cx="48" cy="59" r="16.5" fill={snowFill} stroke={outlineStroke} strokeWidth="1.3" />
          <circle cx="48" cy="36" r="12.5" fill={snowFill} stroke={outlineStroke} strokeWidth="1.3" />
          {/* Coal buttons */}
          <circle cx="48" cy="57" r="2.1" fill="#1e293b" />
          <circle cx="48" cy="65" r="2.1" fill="#1e293b" />
          <circle cx="48" cy="81" r="2.1" fill="#1e293b" />
          {/* Holiday Scarf */}
          <rect x="34" y="45" width="28" height="6.5" rx="3.2" fill="#ef4444" />
          <rect x="38" y="49" width="7" height="16" rx="3" fill="#ef4444" />
          <rect x="38" y="54" width="7" height="3" fill="#ffffff" opacity="0.85" />
          {/* Eyes, carrot nose & smile */}
          <circle cx="43.2" cy="33" r="1.8" fill="#0f172a" className="fq-xmas-eye" />
          <circle cx="52.8" cy="33" r="1.8" fill="#0f172a" className="fq-xmas-eye" />
          <polygon points="48,35.5 59,37.8 48,39.4" fill="#f97316" />
          <path d="M43 41.5 Q48 45 53 41.5" stroke="#0f172a" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          {/* Jaunty Top Hat + Holly Berry */}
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

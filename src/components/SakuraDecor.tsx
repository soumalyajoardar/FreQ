import React, { useEffect, useId, useState } from 'react';
import type { CustomThemeDecor, CustomThemeDecorType } from '../services/theme';

interface DecorPalette {
  petal: string;
  accent: string;
  branch: string;
  core: string;
  opacity: number;
}

const DEFAULT_DECOR_PALETTES: Record<Exclude<CustomThemeDecorType, 'none'>, { petal: string; accent: string; branchLight: string; branchDark: string; core: string }> = {
  sakura: { petal: '#f9a8d4', accent: '#fde047', branchLight: '#7c3d56', branchDark: '#a85d7b', core: '#9d174d' },
  roses: { petal: '#f43f5e', accent: '#fde047', branchLight: '#15803d', branchDark: '#4ade80', core: '#881337' },
  leaves: { petal: '#22c55e', accent: '#a3e635', branchLight: '#3f6212', branchDark: '#65a30d', core: '#166534' },
  stars: { petal: '#facc15', accent: '#e0f2fe', branchLight: '#6366f1', branchDark: '#a5b4fc', core: '#fef08a' },
  embers: { petal: '#ff5e36', accent: '#fbbf24', branchLight: '#7c2d12', branchDark: '#c2410c', core: '#fff7ed' },
};

function resolvePalette(type: Exclude<CustomThemeDecorType, 'none'>, isLight: boolean, decor?: CustomThemeDecor): DecorPalette {
  const base = DEFAULT_DECOR_PALETTES[type];
  return {
    petal: decor?.petalColor || base.petal,
    accent: decor?.accentColor || base.accent,
    branch: decor?.branchColor || (isLight ? base.branchLight : base.branchDark),
    core: decor?.accentColor || base.core,
    opacity: decor?.opacity ?? 0.9,
  };
}

function Blossom({
  x,
  y,
  scale = 1,
  rotate = 0,
  sway = false,
  palette,
  gradId,
}: {
  x: number;
  y: number;
  scale?: number;
  rotate?: number;
  sway?: boolean;
  palette: DecorPalette;
  gradId: string;
}) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotate}) scale(${scale})`}>
      <g className={sway ? 'fq-sakura-flower-sway' : undefined}>
        {[0, 72, 144, 216, 288].map((deg) => (
          <path
            key={deg}
            d="M0,-2 C-7,-7 -8,-16 -3,-20 L0,-17 L3,-20 C8,-16 7,-7 0,-2 Z"
            fill={`url(#${gradId})`}
            stroke="rgba(255, 255, 255, 0.28)"
            strokeWidth="0.65"
            transform={`rotate(${deg})`}
          />
        ))}
        <circle cx="0" cy="0" r="3" fill={palette.core} />
        {[0, 51, 102, 153, 204, 255, 306].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <g key={deg}>
              <line
                x1={Math.cos(rad) * 1.4}
                y1={Math.sin(rad) * 1.4}
                x2={Math.cos(rad) * 4.6}
                y2={Math.sin(rad) * 4.6}
                stroke={palette.accent}
                strokeWidth="0.7"
                strokeOpacity="0.85"
              />
              <circle cx={Math.cos(rad) * 4.8} cy={Math.sin(rad) * 4.8} r="0.85" fill={palette.accent} />
            </g>
          );
        })}
      </g>
    </g>
  );
}

function RoseBloom({
  x,
  y,
  scale = 1,
  rotate = 0,
  sway = false,
  palette,
}: {
  x: number;
  y: number;
  scale?: number;
  rotate?: number;
  sway?: boolean;
  palette: DecorPalette;
}) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotate}) scale(${scale})`}>
      <g className={sway ? 'fq-sakura-flower-sway' : undefined}>
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <ellipse
            key={deg}
            cx="0"
            cy="-10"
            rx="6.2"
            ry="9"
            fill={palette.petal}
            fillOpacity="0.88"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="0.6"
            transform={`rotate(${deg})`}
          />
        ))}
        {[30, 150, 270].map((deg) => (
          <ellipse
            key={deg}
            cx="0"
            cy="-5"
            rx="4.2"
            ry="5.5"
            fill={palette.petal}
            stroke={palette.accent}
            strokeOpacity="0.4"
            strokeWidth="0.6"
            transform={`rotate(${deg})`}
          />
        ))}
        <circle cx="0" cy="0" r="3.6" fill={palette.accent} />
      </g>
    </g>
  );
}

function SparkStar({ x, y, r, color, glow }: { x: number; y: number; r: number; color: string; glow: string }) {
  const inner = r * 0.28;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <circle cx="0" cy="0" r={r * 0.72} fill={glow} opacity="0.24" />
      <path
        d={`M0,${-r} L${inner},${-inner} L${r},0 L${inner},${inner} L0,${r} L${-inner},${inner} L${-r},0 L${-inner},${-inner} Z`}
        fill={color}
      />
    </g>
  );
}

export const SakuraDecor: React.FC<{ isLight: boolean; decor?: CustomThemeDecor }> = React.memo(({ isLight, decor }) => {
  const [swaying, setSwaying] = useState(false);
  const uid = useId().replace(/:/g, '');
  const gradId = `fqDecorGrad-${uid}`;
  const type = decor?.type ?? 'sakura';

  useEffect(() => {
    if (type === 'none') return;
    let timer: number | null = null;
    let endTimer: number | null = null;
    const schedule = () => {
      const wait = 20000 + Math.random() * 20000;
      timer = window.setTimeout(() => {
        setSwaying(true);
        endTimer = window.setTimeout(() => {
          setSwaying(false);
          schedule();
        }, 7200);
      }, wait);
    };
    const initial = window.setTimeout(() => {
      setSwaying(true);
      endTimer = window.setTimeout(() => {
        setSwaying(false);
        schedule();
      }, 6500);
    }, 1800);

    return () => {
      window.clearTimeout(initial);
      if (timer) window.clearTimeout(timer);
      if (endTimer) window.clearTimeout(endTimer);
    };
  }, [type]);

  if (type === 'none') return null;
  const p = resolvePalette(type, isLight, decor);

  return (
    <div
      className={`fq-sakura-decor ${swaying ? 'is-swaying' : ''}`}
      data-decor-type={type}
      style={{ opacity: p.opacity }}
      aria-hidden="true"
    >
      <style>{`
        .fq-sakura-decor {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 43;
          overflow: hidden;
        }
        .fq-sakura-defs {
          position: absolute;
          width: 0;
          height: 0;
          pointer-events: none;
        }
        .fq-sakura-branch-bl {
          position: absolute;
          left: 0;
          bottom: 0;
          transform-origin: bottom left;
        }
        .fq-sakura-branch-tr {
          position: absolute;
          right: 0;
          bottom: 0;
          transform-origin: bottom right;
        }
        .fq-sakura-decor.is-swaying .fq-sakura-branch-bl,
        .fq-sakura-decor.is-swaying .fq-sakura-branch-tr {
          animation: fqSakuraBranchSway 7s ease-in-out both;
        }
        .fq-sakura-decor.is-swaying .fq-sakura-flower-sway {
          animation: fqSakuraBloomBob 4.2s ease-in-out infinite;
        }
        @keyframes fqSakuraBranchSway {
          0%   { transform: rotate(0deg); }
          30%  { transform: rotate(1.3deg); }
          68%  { transform: rotate(-1.05deg); }
          100% { transform: rotate(0deg); }
        }
        @keyframes fqSakuraBloomBob {
          0%, 100% { transform: rotate(-2.5deg) translateY(0); }
          50%      { transform: rotate(3deg) translateY(-1.5px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .fq-sakura-decor.is-swaying .fq-sakura-branch-bl,
          .fq-sakura-decor.is-swaying .fq-sakura-branch-tr,
          .fq-sakura-decor.is-swaying .fq-sakura-flower-sway {
            animation: none;
          }
        }
      `}</style>

      <svg className="fq-sakura-defs" width="0" height="0">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={p.petal} />
            <stop offset="55%" stopColor={p.petal} stopOpacity="0.82" />
            <stop offset="100%" stopColor={p.accent} stopOpacity="0.72" />
          </linearGradient>
        </defs>
      </svg>

      {type === 'stars' ? (
        <>
          <div className="fq-sakura-branch-bl">
            <svg width="136" height="84" viewBox="0 0 136 84" fill="none">
              <path d="M12 72 L38 48 L72 56 L104 28" stroke={p.branch} strokeOpacity="0.45" strokeWidth="1.4" strokeDasharray="3 3" />
              <SparkStar x={20} y={64} r={10} color={p.petal} glow={p.accent} />
              <SparkStar x={42} y={46} r={7} color={p.accent} glow={p.petal} />
              <SparkStar x={74} y={58} r={9} color={p.petal} glow={p.accent} />
              <SparkStar x={106} y={30} r={6} color={p.accent} glow={p.petal} />
            </svg>
          </div>
          <div className="fq-sakura-branch-tr">
            <svg width="170" height="106" viewBox="0 0 170 106" fill="none">
              <path d="M156 90 L118 62 L84 72 L46 34" stroke={p.branch} strokeOpacity="0.45" strokeWidth="1.4" strokeDasharray="3 3" />
              <SparkStar x={146} y={84} r={12} color={p.petal} glow={p.accent} />
              <SparkStar x={118} y={58} r={8.5} color={p.accent} glow={p.petal} />
              <SparkStar x={82} y={72} r={7} color={p.petal} glow={p.accent} />
              <SparkStar x={46} y={34} r={10} color={p.petal} glow={p.accent} />
            </svg>
          </div>
        </>
      ) : type === 'embers' ? (
        <>
          <div className="fq-sakura-branch-bl">
            <svg width="130" height="82" viewBox="0 0 130 82" fill="none">
              <path d="M8 78 C20 56, 40 48, 52 24" stroke={p.branch} strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />
              <path d="M24 78 C36 62, 58 58, 76 42" stroke={p.petal} strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
              <SparkStar x={54} y={24} r={6} color={p.accent} glow={p.petal} />
              <circle cx="38" cy="48" r="3" fill={p.petal} opacity="0.85" />
              <circle cx="76" cy="42" r="2.6" fill={p.accent} opacity="0.9" />
            </svg>
          </div>
          <div className="fq-sakura-branch-tr">
            <svg width="160" height="104" viewBox="0 0 160 104" fill="none">
              <path d="M152 100 C132 76, 102 68, 78 36" stroke={p.branch} strokeWidth="2.8" strokeLinecap="round" opacity="0.75" />
              <path d="M126 100 C112 78, 90 74, 58 64" stroke={p.petal} strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
              <SparkStar x={78} y={36} r={7.5} color={p.accent} glow={p.petal} />
              <SparkStar x={112} y={76} r={5} color={p.petal} glow={p.accent} />
              <circle cx="58" cy="64" r="3.2" fill={p.petal} opacity="0.88" />
            </svg>
          </div>
        </>
      ) : type === 'leaves' ? (
        <>
          <div className="fq-sakura-branch-bl">
            <svg width="118" height="72" viewBox="0 0 118 72" fill="none">
              <path d="M2 68 C24 52, 50 42, 86 24" stroke={p.branch} strokeWidth="3.0" strokeLinecap="round" />
              <ellipse cx="32" cy="45" rx="10" ry="4.5" transform="rotate(-32 32 45)" fill={p.petal} />
              <ellipse cx="54" cy="36" rx="9" ry="4" transform="rotate(-18 54 36)" fill={p.accent} />
              <ellipse cx="78" cy="24" rx="10.5" ry="4.5" transform="rotate(-26 78 24)" fill={p.petal} />
              <ellipse cx="64" cy="54" rx="8" ry="3.8" transform="rotate(14 64 54)" fill={p.petal} opacity="0.86" />
            </svg>
          </div>
          <div className="fq-sakura-branch-tr">
            <svg width="166" height="108" viewBox="0 0 166 108" fill="none">
              <path d="M164 104 C132 82, 102 64, 52 44 C34 37, 20 26, 12 18" stroke={p.branch} strokeWidth="3.6" strokeLinecap="round" />
              <path d="M108 68 C100 48, 86 30, 74 16" stroke={p.branch} strokeWidth="2.4" strokeLinecap="round" />
              <ellipse cx="122" cy="74" rx="12" ry="5.5" transform="rotate(24 122 74)" fill={p.petal} />
              <ellipse cx="90" cy="40" rx="10.5" ry="4.6" transform="rotate(42 90 40)" fill={p.accent} />
              <ellipse cx="50" cy="44" rx="11" ry="5" transform="rotate(-16 50 44)" fill={p.petal} />
              <ellipse cx="20" cy="24" rx="9.5" ry="4.2" transform="rotate(12 20 24)" fill={p.accent} />
            </svg>
          </div>
        </>
      ) : (
        <>
          <div className="fq-sakura-branch-bl">
            <svg width="112" height="68" viewBox="0 0 112 68" fill="none">
              <path d="M2 66 C22 50, 48 40, 82 26" stroke={p.branch} strokeWidth="3.2" strokeLinecap="round" />
              <path d="M36 47 C44 34, 52 24, 62 15" stroke={p.branch} strokeWidth="2.1" strokeLinecap="round" />
              <ellipse cx="76" cy="21" rx="6" ry="3.2" transform="rotate(-24 76 21)" fill={type === 'roses' ? p.branch : p.petal} opacity="0.88" />
              <ellipse cx="90" cy="60" rx="4.5" ry="2.6" transform="rotate(14 90 60)" fill={p.petal} opacity="0.85" />
              <ellipse cx="66" cy="62" rx="4" ry="2.3" transform="rotate(-18 66 62)" fill={p.petal} opacity="0.82" />
              {type === 'roses' ? (
                <>
                  <RoseBloom x={26} y={48} scale={0.95} rotate={-10} sway palette={p} />
                  <RoseBloom x={62} y={18} scale={0.68} rotate={18} palette={p} />
                  <RoseBloom x={50} y={42} scale={0.82} rotate={8} sway palette={p} />
                </>
              ) : (
                <>
                  <Blossom x={26} y={48} scale={0.92} rotate={-10} sway palette={p} gradId={gradId} />
                  <Blossom x={62} y={18} scale={0.65} rotate={18} palette={p} gradId={gradId} />
                  <Blossom x={50} y={42} scale={0.78} rotate={8} sway palette={p} gradId={gradId} />
                </>
              )}
            </svg>
          </div>
          <div className="fq-sakura-branch-tr">
            <svg width="164" height="108" viewBox="0 0 164 108" fill="none">
              <path d="M162 104 C132 82, 102 64, 52 44 C34 37, 20 26, 12 18" stroke={p.branch} strokeWidth="4" strokeLinecap="round" />
              <path d="M108 68 C100 48, 86 30, 74 16" stroke={p.branch} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M72 52 C56 64, 42 74, 28 80" stroke={p.branch} strokeWidth="2.2" strokeLinecap="round" />
              <ellipse cx="56" cy="98" rx="5.5" ry="3" transform="rotate(-12 56 98)" fill={p.petal} opacity="0.85" />
              <ellipse cx="88" cy="100" rx="5" ry="2.7" transform="rotate(20 88 100)" fill={p.petal} opacity="0.88" />
              <ellipse cx="118" cy="96" rx="4.5" ry="2.5" transform="rotate(-8 118 96)" fill={p.petal} opacity="0.85" />
              {type === 'roses' ? (
                <>
                  <RoseBloom x={136} y={84} scale={1.08} rotate={14} sway palette={p} />
                  <RoseBloom x={106} y={64} scale={0.88} rotate={-16} palette={p} />
                  <RoseBloom x={74} y={24} scale={0.78} rotate={24} sway palette={p} />
                  <RoseBloom x={50} y={44} scale={0.95} rotate={-8} sway palette={p} />
                  <RoseBloom x={34} y={76} scale={0.68} rotate={12} palette={p} />
                </>
              ) : (
                <>
                  <Blossom x={136} y={84} scale={1.05} rotate={14} sway palette={p} gradId={gradId} />
                  <Blossom x={106} y={64} scale={0.85} rotate={-16} palette={p} gradId={gradId} />
                  <Blossom x={74} y={24} scale={0.76} rotate={24} sway palette={p} gradId={gradId} />
                  <Blossom x={50} y={44} scale={0.92} rotate={-8} sway palette={p} gradId={gradId} />
                  <Blossom x={34} y={76} scale={0.64} rotate={12} palette={p} gradId={gradId} />
                </>
              )}
            </svg>
          </div>
        </>
      )}
    </div>
  );
});

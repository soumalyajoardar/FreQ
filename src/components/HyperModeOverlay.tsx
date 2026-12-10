import React from 'react';
import { Zap } from 'lucide-react';
import { useHyperTransition } from '../services/powerMode';

// Deterministic particle field: golden-angle spread so the layout is stable
// between renders. Particles converge to the core on entry and drift back
// out on exit.
const PARTICLES = Array.from({ length: 30 }, (_, i) => {
  const angle = (i * 137.5 * Math.PI) / 180;
  const dist = 24 + ((i * 47) % 48);
  return {
    sx: `${(Math.cos(angle) * dist).toFixed(1)}vw`,
    sy: `${(Math.sin(angle) * dist * 0.62).toFixed(1)}vh`,
    size: 2 + (i % 3),
    delay: (i % 9) * 0.045,
  };
});

// Spectrum bars: tallest in the middle, rippling outward from the core.
const BARS = Array.from({ length: 31 }, (_, i) => {
  const fromCenter = Math.abs(i - 15) / 15;
  return {
    height: Math.round(78 - fromCenter * 48 + ((i * 29) % 13)),
    delay: Math.abs(i - 15) * 0.018,
  };
});

const TITLE = 'HYPER MODE';

export const HyperModeOverlay: React.FC = () => {
  const transition = useHyperTransition();
  if (transition === 'idle') return null;
  const entering = transition === 'entering';

  return (
    <div
      className={`fq-hyper-surge${entering ? ' is-entering' : ' is-exiting'}`}
      data-hyper-transition={transition}
      role="status"
      aria-live="polite"
    >
      <div className="fq-surge-aurora fq-surge-aurora-a" aria-hidden="true" />
      <div className="fq-surge-aurora fq-surge-aurora-b" aria-hidden="true" />
      <div className="fq-surge-tunnel" aria-hidden="true" />

      <div className="fq-surge-particles" aria-hidden="true">
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            className="fq-surge-particle"
            style={{
              width: p.size,
              height: p.size,
              animationDelay: `${p.delay}s`,
              ['--fq-px' as string]: p.sx,
              ['--fq-py' as string]: p.sy,
            }}
          />
        ))}
      </div>

      <div className="fq-surge-beam" aria-hidden="true" />
      <div className="fq-surge-flash" aria-hidden="true" />

      <div className="fq-surge-stage">
        <div className="fq-surge-wave" aria-hidden="true">
          {BARS.map((b, i) => (
            <span
              key={i}
              className="fq-surge-bar"
              style={{ height: `${b.height}px`, animationDelay: `${b.delay}s` }}
            />
          ))}
        </div>

        <div className="fq-surge-core" aria-hidden="true">
          <Zap size={30} strokeWidth={2.1} fill="currentColor" />
        </div>

        <div className="fq-surge-copy">
          <h2 className="fq-surge-title" aria-label="Hyper Mode">
            {TITLE.split('').map((ch, i) => (
              <span key={i} className="fq-surge-char" style={{ animationDelay: `${i * 0.035}s` }} aria-hidden="true">
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            ))}
          </h2>
          <span className="fq-surge-line" aria-hidden="true" />
          <span className="fq-surge-subtitle">
            {entering ? 'Zero-lag performance engaged' : 'Restoring visuals & audio FX'}
          </span>
        </div>
      </div>
    </div>
  );
};

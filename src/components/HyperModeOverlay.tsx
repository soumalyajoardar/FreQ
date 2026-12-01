import React from 'react';
import { Zap } from 'lucide-react';
import { useHyperTransition } from '../services/powerMode';

const SPEED_STREAKS = [
  { top: '10%', left: '5%', width: '210px', delay: '0.02s', rotate: '-19deg' },
  { top: '16%', right: '7%', width: '250px', delay: '0.08s', rotate: '16deg' },
  { top: '24%', left: '12%', width: '185px', delay: '0.14s', rotate: '-12deg' },
  { top: '31%', right: '4%', width: '280px', delay: '0.04s', rotate: '9deg' },
  { top: '39%', left: '2%', width: '260px', delay: '0.11s', rotate: '-6deg' },
  { top: '47%', right: '11%', width: '240px', delay: '0.18s', rotate: '4deg' },
  { top: '53%', left: '8%', width: '270px', delay: '0.06s', rotate: '6deg' },
  { top: '61%', right: '3%', width: '255px', delay: '0.13s', rotate: '-10deg' },
  { top: '69%', left: '14%', width: '220px', delay: '0.20s', rotate: '-16deg' },
  { top: '76%', right: '8%', width: '235px', delay: '0.09s', rotate: '15deg' },
  { top: '84%', left: '6%', width: '200px', delay: '0.16s', rotate: '-20deg' },
  { top: '89%', right: '15%', width: '180px', delay: '0.22s', rotate: '19deg' },
];

export const HyperModeOverlay: React.FC = () => {
  const transition = useHyperTransition();
  if (transition !== 'entering') return null;

  return (
    <div className="fq-hyper-intro" role="status" aria-live="polite">
      <div className="fq-hyper-intro-vignette" aria-hidden="true" />
      <div className="fq-hyper-intro-floor" aria-hidden="true" />
      <div className="fq-hyper-intro-grid" aria-hidden="true" />
      <div className="fq-hyper-intro-flash" aria-hidden="true" />
      <div className="fq-hyper-intro-sweep" aria-hidden="true" />
      <div className="fq-hyper-intro-sweep fq-hyper-intro-sweep-soft" aria-hidden="true" />

      {SPEED_STREAKS.map((s, idx) => (
        <span
          key={idx}
          className="fq-hyper-intro-streak"
          aria-hidden="true"
          style={{
            top: s.top,
            left: s.left,
            right: s.right,
            width: s.width,
            animationDelay: s.delay,
            ['--fq-streak-rot' as string]: s.rotate,
          }}
        />
      ))}

      <div className="fq-hyper-intro-core">
        <div className="fq-hyper-brackets" aria-hidden="true">
          <span className="fq-hyper-bracket tl" />
          <span className="fq-hyper-bracket tr" />
          <span className="fq-hyper-bracket bl" />
          <span className="fq-hyper-bracket br" />
        </div>

        <div className="fq-hyper-intro-rings" aria-hidden="true">
          <span className="fq-hyper-ring fq-hyper-ring-halo" />
          <span className="fq-hyper-ring fq-hyper-ring-turbine" />
          <span className="fq-hyper-ring fq-hyper-ring-outer" />
          <span className="fq-hyper-ring fq-hyper-ring-inner" />
          <span className="fq-hyper-diamond" />
          <span className="fq-hyper-ring-pulse" />
          <span className="fq-hyper-ring-pulse fq-hyper-ring-pulse-2" />
          <span className="fq-hyper-ring-pulse fq-hyper-ring-pulse-3" />
        </div>

        <div className="fq-hyper-intro-emblem">
          <Zap size={36} strokeWidth={2.2} fill="currentColor" />
        </div>

        <div className="fq-hyper-intro-copy">
          <h2 className="fq-hyper-intro-title">ENTERING HYPER MODE</h2>
          <span className="fq-hyper-intro-line" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
};

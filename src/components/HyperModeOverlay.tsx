import React from 'react';
import { Zap } from 'lucide-react';
import { useHyperTransition } from '../services/powerMode';

const SPEED_STREAKS = [
  { top: '12%', left: '6%', width: '190px', delay: '0.04s', rotate: '-18deg' },
  { top: '22%', right: '8%', width: '240px', delay: '0.1s', rotate: '15deg' },
  { top: '34%', left: '3%', width: '260px', delay: '0.01s', rotate: '-9deg' },
  { top: '48%', right: '4%', width: '250px', delay: '0.14s', rotate: '7deg' },
  { top: '64%', left: '7%', width: '230px', delay: '0.07s', rotate: '-12deg' },
  { top: '76%', right: '9%', width: '210px', delay: '0.16s', rotate: '16deg' },
  { top: '87%', left: '16%', width: '170px', delay: '0.12s', rotate: '-15deg' },
];

export const HyperModeOverlay: React.FC = () => {
  const transition = useHyperTransition();
  if (transition !== 'entering') return null;

  return (
    <div className="fq-hyper-intro" role="status" aria-live="polite">
      <div className="fq-hyper-intro-vignette" aria-hidden="true" />
      <div className="fq-hyper-intro-grid" aria-hidden="true" />
      <div className="fq-hyper-intro-flash" aria-hidden="true" />
      <div className="fq-hyper-intro-sweep" aria-hidden="true" />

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
        <div className="fq-hyper-intro-rings" aria-hidden="true">
          <span className="fq-hyper-ring fq-hyper-ring-halo" />
          <span className="fq-hyper-ring fq-hyper-ring-outer" />
          <span className="fq-hyper-ring fq-hyper-ring-inner" />
          <span className="fq-hyper-ring-pulse" />
          <span className="fq-hyper-ring-pulse fq-hyper-ring-pulse-2" />
        </div>
        <div className="fq-hyper-intro-emblem">
          <Zap size={34} strokeWidth={2.3} fill="currentColor" />
        </div>

        <div className="fq-hyper-intro-copy">
          <h2 className="fq-hyper-intro-title">ENTERING HYPER MODE</h2>
        </div>
      </div>
    </div>
  );
};

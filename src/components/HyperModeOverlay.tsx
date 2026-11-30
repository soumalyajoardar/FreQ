import React from 'react';
import { Zap } from 'lucide-react';
import { useHyperTransition } from '../services/powerMode';

const SPEED_STREAKS = [
  { top: '14%', left: '8%', width: '160px', delay: '0.06s', rotate: '-18deg' },
  { top: '26%', right: '10%', width: '210px', delay: '0.12s', rotate: '16deg' },
  { top: '42%', left: '4%', width: '240px', delay: '0.02s', rotate: '-8deg' },
  { top: '58%', right: '6%', width: '220px', delay: '0.16s', rotate: '10deg' },
  { top: '74%', left: '12%', width: '190px', delay: '0.09s', rotate: '-14deg' },
  { top: '84%', right: '14%', width: '170px', delay: '0.18s', rotate: '18deg' },
];

export const HyperModeOverlay: React.FC = () => {
  const transition = useHyperTransition();
  if (transition !== 'entering') return null;

  return (
    <div className="fq-hyper-intro" role="status" aria-live="polite">
      <div className="fq-hyper-intro-grid" aria-hidden="true" />
      <div className="fq-hyper-intro-flash" aria-hidden="true" />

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
          <span className="fq-hyper-ring fq-hyper-ring-outer" />
          <span className="fq-hyper-ring fq-hyper-ring-inner" />
          <span className="fq-hyper-ring-pulse" />
        </div>
        <div className="fq-hyper-intro-emblem">
          <Zap size={32} strokeWidth={2.4} fill="currentColor" />
        </div>

        <div className="fq-hyper-intro-copy">
          <span className="fq-hyper-intro-kicker">GAMING PERFORMANCE LOCK</span>
          <h2 className="fq-hyper-intro-title">ENTERING HYPER MODE</h2>
          <div className="fq-hyper-intro-chips">
            <span>ANIMATIONS OFF</span>
            <span>GLASS &amp; CANVAS OFF</span>
            <span>AUDIO DSP BYPASSED</span>
          </div>
        </div>
      </div>
    </div>
  );
};

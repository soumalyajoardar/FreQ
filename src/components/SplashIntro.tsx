import React, { useEffect, useState } from 'react';

/**
 * Branded startup animation (about 5 seconds): the FreQ logo mark pops in
 * with a soft accent glow, the wordmark rises, and the equalizer bars bounce
 * under "FreQ by Origin Studios" — then the whole layer fades out.
 * Purely visual (pointer-events: none) and honouring reduced-motion via CSS.
 */
export const SplashIntro: React.FC = () => {
  const [phase, setPhase] = useState<'in' | 'out' | 'gone'>('in');

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase('out'), 4500);
    const t2 = window.setTimeout(() => setPhase('gone'), 5000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (phase === 'gone') return null;

  return (
    <div className={`fq-splash${phase === 'out' ? ' is-out' : ''}`} aria-hidden="true">
      <div className="fq-splash-glow" />
      <div className="fq-splash-card">
        <div className="fq-splash-ring">
          <img className="fq-splash-icon" src="freq-icon.png" alt="" />
        </div>
        <div className="fq-splash-name">
          FreQ<span className="fq-splash-dot">.</span>
        </div>
        <div className="fq-splash-eq">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="fq-splash-sub">By Origin Studios</div>
      </div>
    </div>
  );
};

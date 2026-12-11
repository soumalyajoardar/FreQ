import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { Check, Zap } from 'lucide-react';
import { HYPER_TIMING, hyperTimeScale, useHyperTransition } from '../services/powerMode';

// The Hyper Mode transition.
//
//   Entering: the sidebar button charges, a shockwave blasts outward across the live app, the
//             mode flips under the peak of the flash, and a HUD ticks off what just changed.
//   Exiting:  calmer. A ring releases from the button, a wave in the accent colour sweeps out,
//             and the HUD confirms what was restored.
//
// Every bit of motion runs through the Web Animations API on transform/opacity only. That matters:
// once html.fq-hyper is on, the stylesheet switches off CSS animations, transitions, filters and
// shadows app-wide, and this animation has to keep playing through exactly that moment. It also
// keeps the whole thing cheap: ~14 elements, one-shot, never blocks clicks, unmounted at the end.

const ROWS = {
  entering: [
    ['Visual effects', 'Off'],
    ['Audio flavors', 'Bypassed'],
    ['Background cache', 'Trimmed'],
  ],
  exiting: [
    ['Visual effects', 'Restored'],
    ['Audio flavors', 'Restored'],
  ],
} as const;

const SHOCK_SIZE = 640; // px; the ring sits at ~93% of this radius
const SHOCK_RING = SHOCK_SIZE * 0.5 * 0.93;

export const HyperModeOverlay: React.FC = () => {
  const phase = useHyperTransition();
  if (phase === 'idle') return null;
  return <HyperFx key={phase} kind={phase} />;
};

const HyperFx: React.FC<{ kind: 'entering' | 'exiting' }> = ({ kind }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const entering = kind === 'entering';

  const reduced = useMemo(() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  }, []);

  // The wave starts from the Hyper button, wherever the sidebar happens to be.
  const geo = useMemo(() => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const rect = (document.querySelector('.fq-hyper-btn') as HTMLElement | null)?.getBoundingClientRect();
    const x = rect ? rect.left + Math.min(26, rect.width / 2) : 48;
    const y = rect ? rect.top + rect.height / 2 : H - 56;
    const reach = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)); // distance to the farthest corner
    return { x, y, endScale: (reach * 1.08) / SHOCK_RING };
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const S = hyperTimeScale();
    const { flip, total } = HYPER_TIMING[kind];
    const flipAt = reduced ? 0 : flip;
    const anims: Animation[] = [];

    const play = (
      target: Element | null,
      keyframes: Keyframe[],
      delay: number,
      duration: number,
      easing = 'linear',
    ) => {
      if (!target) return;
      anims.push(
        (target as HTMLElement).animate(keyframes, {
          delay: delay * S,
          duration: Math.max(1, duration * S),
          easing,
          fill: 'both',
        }),
      );
    };
    const one = (k: string) => root.querySelector(`[data-fx="${k}"]`);

    // ---- The confirmation card: shared by both directions -------------------------------------
    const hudStart = flipAt + 40;
    const hudLen = total - hudStart;
    const fadeIn = 240 / hudLen;
    const fadeOut = 1 - 300 / hudLen;
    play(
      one('hud'),
      reduced
        ? [{ opacity: 0 }, { opacity: 1, offset: fadeIn }, { opacity: 1, offset: fadeOut }, { opacity: 0 }]
        : [
            { opacity: 0, transform: 'translateY(14px) scale(0.96)', easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
            { opacity: 1, transform: 'translateY(0) scale(1)', offset: fadeIn },
            { opacity: 1, transform: 'translateY(0) scale(1)', offset: fadeOut, easing: 'ease-in' },
            { opacity: 0, transform: 'translateY(-6px) scale(1)' },
          ],
      hudStart,
      hudLen,
    );
    root.querySelectorAll('[data-fx="row"]').forEach((row, i) => {
      const at = flipAt + 160 + i * 100;
      play(
        row,
        reduced
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, transform: 'translateX(-10px)' },
              { opacity: 1, transform: 'translateX(0)' },
            ],
        at,
        220,
        'cubic-bezier(0.2, 0.8, 0.2, 1)',
      );
      if (!reduced) {
        play(
          row.querySelector('[data-fx="check"]'),
          [{ transform: 'scale(0.3)' }, { transform: 'scale(1)' }],
          at + 80,
          280,
          'cubic-bezier(0.34, 1.56, 0.64, 1)',
        );
      }
    });
    play(
      one('bar'),
      [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      flipAt + 120,
      total - flipAt - 120 - 340,
    );

    // ---- The wave, flash and rings (skipped entirely for reduced motion) ----------------------
    if (!reduced) {
      const s = geo.endScale;
      play(
        one('vignette'),
        [
          { opacity: 0, easing: 'ease-out' },
          { opacity: entering ? 0.8 : 0.55, offset: 0.28, easing: 'ease-in-out' },
          { opacity: 0 },
        ],
        0,
        total,
      );
      if (entering) {
        // 1. charge: energy gathers into the button
        play(one('charge'), [{ transform: 'scale(3.4)' }, { transform: 'scale(0.7)' }], 0, 300, 'cubic-bezier(0.5, 0, 0.8, 0.5)');
        play(one('charge'), [{ opacity: 0 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], 0, 300);
        // 2. detonate: the shockwave crosses the screen
        play(one('shock'), [{ transform: 'scale(0.05)' }, { transform: `scale(${s})` }], 200, 780, 'cubic-bezier(0.14, 0.72, 0.2, 1)');
        play(one('shock'), [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.62 }, { opacity: 0 }], 200, 780);
        play(one('shock-soft'), [{ transform: 'scale(0.05)' }, { transform: `scale(${s * 1.02})` }], 340, 760, 'cubic-bezier(0.14, 0.72, 0.2, 1)');
        play(one('shock-soft'), [{ opacity: 0 }, { opacity: 0.8, offset: 0.15 }, { opacity: 0.8, offset: 0.55 }, { opacity: 0 }], 340, 760);
        // 3. the switch happens here, under the flash
        play(one('flash'), [{ opacity: 0, easing: 'ease-out' }, { opacity: 0.85, offset: 0.36, easing: 'ease-in' }, { opacity: 0 }], flipAt - 120, 320);
        // 4. the button answers
        play(one('ping'), [{ transform: 'scale(0.8)', opacity: 0.95 }, { transform: 'scale(3)', opacity: 0 }], flipAt, 640, 'cubic-bezier(0.2, 0.7, 0.3, 1)');
      } else {
        // release: the ring opens outward and a softer wave in the accent colour follows
        play(one('charge'), [{ transform: 'scale(0.6)' }, { transform: 'scale(2.8)' }], 0, 460, 'cubic-bezier(0.2, 0.7, 0.3, 1)');
        play(one('charge'), [{ opacity: 0 }, { opacity: 0.95, offset: 0.3 }, { opacity: 0 }], 0, 460);
        play(one('shock'), [{ transform: 'scale(0.05)' }, { transform: `scale(${s})` }], 60, 700, 'cubic-bezier(0.22, 0.62, 0.28, 1)');
        play(one('shock'), [{ opacity: 0 }, { opacity: 0.9, offset: 0.12 }, { opacity: 0.9, offset: 0.55 }, { opacity: 0 }], 60, 700);
        play(one('shock-soft'), [{ transform: 'scale(0.05)' }, { transform: `scale(${s * 1.02})` }], 170, 700, 'cubic-bezier(0.22, 0.62, 0.28, 1)');
        play(one('shock-soft'), [{ opacity: 0 }, { opacity: 0.7, offset: 0.15 }, { opacity: 0.7, offset: 0.5 }, { opacity: 0 }], 170, 700);
        play(one('flash'), [{ opacity: 0, easing: 'ease-out' }, { opacity: 0.7, offset: 0.4, easing: 'ease-in' }, { opacity: 0 }], flipAt - 90, 300);
      }
    }

    return () => anims.forEach(a => a.cancel());
  }, [kind, reduced, entering, geo.endScale]);

  const rows = ROWS[kind];
  const origin = { left: geo.x, top: geo.y };

  return (
    <div ref={rootRef} className={`fq-hx fq-hx--${kind}`}>
      <div className="fq-hx-vignette" data-fx="vignette" aria-hidden="true" />
      <div className="fq-hx-shock fq-hx-shock--soft" data-fx="shock-soft" style={origin} aria-hidden="true" />
      <div className="fq-hx-shock" data-fx="shock" style={origin} aria-hidden="true" />
      <div className="fq-hx-ring" data-fx="charge" style={origin} aria-hidden="true" />
      <div className="fq-hx-ring fq-hx-ring--ping" data-fx="ping" style={origin} aria-hidden="true" />
      <div className="fq-hx-flash" data-fx="flash" aria-hidden="true" />

      <div className="fq-hx-hudwrap">
        <div className="fq-hx-hud" data-fx="hud" role="status" aria-live="polite">
          <div className="fq-hx-head">
            <span className="fq-hx-bolt" aria-hidden="true">
              <Zap size={16} strokeWidth={2.4} fill="currentColor" />
            </span>
            <span className="fq-hx-title">Hyper Mode</span>
            <span className="fq-hx-chip">{entering ? 'ON' : 'OFF'}</span>
          </div>
          {rows.map(([label, value]) => (
            <div className="fq-hx-row" data-fx="row" key={label}>
              <span className="fq-hx-check" data-fx="check" aria-hidden="true">
                <Check size={11} strokeWidth={3.2} />
              </span>
              <span className="fq-hx-label">{label}</span>
              <span className="fq-hx-value">{value}</span>
            </div>
          ))}
          <span className="fq-hx-bar" data-fx="bar" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
};

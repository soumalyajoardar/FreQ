import { useSyncExternalStore } from 'react';
import { audioEngine } from './audioEngine';
import { playbackManager } from './playbackManager';
import { playbackPosition } from './playbackPosition';

let isLowPower = false;
let isHyperMode = false;
// Unplugged and nearly flat: purely decorative effects switch themselves off.
let isBatterySaver = false;
const BATTERY_SAVER_LEVEL = 0.2;
export type HyperTransition = 'idle' | 'entering' | 'exiting';
let hyperTransition: HyperTransition = 'idle';
let hyperTimers: number[] = [];

/**
 * Hyper Mode animation timeline, in ms. Shared with HyperModeOverlay so the two can never drift.
 * The mode really flips at `flip`, hidden under the peak of the shockwave flash, which is why the
 * switch never looks like a jump cut. The overlay keeps playing until `total`.
 */
export const HYPER_TIMING = {
  entering: { flip: 480, total: 1300 },
  exiting: { flip: 260, total: 960 },
} as const;

/** QA hook: localStorage.freq_hyper_timescale = 6 plays the animation 6x slower (1 to 12). */
export function hyperTimeScale(): number {
  try {
    const v = Number(localStorage.getItem('freq_hyper_timescale'));
    return v >= 1 && v <= 12 ? v : 1;
  } catch {
    return 1;
  }
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function clearHyperTimers() {
  if (typeof window !== 'undefined') hyperTimers.forEach(t => window.clearTimeout(t));
  hyperTimers = [];
}
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach(fn => fn());
}

function applyLowPowerClass(active: boolean) {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('fq-low-power', active);
  }
}

function applyHyperClass(active: boolean) {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('fq-hyper', active);
  }
}

function setLowPower(next: boolean) {
  if (next === isLowPower) return false;
  isLowPower = next;
  applyLowPowerClass(next);
  if (next) {
    playbackManager.trimForBackground(isHyperMode);
  }
  return true;
}

let initialized = false;
let windowMinimizedOrHidden = false;
let windowBlurred = typeof document !== 'undefined' ? !document.hasFocus() : false;
let repaintRaf1 = 0;
let repaintRaf2 = 0;

/**
 * Forces Blink/Viz to emit a fresh full-viewport CompositorFrame when returning
 * from a fullscreen game or GPU surface reset, even while CSS animations and
 * transitions are disabled in Hyper/Low-Power mode.
 */
export function forceCompositorRepaint() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (document.hidden) return;
  const target = document.getElementById('root') || document.body;
  if (!target) return;

  if (repaintRaf1) cancelAnimationFrame(repaintRaf1);
  if (repaintRaf2) cancelAnimationFrame(repaintRaf2);

  target.style.opacity = '0.999';
  repaintRaf1 = requestAnimationFrame(() => {
    repaintRaf1 = 0;
    repaintRaf2 = requestAnimationFrame(() => {
      repaintRaf2 = 0;
      target.style.opacity = '';
    });
  });
}

function syncBackgroundIdle() {
  const docHidden = typeof document !== 'undefined' && document.hidden;
  const hiddenOrUnfocused = windowMinimizedOrHidden || docHidden || windowBlurred;
  const idle = isHyperMode && hiddenOrUnfocused;
  audioEngine.setBackgroundIdle(idle);
  playbackPosition.setSuspended(idle);
}

function recompute() {
  const docHidden = typeof document !== 'undefined' && document.hidden;
  if (hyperTransition !== 'idle' && (windowMinimizedOrHidden || docHidden)) {
    // The overlay cannot be seen while hidden, so finish the transition now
    // rather than leaving the app stuck mid-animation behind a game.
    setHyperMode(hyperTransition === 'entering');
    return;
  }
  const changed = setLowPower(isHyperMode || windowMinimizedOrHidden || docHidden);
  syncBackgroundIdle();
  if (changed) notify();
}

/** Actually switches the mode (classes, audio bypass, cache trim). Does not touch the animation phase. */
function applyHyper(next: boolean) {
  if (next === isHyperMode) {
    notify();
    return;
  }
  isHyperMode = next;
  applyHyperClass(next);
  audioEngine.setHyperBypass(next);
  playbackManager.trimForBackground(next);
  window.electronAPI?.setHyperMode?.(next).catch(() => {});
  const docHidden = typeof document !== 'undefined' && document.hidden;
  setLowPower(isHyperMode || windowMinimizedOrHidden || docHidden);
  syncBackgroundIdle();
  notify();
}

/**
 * Enable or disable Hyper Mode immediately, for the current app session only (never persisted,
 * so closing and reopening FreQ starts with Hyper Mode OFF). Cancels any animation in progress.
 */
export function setHyperMode(on: boolean) {
  clearHyperTimers();
  hyperTransition = 'idle';
  applyHyper(!!on);
}

/**
 * Toggles Hyper Mode with its animation: a shockwave from the sidebar button on the way in,
 * a calmer "restore" wave on the way out. The mode flips mid-animation (see HYPER_TIMING).
 * Clicks while an animation is running are ignored.
 */
export function triggerHyperMode() {
  if (hyperTransition !== 'idle') return;
  const target = !isHyperMode;
  if (typeof window === 'undefined') {
    applyHyper(target);
    return;
  }
  const phase: 'entering' | 'exiting' = target ? 'entering' : 'exiting';
  const timing = HYPER_TIMING[phase];
  const scale = hyperTimeScale();
  hyperTransition = phase;
  notify();
  // Reduced motion: switch straight away; the overlay only shows a quiet confirmation card.
  const flipAt = prefersReducedMotion() ? 0 : timing.flip * scale;
  hyperTimers = [
    window.setTimeout(() => applyHyper(target), flipAt),
    window.setTimeout(() => {
      hyperTimers = [];
      hyperTransition = 'idle';
      notify();
    }, timing.total * scale),
  ];
}

export function getHyperModeSnapshot(): boolean {
  return isHyperMode;
}

function initBatterySaver() {
  try {
    const getBattery = (navigator as any).getBattery as undefined | (() => Promise<any>);
    if (!getBattery) return; // desktops and unsupported platforms: never "low battery"
    getBattery.call(navigator).then(battery => {
      const update = () => {
        const next = !battery.charging && battery.level <= BATTERY_SAVER_LEVEL;
        if (next === isBatterySaver) return;
        isBatterySaver = next;
        document.documentElement.classList.toggle('fq-battery-saver', next);
        notify();
      };
      battery.addEventListener('chargingchange', update);
      battery.addEventListener('levelchange', update);
      update();
    }).catch(() => {});
  } catch {}
}

export function initPowerMode() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  initBatterySaver();

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && document.hasFocus()) {
      windowMinimizedOrHidden = false;
    }
    recompute();
    if (!document.hidden) {
      forceCompositorRepaint();
    }
  });
  window.addEventListener('blur', () => {
    windowBlurred = true;
    recompute();
  });
  window.addEventListener('focus', () => {
    const wasIdle = windowBlurred || windowMinimizedOrHidden;
    windowBlurred = false;
    if (!document.hidden) {
      windowMinimizedOrHidden = false;
    }
    recompute();
    if (wasIdle || isHyperMode) {
      forceCompositorRepaint();
    }
  });
  window.electronAPI?.onPowerModeChange?.(lowPower => {
    const prev = windowMinimizedOrHidden;
    windowMinimizedOrHidden = !!lowPower;
    recompute();
    if (prev && !windowMinimizedOrHidden) {
      forceCompositorRepaint();
    }
  });
  window.electronAPI?.onForceRepaint?.(() => {
    forceCompositorRepaint();
  });
  recompute();
}

export function useLowPowerMode(): boolean {
  initPowerMode();
  return useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    () => isLowPower,
    () => false,
  );
}

export function useHyperMode(): boolean {
  initPowerMode();
  return useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    () => isHyperMode,
    () => false,
  );
}

export function useHyperTransition(): HyperTransition {
  initPowerMode();
  return useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    () => hyperTransition,
    () => 'idle',
  );
}

/** True on battery at 20% or less. Decorative effects use this to stay off. */
export function useBatterySaver(): boolean {
  initPowerMode();
  return useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    () => isBatterySaver,
    () => false,
  );
}

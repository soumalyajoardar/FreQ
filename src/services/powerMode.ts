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

// The full overlay sequences. The mode itself flips a little before the
// overlay finishes (HYPER_*_APPLY_AT_MS) so the veil lifts over the UI that
// has already changed state, instead of the change popping in afterwards.
const HYPER_ENTER_MS = 1400;
const HYPER_ENTER_APPLY_AT_MS = 1120;
const HYPER_EXIT_MS = 950;
const HYPER_EXIT_APPLY_AT_MS = 620;

let hyperTransition: HyperTransition = 'idle';
let hyperIntroTimer: number | null = null;
let hyperSettleTimer: number | null = null;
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

/**
 * Enable or disable Hyper Mode for the current app session only.
 * Never persisted so closing and reopening FreQ starts with Hyper Mode OFF.
 */
function clearHyperTimers() {
  if (typeof window === 'undefined') return;
  if (hyperIntroTimer !== null) {
    window.clearTimeout(hyperIntroTimer);
    hyperIntroTimer = null;
  }
  if (hyperSettleTimer !== null) {
    window.clearTimeout(hyperSettleTimer);
    hyperSettleTimer = null;
  }
}

/** Flips the real mode (classes, audio bypass, main-process flag) without touching the overlay transition. */
function applyHyperMode(on: boolean): boolean {
  const next = !!on;
  if (next === isHyperMode) return false;
  isHyperMode = next;
  applyHyperClass(next);
  audioEngine.setHyperBypass(next);
  playbackManager.trimForBackground(next);
  window.electronAPI?.setHyperMode?.(next).catch(() => {});
  const docHidden = typeof document !== 'undefined' && document.hidden;
  setLowPower(isHyperMode || windowMinimizedOrHidden || docHidden);
  syncBackgroundIdle();
  notify();
  return true;
}

export function setHyperMode(on: boolean) {
  clearHyperTimers();
  hyperTransition = 'idle';
  if (!applyHyperMode(on)) notify();
}

/**
 * Plays the matched ignition / power-down sequences around the mode change:
 * entering builds the crimson core up, then Hyper Mode engages as the veil
 * lifts; exiting implodes the core, restores the visuals at the flash peak,
 * and lets the veil fade out over the returning glass UI.
 */
export function triggerHyperMode() {
  if (hyperTransition !== 'idle') return;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    setHyperMode(!isHyperMode);
    return;
  }
  const entering = !isHyperMode;
  hyperTransition = entering ? 'entering' : 'exiting';
  notify();
  if (typeof window === 'undefined') {
    setHyperMode(entering);
    return;
  }
  const applyAt = entering ? HYPER_ENTER_APPLY_AT_MS : HYPER_EXIT_APPLY_AT_MS;
  const total = entering ? HYPER_ENTER_MS : HYPER_EXIT_MS;
  hyperIntroTimer = window.setTimeout(() => {
    hyperIntroTimer = null;
    applyHyperMode(entering);
    hyperSettleTimer = window.setTimeout(() => {
      hyperSettleTimer = null;
      hyperTransition = 'idle';
      notify();
    }, total - applyAt);
  }, applyAt);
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

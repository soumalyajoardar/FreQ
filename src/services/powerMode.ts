import { useSyncExternalStore } from 'react';
import { audioEngine } from './audioEngine';
import { playbackManager } from './playbackManager';
import { playbackPosition } from './playbackPosition';

let isLowPower = false;
let isHyperMode = false;
let hyperTransition: 'idle' | 'entering' = 'idle';
let hyperIntroTimer: number | null = null;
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
  if (hyperTransition === 'entering' && (windowMinimizedOrHidden || docHidden)) {
    setHyperMode(true);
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
export function setHyperMode(on: boolean) {
  if (hyperIntroTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(hyperIntroTimer);
    hyperIntroTimer = null;
  }
  hyperTransition = 'idle';
  const next = !!on;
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
 * Plays a crisp warp-ignition animation before activating Hyper Mode,
 * or exits Hyper Mode immediately when already enabled.
 */
export function triggerHyperMode() {
  if (isHyperMode) {
    setHyperMode(false);
    return;
  }
  if (hyperTransition === 'entering') return;
  hyperTransition = 'entering';
  notify();
  if (typeof window === 'undefined') {
    setHyperMode(true);
    return;
  }
  hyperIntroTimer = window.setTimeout(() => {
    hyperIntroTimer = null;
    setHyperMode(true);
  }, 1400);
}

export function getHyperModeSnapshot(): boolean {
  return isHyperMode;
}

export function initPowerMode() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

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

export function useHyperTransition(): 'idle' | 'entering' {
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

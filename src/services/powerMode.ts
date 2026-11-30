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

function syncBackgroundIdle() {
  const docHidden = typeof document !== 'undefined' && document.hidden;
  const hiddenOrUnfocused = windowMinimizedOrHidden || docHidden || windowBlurred;
  const idle = isHyperMode && hiddenOrUnfocused;
  audioEngine.setBackgroundIdle(idle);
  playbackPosition.setSuspended(idle);
}

function recompute() {
  const docHidden = typeof document !== 'undefined' && document.hidden;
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
  }, 1150);
}

export function getHyperModeSnapshot(): boolean {
  return isHyperMode;
}

export function initPowerMode() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  document.addEventListener('visibilitychange', recompute);
  window.addEventListener('blur', () => {
    windowBlurred = true;
    recompute();
  });
  window.addEventListener('focus', () => {
    windowBlurred = false;
    recompute();
  });
  window.electronAPI?.onPowerModeChange?.(minimized => {
    windowMinimizedOrHidden = !!minimized;
    recompute();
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

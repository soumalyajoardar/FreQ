import { useSyncExternalStore } from 'react';
import { playbackManager } from './playbackManager';

let isLowPower = false;
const listeners = new Set<() => void>();

function applyLowPowerClass(active: boolean) {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('fq-low-power', active);
  }
}

function setLowPower(next: boolean) {
  if (next === isLowPower) return;
  isLowPower = next;
  applyLowPowerClass(next);
  if (next) {
    playbackManager.trimForBackground();
  }
  listeners.forEach(fn => fn());
}

let initialized = false;
let windowMinimizedOrHidden = false;

function recompute() {
  const docHidden = typeof document !== 'undefined' && document.hidden;
  setLowPower(windowMinimizedOrHidden || docHidden);
}

export function initPowerMode() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  document.addEventListener('visibilitychange', recompute);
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

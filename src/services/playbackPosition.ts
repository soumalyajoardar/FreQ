import { useSyncExternalStore } from 'react';

let currentPosition = 0;
const listeners = new Set<() => void>();

/**
 * Lightweight external store for playback timestamps so frequent `timeupdate`
 * ticks only re-render timeline/lyrics consumers instead of the root `<App />`.
 */
export const playbackPosition = {
  get: (): number => currentPosition,
  set: (sec: number) => {
    const next = Number.isFinite(sec) && sec >= 0 ? sec : 0;
    if (next === currentPosition) return;
    currentPosition = next;
    listeners.forEach(fn => fn());
  },
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

export function usePlaybackPosition(): number {
  return useSyncExternalStore(
    playbackPosition.subscribe,
    playbackPosition.get,
    playbackPosition.get,
  );
}

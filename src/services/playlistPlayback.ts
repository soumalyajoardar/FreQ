import { MediaTrack } from '../types';

/**
 * Pure next-index selector for sequential/wrap/random playlist runs when Repeat is Off.
 *
 * Rules:
 * - Only called for playlist runs (never albums).
 * - If the run started directly on the last song, every subsequent pick is a random
 *   unplayed playable track until all playable tracks have played, then returns -1.
 * - If the run started earlier (e.g. #5 of 10), plays forward (#5..#10), then wraps
 *   sequentially through the remaining unplayed tracks (#1..#4), then returns -1.
 */
export function computePlaylistNextIndex(
  queue: MediaTrack[],
  currentIndex: number,
  playedIds: ReadonlySet<string>,
  startedAtLast: boolean,
  rng: () => number = Math.random,
): number {
  if (!Array.isArray(queue) || queue.length <= 1) return -1;

  const unplayed: number[] = [];
  for (let i = 0; i < queue.length; i++) {
    if (i === currentIndex) continue;
    const track = queue[i];
    if (!track || !track.id || track.unavailable) continue;
    if (playedIds.has(track.id)) continue;
    unplayed.push(i);
  }

  if (unplayed.length === 0) return -1;

  if (startedAtLast) {
    const pick = Math.min(unplayed.length - 1, Math.max(0, Math.floor(rng() * unplayed.length)));
    return unplayed[pick];
  }

  // Forward pass first (e.g. 5..10), then wrap to the start (1..4).
  const afterCurrent = unplayed.find(idx => idx > currentIndex);
  return afterCurrent !== undefined ? afterCurrent : unplayed[0];
}

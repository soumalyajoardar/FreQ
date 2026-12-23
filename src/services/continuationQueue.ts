import { MediaTrack } from '../types';
import { isSameSong } from './vibeMatch';
import { rankAutoplayTracks } from './autoplayEngine';

// Thin wrapper kept for callers that only have a watch queue. The app's main
// path calls AutoplayEngine.generateAutoplayQueue with every candidate source;
// this wrapper runs the same weighted, diverse ranking over just watch +
// artist-pool candidates.
export const CONTINUATION_LIMIT = 25;
export const MIN_BACKEND_MATCHES = 5;

export function shouldFetchContinuation(isExplicitQueue: boolean): boolean {
  return !isExplicitQueue;
}

export function buildContinuationQueue(
  currentTrackId: string,
  watchTracks: MediaTrack[],
  existingQueueIds: Set<string> = new Set(),
  seed: MediaTrack | null = null,
  libraryTracks: MediaTrack[] = [],
  artistPool: MediaTrack[] = [],
  limit: number = CONTINUATION_LIMIT,
): MediaTrack[] {
  const capped = Math.max(0, limit);
  if (capped === 0) return [];
  if (!seed) {
    if (watchTracks.length === 0) return [];
    const seen = new Set<string>();
    const out: MediaTrack[] = [];
    for (const track of watchTracks) {
      if (!track?.id || track.id === currentTrackId) continue;
      if (existingQueueIds.has(track.id) || seen.has(track.id)) continue;
      seen.add(track.id);
      out.push(track);
      if (out.length >= capped) break;
    }
    return out;
  }
  if (watchTracks.length === 0 && artistPool.length === 0) return [];
  return rankAutoplayTracks(seed, [], [], libraryTracks, [], capped, {
    watchTracks,
    artistPool,
    excludeIds: new Set<string>([currentTrackId, ...existingQueueIds]),
  });
}

/** True when a queue contains no duplicate song uploads. */
export function hasDuplicateSongs(tracks: MediaTrack[]): boolean {
  for (let i = 0; i < tracks.length; i++) {
    for (let j = i + 1; j < tracks.length; j++) {
      if (isSameSong(tracks[i], tracks[j])) return true;
    }
  }
  return false;
}

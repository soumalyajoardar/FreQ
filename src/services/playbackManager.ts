// PlaybackManager: the single owner of *how* a track becomes playable.
//
// Mirrors Android `player/PlaybackManager.kt` responsibilities, adapted to
// Electron: the renderer owns an HTMLAudioElement (audioEngine) instead of a
// MediaController, and the main process owns extraction. React state
// (currentTrack, queue, …) stays in App.tsx; this module owns everything
// stateless around it:
//
//  - source cache with 60s expiry margin (no re-extract on seek/pause/skip)
//  - ordered resolution via PlaybackSourceResolver (local → bridge → cloud)
//  - seamless-transition prefetch (warm next URL in the last 30s)
//  - session save/restore (paused)

import { MediaTrack } from '../types';
import { PlaybackSource } from './playbackSource';
import { PlaybackSourceResolver } from './playbackSourceResolver';
import { ytMusicRemoteProvider } from './remotePlaybackProvider';
import { shouldPrefetchNext } from './playbackQueueLogic';
import { loadPlaybackSession, PlaybackSessionSnapshot, savePlaybackSession } from './playbackPersistence';

// Streams expiring within this margin are refreshed instead of reused.
const EXPIRY_SAFETY_MARGIN_MS = 60_000;
const MAX_SOURCE_CACHE = 120;
const HOVER_DEBOUNCE_MS = 180;
const HOVER_COOLDOWN_MS = 450;

class PlaybackManager {
  private readonly sourceCache = new Map<string, PlaybackSource>();
  private prefetchKey: string | null = null;
  private hoverTimer: ReturnType<typeof setTimeout> | null = null;
  private hoverTargetId: string | null = null;
  private hoverInflightId: string | null = null;
  private lastHoverPrefetchAt = 0;
  private hoverPrefetchBlocked = false;

  constructor(private readonly resolver: PlaybackSourceResolver) {}

  private isSourceFresh(hit: PlaybackSource | undefined): boolean {
    if (!hit) return false;
    if (hit.kind === 'local') return true;
    if (hit.kind === 'remote') {
      const exp = hit.expiresAtMs;
      return exp == null || exp > Date.now() + EXPIRY_SAFETY_MARGIN_MS;
    }
    return false;
  }

  private writeCache(trackId: string, source: PlaybackSource): void {
    if (this.sourceCache.has(trackId)) this.sourceCache.delete(trackId);
    this.sourceCache.set(trackId, source);
    while (this.sourceCache.size > MAX_SOURCE_CACHE) {
      const oldest = this.sourceCache.keys().next().value;
      if (!oldest) break;
      this.sourceCache.delete(oldest);
    }
  }

  /**
   * Resolves a track for AUDIO ONLY. If the track carries a hidden
   * audioFallbackId (a verified working alternate upload), resolution uses
   * that id while the caller keeps displaying the original track. Local
   * files (mediaUri) always win over the fallback.
   */
  async resolveAudioSource(track: MediaTrack, opts?: { background?: boolean }): Promise<PlaybackSource> {
    if (!track?.id) return { kind: 'unavailable' };
    if (track.mediaUri && track.mediaUri.trim()) {
      return { kind: 'local', url: track.mediaUri };
    }
    const fbId = track.audioFallbackId?.trim();
    if (fbId && fbId !== track.id && track.audioFallbackVerified === true) {
      return this.resolveSource({ ...track, id: fbId, mediaUri: undefined }, opts);
    }
    return this.resolveSource(track, opts);
  }

  /** Cached source when fresh, else resolved + cached when playable. */
  async resolveSource(track: MediaTrack, opts?: { background?: boolean }): Promise<PlaybackSource> {
    const hit = this.sourceCache.get(track.id);
    if (hit) {
      if (this.isSourceFresh(hit)) {
        // Refresh LRU order on hit.
        this.sourceCache.delete(track.id);
        this.sourceCache.set(track.id, hit);
        return hit;
      }
      this.sourceCache.delete(track.id);
    }
    const resolved = await this.resolver.resolve(track, opts);
    if (resolved.kind !== 'unavailable') {
      this.unavailableReasons.delete(track.id);
      this.writeCache(track.id, resolved);
    } else if (resolved.reason) {
      this.unavailableReasons.set(track.id, resolved.reason);
      if (this.unavailableReasons.size > 120) {
        const oldest = this.unavailableReasons.keys().next().value;
        if (oldest) this.unavailableReasons.delete(oldest);
      }
    }
    return resolved;
  }

  private unavailableReasons = new Map<string, string>();

  getLastUnavailableReason(trackId: string): string | null {
    return trackId ? this.unavailableReasons.get(trackId) ?? null : null;
  }

  /** Evicts a poisoned URL (expired/blocked) so the next attempt re-extracts. */
  invalidateCachedSource(trackId: string): void {
    if (!trackId) return;
    this.sourceCache.delete(trackId);
  }

  /** Debounced single-slot hover warmup so rapid mouse sweeps cost zero requests. */
  scheduleHoverPrefetch(track: MediaTrack | null | undefined): void {
    if (this.hoverPrefetchBlocked) return;
    if (!track?.id || track.mediaUri) return;
    if (this.isSourceFresh(this.sourceCache.get(track.id))) return;
    if (this.hoverInflightId) return;

    this.cancelHoverPrefetch();
    const targetId = track.id;
    this.hoverTargetId = targetId;
    this.hoverTimer = setTimeout(() => {
      this.hoverTimer = null;
      if (this.hoverTargetId !== targetId || this.hoverInflightId) return;
      if (this.isSourceFresh(this.sourceCache.get(targetId))) return;
      const now = Date.now();
      if (now - this.lastHoverPrefetchAt < HOVER_COOLDOWN_MS) return;

      this.hoverInflightId = targetId;
      this.lastHoverPrefetchAt = now;
      this.resolveSource(track, { background: true })
        .catch(() => {})
        .finally(() => {
          if (this.hoverInflightId === targetId) this.hoverInflightId = null;
        });
    }, HOVER_DEBOUNCE_MS);
  }

  /** Cancels a pending debounced hover prefetch on pointer exit. */
  cancelHoverPrefetch(trackId?: string): void {
    if (trackId && this.hoverTargetId !== trackId) return;
    if (this.hoverTimer) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = null;
    }
    this.hoverTargetId = null;
  }

  /** Trim cached entries & cancel hover prefetch when minimized or in Hyper Mode to free RAM while gaming. */
  trimForBackground(blockHoverPrefetch = false): void {
    this.hoverPrefetchBlocked = blockHoverPrefetch;
    this.cancelHoverPrefetch();
    while (this.sourceCache.size > 4) {
      const oldest = this.sourceCache.keys().next().value;
      if (!oldest) break;
      this.sourceCache.delete(oldest);
    }
  }

  private warmQueue: MediaTrack[] = [];
  private warmRunning = false;

  /**
   * Quietly pre-resolves the first few tracks of a list (search results, a
   * playlist) one at a time, so pressing play is near-instant. Skipped in
   * Hyper/low-power mode.
   */
  warmTracks(tracks: MediaTrack[] | undefined, max = 3): void {
    if (this.hoverPrefetchBlocked || !tracks?.length) return;
    this.warmQueue = tracks
      .filter(t => t?.id && !t.mediaUri && !t.unavailable && !this.isSourceFresh(this.sourceCache.get(t.id)))
      .slice(0, max);
    if (this.warmRunning) return;
    this.warmRunning = true;
    const step = async () => {
      while (this.warmQueue.length && !this.hoverPrefetchBlocked) {
        const t = this.warmQueue.shift()!;
        try { await this.resolveSource(t, { background: true }); } catch {}
      }
      this.warmRunning = false;
    };
    setTimeout(() => { void step(); }, 250);
  }

  /** Call when the current track changes — each boundary prefetches once. */
  resetPrefetch(): void {
    this.prefetchKey = null;
  }

  /**
   * Warms the next track's source in the background when the current track
   * is near its end. Fire-and-forget: never touches the player or UI.
   * Returns true when a warm-up was started.
   */
  maybePrefetchNext(
    current: MediaTrack | null,
    next: MediaTrack | null | undefined,
    durationSeconds: number,
    progressSeconds: number,
  ): boolean {
    if (!current || !next) return false;
    // Resolve the next track early (stream URLs stay valid for hours) so the
    // transition and any skip-forward are instant, not just in the last 30s.
    if (progressSeconds < 3 || !shouldPrefetchNext(durationSeconds, progressSeconds, true, durationSeconds)) return false;
    const key = `${current.id}->${next.id}`;
    if (this.prefetchKey === key) return false;
    this.prefetchKey = key;
    // Best-effort: failures simply mean no warm cache at the boundary.
    this.resolveSource(next, { background: true }).catch(() => {});
    return true;
  }

  saveSession(s: PlaybackSessionSnapshot): void {
    savePlaybackSession(s);
  }

  loadSession(): PlaybackSessionSnapshot | null {
    return loadPlaybackSession();
  }
}

export const playbackManager = new PlaybackManager(
  new PlaybackSourceResolver(ytMusicRemoteProvider),
);

// RemotePlaybackProvider: resolves a playable stream for a track.
//
// Mirrors Android `player/RemotePlaybackProvider.kt` +
// `data/remote/YtMusicPlaybackProvider.kt`. Order is identical in spirit:
//
//  1. Local yt-dlp bridge (main process) — the Windows analog of Android's
//     on-device NewPipe extraction: resolution happens on the user's own
//     network, dodging datacenter bot-mitigation.
//  2. Cloud fallback `GET /api/playback/{id}` (yt-dlp on Vercel).
//  3. Browser-preview fallback: direct `/api/stream/{id}` URL.
//
// Per-track in-flight dedupe (mirrors Android's per-track Mutex map) so
// rapid taps never spawn duplicate extractions for the same track.

import { MediaTrack } from '../types';
import { isValidHttpsUrl, parseExpiryFromUrl, PlaybackSource } from './playbackSource';
import { jioSaavnService } from './jiosaavn';
import { isSourceSimulatedDown, waitIfSourceDegraded } from './sourceHealth';

const CLOUD_BASE = 'https://freq-api.vercel.app';
const SAAVN_PREFIX = 'saavn:';

export interface RemoteResolveOptions {
  background?: boolean;
}

export interface RemotePlaybackProvider {
  resolvePlaybackSource(track: MediaTrack, opts?: RemoteResolveOptions): Promise<PlaybackSource>;
}

class YtMusicRemoteProvider implements RemotePlaybackProvider {
  private inflight = new Map<string, Promise<PlaybackSource>>();

  resolvePlaybackSource(track: MediaTrack, opts?: RemoteResolveOptions): Promise<PlaybackSource> {
    if (!track?.id) return Promise.resolve({ kind: 'unavailable' });
    const existing = this.inflight.get(track.id);
    if (existing) return existing;
    const job = this.resolveInternal(track, opts).finally(() => {
      if (this.inflight.get(track.id) === job) this.inflight.delete(track.id);
    });
    this.inflight.set(track.id, job);
    return job;
  }

  private async resolveInternal(track: MediaTrack, opts?: RemoteResolveOptions): Promise<PlaybackSource> {
    const isYtId = /^[A-Za-z0-9_-]{11}$/.test(track.id);
    const cloudDown = isSourceSimulatedDown('cloud');
    const ytdlpDown = isSourceSimulatedDown('ytdlp');

    // 0. Tracks that came from JioSaavn already carry a direct stream. Only a
    //    missing downloadUrl needs a lookup by id.
    if (track.id.startsWith(SAAVN_PREFIX)) {
      try {
        const url = await jioSaavnService.streamForId(track.id.slice(SAAVN_PREFIX.length));
        if (url && isValidHttpsUrl(url)) {
          return { kind: 'remote', url, mimeType: 'audio/mpeg', expiresAtMs: null };
        }
      } catch {
        // Fall through to the generic chain.
      }
    }

    // 1. Local yt-dlp bridge (own network first) for valid YouTube IDs.
    if (isYtId && !ytdlpDown) {
      try {
        await waitIfSourceDegraded('ytdlp');
        if (window.electronAPI?.getStreamUrl) {
          const streamOpts = (cloudDown || opts?.background)
            ? { ...(cloudDown ? { skipCloud: true } : {}), ...(opts?.background ? { background: true } : {}) }
            : undefined;
          const s = await window.electronAPI.getStreamUrl(track.id, streamOpts);
          if (s?.streamUrl && isValidHttpsUrl(s.streamUrl)) {
            return {
              kind: 'remote',
              url: s.streamUrl,
              expiresAtMs: s.expiresAtMs ?? parseExpiryFromUrl(s.streamUrl),
            };
          }
        }
      } catch {
        // Fall through to cloud.
      }
    }

    // Browser preview has no bridge — stream straight from the cloud endpoint.
    if (!window.electronAPI) {
      if (!cloudDown) {
        await waitIfSourceDegraded('cloud');
        return { kind: 'remote', url: `${CLOUD_BASE}/api/stream/${encodeURIComponent(track.id)}` };
      }
    } else if (isYtId && !cloudDown && (!window.electronAPI?.getStreamUrl || ytdlpDown)) {
      // 2. Cloud yt-dlp fallback when main-process bridge is unavailable or yt-dlp is simulated down.
      //    (When `getStreamUrl` runs normally, `main.ts` already races Cloud alongside local yt-dlp.)
      try {
        await waitIfSourceDegraded('cloud');
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const res = await fetch(`${CLOUD_BASE}/api/playback/${encodeURIComponent(track.id)}`, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) {
          const data: any = await res.json();
          const url = data?.streamUrl;
          if (data?.available && typeof url === 'string' && isValidHttpsUrl(url)) {
            const expiresIn = typeof data.expiresIn === 'number' && data.expiresIn > 0
              ? Date.now() + data.expiresIn * 1000
              : null;
            return {
              kind: 'remote',
              url,
              mimeType: data.mimeType || 'audio/webm',
              expiresAtMs: expiresIn ?? parseExpiryFromUrl(url),
            };
          }
        }
      } catch {
        // Fall through below.
      }
    }

    // 3. JioSaavn by title — an independent catalog/stream when YouTube
    //    extraction is blocked, the ID is non-YouTube (Spotify/SoundCloud), or cloud is down.
    try {
      const url = await jioSaavnService.resolveStreamByTitle(track.title, track.artist, track.durationSeconds);
      if (url && isValidHttpsUrl(url)) {
        return { kind: 'remote', url, mimeType: 'audio/mpeg', expiresAtMs: null };
      }
    } catch {
      // Unavailable below.
    }
    return { kind: 'unavailable' };
  }
}

export const ytMusicRemoteProvider = new YtMusicRemoteProvider();

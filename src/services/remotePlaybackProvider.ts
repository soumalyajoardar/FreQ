// RemotePlaybackProvider: resolves a playable stream for a track.
//
// Audio resolution is music-API first:
//
//  1. JioSaavn (official API through the main-process bridge, hosted mirrors
//     only as backup). Tried for every track, including YouTube / YouTube
//     Music ids, so songs available there play their clean studio audio.
//  2. Local yt-dlp bridge (main process) — fallback for YouTube ids only:
//     resolution happens on the user's own network, dodging datacenter
//     bot-mitigation.
//  3. Cloud fallback `GET /api/playback/{id}` (yt-dlp on Vercel).
//  4. Browser-preview fallback: direct `/api/stream/{id}` URL.
//
// Per-track in-flight dedupe (mirrors Android's per-track Mutex map) so
// rapid taps never spawn duplicate extractions for the same track.

import { MediaTrack } from '../types';
import { isValidHttpsUrl, parseExpiryFromUrl, PlaybackSource } from './playbackSource';
import { jioSaavnService } from './jiosaavn';
import { isSourceSimulatedDown, waitIfSourceDegraded } from './sourceHealth';

const CLOUD_BASE = 'https://freq-api.vercel.app';
const SAAVN_PREFIX = 'saavn:';
const SAAVN_ID_TIMEOUT_MS = 3500;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>(resolve => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(fallback);
    }, ms);
    promise.then(
      value => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

export function describeExtractionError(
  err: unknown,
  source: 'JioSaavn' | 'yt-dlp' | 'Cloud' | 'Player',
): string {
  const raw = String((err as any)?.message ?? err ?? '').trim();
  const s = raw.toLowerCase();
  if (!raw) return 'could not get a playable stream';
  if (s.includes('no internet') || s.includes('enotfound') || s.includes('err_internet') || s.includes('econnrefused') || s.includes('failed to fetch') || s.includes('networkerror') || s.includes('network error')) {
    return 'no internet connection';
  }
  if (s.includes('timeout') || s.includes('timed out') || s.includes('aborted') || s.includes('etimedout')) {
    return 'took too long to respond';
  }
  if (s.includes('sign in to confirm') || s.includes('not a bot') || s.includes('captcha') || s.includes('cookies')) {
    return 'YouTube asked for a bot/sign-in check';
  }
  if (s.includes('403') || s.includes('forbidden')) {
    return source === 'JioSaavn' ? 'blocked by JioSaavn (403)' : 'blocked by YouTube (403)';
  }
  if (s.includes('429') || s.includes('too many requests') || s.includes('rate limit')) {
    return 'too many requests right now (429)';
  }
  if (s.includes('age') && (s.includes('restrict') || s.includes('confirm'))) {
    return 'age-restricted on YouTube';
  }
  if (s.includes('country') || s.includes('region') || s.includes('geo') || s.includes('not made this video available')) {
    return 'blocked in your country';
  }
  if (s.includes('private')) {
    return 'marked private on YouTube';
  }
  if (s.includes('removed') || s.includes('deleted') || s.includes('copyright') || s.includes('video unavailable') || s.includes('has been blocked')) {
    return 'removed or copyright-blocked on YouTube';
  }
  if (s.includes('requested format') || s.includes('no audio') || s.includes('no format') || s.includes('no stream') || s.includes('no playable')) {
    return 'no playable audio stream found';
  }
  if (s.includes('enoent') || s.includes('not installed')) {
    return 'yt-dlp is missing or could not run';
  }
  if (s.includes('media_element_error') || s.includes('format error') || s.includes('not supported') || s.includes('decode')) {
    return 'audio file failed to decode or play';
  }
  if (raw.length <= 64 && !raw.includes('\n')) return raw;
  return source === 'JioSaavn'
    ? 'stream failed from JioSaavn'
    : source === 'Player'
      ? 'audio stream failed to start'
      : 'could not extract audio';
}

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

  /**
   * JioSaavn first: direct id stream for Saavn tracks, otherwise a strict
   * metadata match (exact title, credited artist, compatible duration) so a
   * wrong song, cover or remix is never returned.
   */
  private async resolveFromSaavn(track: MediaTrack): Promise<{ source: PlaybackSource | null; reason: string }> {
    if (isSourceSimulatedDown('saavn')) {
      return { source: null, reason: 'turned off in test mode' };
    }
    try {
      let url: string | null = null;
      let directIdFailed = false;

      // Tracks that came from JioSaavn already carry a song id.
      if (track.id.startsWith(SAAVN_PREFIX)) {
        url = await withTimeout(
          jioSaavnService.streamForId(track.id.slice(SAAVN_PREFIX.length)).catch(() => null),
          SAAVN_ID_TIMEOUT_MS,
          null,
        );
        if (!url) directIdFailed = true;
      }

      // Every track (YouTube / YouTube Music ids included): match on JioSaavn.
      if (!url) {
        const match = await jioSaavnService.resolveTrackStream(track);
        url = match?.url ?? null;
      }

      if (url && isValidHttpsUrl(url)) {
        return {
          source: { kind: 'remote', url, mimeType: 'audio/mp4', expiresAtMs: null },
          reason: '',
        };
      }
      const saavnReason =
        jioSaavnService.getLastFailureReason(track) ||
        (directIdFailed ? 'direct stream link failed or expired' : 'not found on JioSaavn');
      return { source: null, reason: saavnReason };
    } catch (err) {
      return { source: null, reason: describeExtractionError(err, 'JioSaavn') };
    }
  }

  private async resolveInternal(track: MediaTrack, opts?: RemoteResolveOptions): Promise<PlaybackSource> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { kind: 'unavailable', reason: 'No internet connection.' };
    }
    const isYtId = /^[A-Za-z0-9_-]{11}$/.test(track.id);
    const cloudDown = isSourceSimulatedDown('cloud');
    const ytdlpDown = isSourceSimulatedDown('ytdlp');

    // 1. JioSaavn music API - clean studio audio whenever the song exists.
    const saavn = await this.resolveFromSaavn(track);
    if (saavn.source) return saavn.source;
    const saavnReason = saavn.reason;
    let ytReason = !isYtId ? 'skipped (not a YouTube track)' : '';

    // 2. Local yt-dlp bridge (own network first) for valid YouTube IDs.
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
          ytReason = 'no playable stream link returned';
        } else {
          ytReason = 'yt-dlp bridge is unavailable';
        }
      } catch (err) {
        ytReason = describeExtractionError(err, 'yt-dlp');
      }
    } else if (isYtId && ytdlpDown) {
      ytReason = 'turned off in test mode';
    }

    // Browser preview has no bridge — stream straight from the cloud endpoint.
    if (!window.electronAPI) {
      if (!cloudDown) {
        await waitIfSourceDegraded('cloud');
        return { kind: 'remote', url: `${CLOUD_BASE}/api/stream/${encodeURIComponent(track.id)}` };
      }
      ytReason = 'cloud backup turned off';
    } else if (isYtId && !cloudDown && (!window.electronAPI?.getStreamUrl || ytdlpDown)) {
      // 3. Cloud yt-dlp fallback when main-process bridge is unavailable or yt-dlp is simulated down.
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
          if (data?.error) {
            ytReason = describeExtractionError(data.error, 'Cloud');
          }
        } else {
          ytReason = describeExtractionError(`HTTP ${res.status}`, 'Cloud');
        }
      } catch (err) {
        ytReason = describeExtractionError(err, 'Cloud');
      }
    }

    const parts: string[] = [];
    if (saavnReason) parts.push(`JioSaavn: ${saavnReason}.`);
    if (ytReason) parts.push(`yt-dlp: ${ytReason}.`);
    return {
      kind: 'unavailable',
      reason: parts.length > 0 ? parts.join(' ') : 'No playable stream found on JioSaavn or YouTube.',
    };
  }
}

export const ytMusicRemoteProvider = new YtMusicRemoteProvider();

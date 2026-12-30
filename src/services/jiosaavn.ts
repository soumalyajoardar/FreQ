// JioSaavn music provider (primary audio catalog + direct high-bitrate stream).
//
// FreQ's catalog/search is the FreQ cloud API (YouTube Music metadata), but
// playback audio is resolved from JioSaavn first: when the song exists there,
// the user gets the clean studio track instead of a YouTube extraction (which
// can be a music video, skit or an unrelated upload). YouTube extraction stays
// as the fallback for songs JioSaavn does not carry.
//
// Two layers, reliable first:
//   1. JioSaavn's own endpoint through the main process (`saavn-search` /
//      `saavn-stream`). Main-process fetch skips CORS and Node's crypto
//      decrypts the DES-encoded media URL, so this works with no third party.
//   2. Public deployments of `sumitkolhe/jiosaavn-api`, which return already
//      decrypted `downloadUrl` links. Community instances come and go, so they
//      are the backup rather than the backbone.
//
// Nothing here throws: a failed lookup returns null/[] and the caller keeps its
// existing "unavailable" behaviour.

import { MediaTrack } from '../types';
import { alternateUploadScore, isExactSaavnMatch } from './vibeMatch';
import { isSourceSimulatedDown, waitIfSourceDegraded } from './sourceHealth';
import { isValidHttpsUrl } from './playbackSource';

/** Public deployments of sumitkolhe/jiosaavn-api, tried in order. */
const INSTANCES = ['https://saavn.sumit.co', 'https://saavn.dev'];

/** A dead or rate-limited mirror must never delay playback. */
const TIMEOUT_MS = 3000;
const MIRROR_COOLDOWN_MS = 120_000;
let preferredIndex = 0;
const mirrorCooldownUntil: number[] = INSTANCES.map(() => 0);

const SEARCH_CACHE_TTL_MS = 5 * 60_000;
const STREAM_CACHE_TTL_MS = 6 * 60 * 60_000;
const MISS_CACHE_TTL_MS = 2 * 60_000;
const RESOLVE_QUERY_TIMEOUT_MS = 3500;

function normalizeSaavnMediaUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('http://')) return `https://${trimmed.slice('http://'.length)}`;
  return null;
}

function trimMap<K, V>(map: Map<K, V>, max: number) {
  while (map.size > max) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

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

async function fetchJson(path: string): Promise<any | null> {
  const now = Date.now();
  const order: number[] = [];
  if (mirrorCooldownUntil[preferredIndex] <= now) order.push(preferredIndex);
  for (let i = 0; i < INSTANCES.length; i++) {
    if (i !== preferredIndex && mirrorCooldownUntil[i] <= now) order.push(i);
  }
  if (order.length === 0) return null;

  for (const index of order) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(`${INSTANCES[index]}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timer);
      if (!res.ok) {
        if (res.status === 429 || res.status >= 500 || res.status === 403) {
          mirrorCooldownUntil[index] = Date.now() + MIRROR_COOLDOWN_MS;
        }
        continue;
      }
      const data = await res.json();
      if (!data) continue;
      mirrorCooldownUntil[index] = 0;
      preferredIndex = index;
      return data;
    } catch {
      clearTimeout(timer);
      mirrorCooldownUntil[index] = Date.now() + MIRROR_COOLDOWN_MS;
    }
  }
  return null;
}

interface SaavnLink {
  quality?: string;
  link?: string;
  /** Newer jiosaavn-api builds name the same field `url`. */
  url?: string;
}

function saavnLinkUrl(entry: SaavnLink | null | undefined): string | null {
  if (!entry) return null;
  const raw = entry.link ?? entry.url;
  return typeof raw === 'string' && raw.startsWith('https://') ? raw : null;
}

function qualityValue(quality: string | undefined): number {
  const parsed = parseInt(String(quality || '').replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Highest-bitrate `downloadUrl` entry (320 kbps on most songs). */
function bestAudioLink(list: unknown): string | null {
  if (!Array.isArray(list)) return null;
  const usable = (list as SaavnLink[])
    .map(entry => ({ link: saavnLinkUrl(entry), q: qualityValue(entry?.quality) }))
    .filter((entry): entry is { link: string; q: number } => !!entry.link)
    .sort((a, b) => b.q - a.q);
  return usable[0]?.link ?? null;
}

function bestImageLink(list: unknown): string | null {
  if (!Array.isArray(list)) return null;
  const usable = (list as SaavnLink[])
    .map(entry => ({ link: saavnLinkUrl(entry), size: qualityValue(entry?.quality) }))
    .filter((entry): entry is { link: string; size: number } => !!entry.link)
    .sort((a, b) => b.size - a.size);
  return usable[0]?.link ?? null;
}

function artistNames(value: any): string {
  const primary = value?.artists?.primary;
  if (Array.isArray(primary) && primary.length > 0) {
    return primary
      .map((a: any) => (typeof a?.name === 'string' ? a.name : ''))
      .filter(Boolean)
      .join(', ');
  }
  if (typeof value?.primaryArtists === 'string' && value.primaryArtists.trim()) {
    return value.primaryArtists.replace(/\s*,\s*/g, ', ');
  }
  return 'Unknown artist';
}

function decodeEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/** Normalises the hosted API shape (`name`/`album`/`downloadUrl`). */
function toTrack(raw: any): MediaTrack | null {
  if (!raw) return null;
  const id = typeof raw.id === 'string' ? raw.id : '';
  const title = decodeEntities(typeof raw.name === 'string' ? raw.name : raw.title || '');
  if (!id || !title) return null;

  const album = raw.album;
  const albumName = typeof album === 'string'
    ? decodeEntities(album)
    : typeof album?.name === 'string'
      ? decodeEntities(album.name)
      : '';

  const duration = Number(raw.duration) || 0;

  return {
    id: `saavn:${id}`,
    title,
    artist: decodeEntities(artistNames(raw)),
    album: albumName,
    durationSeconds: duration > 0 ? Math.round(duration) : 0,
    artworkUrl: bestImageLink(raw.image) || (typeof raw.image === 'string' ? raw.image : null),
    // Direct, no-expiry stream: the resolver treats this as an immediate source.
    mediaUri: bestAudioLink(raw.downloadUrl) || (typeof raw.downloadUrl === 'string' ? raw.downloadUrl : null),
    provider: 'jiosaavn',
  };
}

function fromHostedSearch(data: any): MediaTrack[] {
  const results = data?.data?.results ?? data?.results ?? data?.data ?? [];
  if (!Array.isArray(results)) return [];
  return results.map(toTrack).filter((t): t is MediaTrack => !!t);
}

/** Shape returned by the main-process bridge (`saavn-search`). */
function fromDirect(raw: any): MediaTrack | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string') return null;
  const mediaUri = normalizeSaavnMediaUrl(raw.mediaUri);
  return {
    id: `saavn:${raw.id}`,
    title: decodeEntities(raw.title),
    artist: decodeEntities(typeof raw.artist === 'string' && raw.artist.trim() ? raw.artist : 'Unknown artist'),
    album: decodeEntities(typeof raw.album === 'string' ? raw.album : ''),
    durationSeconds: Number(raw.durationSeconds) || 0,
    artworkUrl: typeof raw.artworkUrl === 'string' ? raw.artworkUrl : null,
    mediaUri,
    provider: 'jiosaavn',
  };
}

function cleanSaavnTitle(title: string): string {
  const stripped = (title || '')
    .replace(/[\[\(][^\]\)]*[\]\)]/g, ' ')
    .replace(/\s*[-–—]\s*(?:bonus\s+track|from\b.*|official\b.*|audio\b.*|lyric\b.*|video\b.*)$/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped || (title || '').trim();
}

function primaryArtistName(artist?: string): string {
  const raw = (artist || '').trim();
  if (!raw || /^(unknown artist|various artists|soundcloud|youtube|unavailable on youtube)$/i.test(raw)) return '';
  return raw
    .split(/\s*(?:,|&|;|\/|\bfeat\.?(?=\s|$)|\bft\.?(?=\s|$)|\bfeaturing\b|\bwith\b|\bx\b)\s*/i)[0]
    .trim();
}

function metadataKey(track: MediaTrack): string {
  const title = (track.title || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const artist = (track.artist || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const duration = Math.round(Number(track.durationSeconds) || 0);
  return `${title}|${artist}|${duration}`;
}

function streamCacheKey(track: MediaTrack): string {
  return `${track.id || '__saavn__'}|${metadataKey(track)}`;
}

interface SaavnStreamMatch {
  url: string;
  track: MediaTrack;
}

interface ResolvedStreamEntry extends SaavnStreamMatch {
  resolvedAt: number;
}

const searchCache = new Map<string, { songs: MediaTrack[]; at: number }>();
const resolvedStreamCache = new Map<string, ResolvedStreamEntry>();
const streamMissCache = new Map<string, number>();
const lastFailureReasons = new Map<string, string>();
// Track ids whose stream failed and must fetch a fresh URL by song id on
// retry, even when the search result itself is still cached.
const streamRefreshIds = new Set<string>();

class JioSaavnService {
  /** Search songs. Returns [] when every layer is unreachable. */
  async search(query: string, limit = 20): Promise<MediaTrack[]> {
    if (isSourceSimulatedDown('saavn')) return [];
    const trimmed = (query || '').trim();
    if (trimmed.length < 2) return [];
    await waitIfSourceDegraded('saavn');
    const capped = Math.min(Math.max(limit, 1), 50);
    const cacheKey = `${trimmed.toLowerCase()}|${capped}`;
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() - cached.at < SEARCH_CACHE_TTL_MS) {
      return cached.songs;
    }
    const remember = (songs: MediaTrack[]): MediaTrack[] => {
      if (songs.length > 0) {
        searchCache.set(cacheKey, { songs, at: Date.now() });
        trimMap(searchCache, 80);
      }
      return songs;
    };

    // 1. Direct endpoint (main process) - fastest and never third-party.
    try {
      const direct = await window.electronAPI?.saavnSearch?.(trimmed, capped);
      if (Array.isArray(direct) && direct.length > 0) {
        return remember(direct.map(fromDirect).filter((t): t is MediaTrack => !!t));
      }
    } catch {
      // Fall through to the hosted mirrors.
    }

    // 2. Public deployments of jiosaavn-api.
    const hosted = await fetchJson(`/api/search/songs?query=${encodeURIComponent(trimmed)}&limit=${capped}`);
    return remember(hosted ? fromHostedSearch(hosted) : []);
  }

  /** Direct stream for one Saavn song id (the part after `saavn:`). */
  async streamForId(songId: string): Promise<string | null> {
    if (!songId || isSourceSimulatedDown('saavn')) return null;
    await waitIfSourceDegraded('saavn');

    try {
      const direct = await window.electronAPI?.saavnStream?.(songId);
      const safeDirect = normalizeSaavnMediaUrl(direct);
      if (safeDirect) return safeDirect;
    } catch {
      // Fall through to the hosted mirrors.
    }

    const hosted = await fetchJson(`/api/songs/${encodeURIComponent(songId)}`);
    const list = hosted?.data?.songs ?? hosted?.data ?? hosted?.songs ?? hosted;
    const song = Array.isArray(list) ? list[0] : list;
    return normalizeSaavnMediaUrl(bestAudioLink(song?.downloadUrl) || (typeof song?.downloadUrl === 'string' ? song.downloadUrl : null));
  }

  /** Plain-English reason why the most recent JioSaavn lookup failed for this track. */
  getLastFailureReason(track: MediaTrack): string | null {
    if (!track) return null;
    if (track.id && lastFailureReasons.has(track.id)) return lastFailureReasons.get(track.id)!;
    const key = streamCacheKey(track);
    return lastFailureReasons.get(key) ?? null;
  }

  private rememberFailure(track: MediaTrack, key: string, reason: string) {
    lastFailureReasons.set(key, reason);
    if (track.id) lastFailureReasons.set(track.id, reason);
    trimMap(lastFailureReasons, 200);
  }

  /**
   * Finds the same song on JioSaavn for any track (YouTube/YouTube Music ids
   * included) and returns a verified direct stream. Matching is audio-strict:
   * exact title, credited artist, compatible duration, and no music video,
   * remix, cover or loop variants.
   */
  async resolveTrackStream(track: MediaTrack): Promise<SaavnStreamMatch | null> {
    if (!track) return null;
    const key = streamCacheKey(track);
    if (isSourceSimulatedDown('saavn')) {
      this.rememberFailure(track, key, 'turned off in test mode');
      return null;
    }
    const rawTitle = (track.title || '').trim();
    if (rawTitle.length < 2) {
      this.rememberFailure(track, key, 'song title is missing');
      return null;
    }

    const cached = resolvedStreamCache.get(key);
    if (cached && Date.now() - cached.resolvedAt < STREAM_CACHE_TTL_MS) {
      if (isValidHttpsUrl(cached.url)) {
        lastFailureReasons.delete(key);
        if (track.id) lastFailureReasons.delete(track.id);
        return { url: cached.url, track: cached.track };
      }
      resolvedStreamCache.delete(key);
    }
    const missingAt = streamMissCache.get(key);
    if (missingAt && Date.now() - missingAt < MISS_CACHE_TTL_MS) {
      if (!lastFailureReasons.has(key)) {
        this.rememberFailure(track, key, 'no exact original match found earlier');
      }
      return null;
    }
    const refreshId = track.id || '__saavn__';
    const forceRefresh = streamRefreshIds.has(refreshId);

    const cleanTitle = cleanSaavnTitle(rawTitle);
    if (cleanTitle.length < 2) {
      this.rememberFailure(track, key, 'song title is missing');
      return null;
    }
    const primaryArtist = primaryArtistName(track.artist);
    const queries: string[] = [];
    if (primaryArtist) queries.push(`${cleanTitle} ${primaryArtist}`);
    if (!queries.includes(cleanTitle)) queries.push(cleanTitle);

    const seed: MediaTrack = {
      id: '__saavn_seed__',
      title: rawTitle,
      artist: track.artist || '',
      album: track.album || '',
      durationSeconds: Number(track.durationSeconds) || 0,
      artworkUrl: null,
    };

    let sawSearchResults = false;
    let sawStreamFailure = false;
    let sawSearchError = false;

    const tryMatches = async (songs: MediaTrack[]): Promise<SaavnStreamMatch | null> => {
      const matches = songs
        .filter(song => isExactSaavnMatch(seed, song))
        .map((song, index) => ({ song, index, score: alternateUploadScore(seed, song) }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map(entry => entry.song);

      for (const match of matches.slice(0, 3)) {
        let url = forceRefresh ? null : match.mediaUri || null;
        if (!url) {
          url = await withTimeout(
            this.streamForId(match.id.replace(/^saavn:/, '')).catch(() => null),
            RESOLVE_QUERY_TIMEOUT_MS,
            null,
          );
        }
        const safeUrl = normalizeSaavnMediaUrl(url);
        if (!safeUrl || !isValidHttpsUrl(safeUrl)) {
          sawStreamFailure = true;
          continue;
        }
        const entry: ResolvedStreamEntry = { url: safeUrl, track: match, resolvedAt: Date.now() };
        resolvedStreamCache.set(key, entry);
        streamMissCache.delete(key);
        lastFailureReasons.delete(key);
        if (track.id) lastFailureReasons.delete(track.id);
        streamRefreshIds.delete(refreshId);
        trimMap(resolvedStreamCache, 150);
        return { url: safeUrl, track: match };
      }
      return null;
    };

    for (const query of queries) {
      if (isSourceSimulatedDown('saavn')) break;
      const songs = await withTimeout(
        this.search(query, 12).catch(() => {
          sawSearchError = true;
          return [] as MediaTrack[];
        }),
        RESOLVE_QUERY_TIMEOUT_MS,
        [] as MediaTrack[],
      );
      if (songs.length > 0) sawSearchResults = true;
      const hit = await tryMatches(songs);
      if (hit) return hit;
    }

    const reason = sawStreamFailure
      ? 'matched the song, but its stream link failed'
      : sawSearchError && !sawSearchResults
        ? 'could not reach JioSaavn (network or timeout)'
        : !sawSearchResults
          ? 'not found on JioSaavn'
          : 'no exact original match (only remixes, covers, or different length)';
    this.rememberFailure(track, key, reason);
    streamMissCache.set(key, Date.now());
    trimMap(streamMissCache, 300);
    return null;
  }

  /** Stream lookup by title/artist (used by the playback provider). */
  async resolveStreamByTitle(title: string, artist?: string, durationSeconds?: number): Promise<string | null> {
    const seed: MediaTrack = {
      id: '__saavn_seed__',
      title: title || '',
      artist: artist || '',
      album: '',
      durationSeconds: Number(durationSeconds) || 0,
      artworkUrl: null,
    };
    const match = await this.resolveTrackStream(seed);
    return match?.url ?? null;
  }

  /** Drops cached matches when a resolved stream fails to play. */
  invalidateTrackId(trackId: string): void {
    if (!trackId) return;
    const prefix = `${trackId}|`;
    for (const key of Array.from(resolvedStreamCache.keys())) {
      if (key.startsWith(prefix)) resolvedStreamCache.delete(key);
    }
    for (const key of Array.from(streamMissCache.keys())) {
      if (key.startsWith(prefix)) streamMissCache.delete(key);
    }
    streamRefreshIds.add(trackId);
    // Bound the set by dropping any stale ids if it ever grows large.
    if (streamRefreshIds.size > 300) {
      const first = streamRefreshIds.values().next().value;
      if (first !== undefined) streamRefreshIds.delete(first);
    }
  }

  /** Which layer answered last - handy for diagnostics. */
  get instance(): string {
    return preferredIndex >= 0 ? INSTANCES[preferredIndex] : 'direct:jiosaavn.com';
  }
}

export const jioSaavnService = new JioSaavnService();

// JioSaavn fallback provider (secondary catalog + direct high-bitrate stream).
//
// FreQ's primary catalog is the FreQ cloud API (YouTube Music). When that is
// down, rate-limited, or simply cannot resolve a track, this module talks to
// JioSaavn instead — the service behind `sumitkolhe/jiosaavn-api`.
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
import { isAlternateUploadMatch } from './vibeMatch';
import { isSourceSimulatedDown, waitIfSourceDegraded } from './sourceHealth';

/** Public deployments of sumitkolhe/jiosaavn-api, tried in order. */
const INSTANCES = ['https://saavn.sumit.co', 'https://saavn.dev'];

/** A dead or rate-limited mirror must never delay playback. */
const TIMEOUT_MS = 3500;
const MIRROR_COOLDOWN_MS = 120_000;
let preferredIndex = 0;
const mirrorCooldownUntil: number[] = INSTANCES.map(() => 0);

function normalizeSaavnMediaUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('http://')) return `https://${trimmed.slice('http://'.length)}`;
  return null;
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

class JioSaavnService {
  /** Search songs. Returns [] when every layer is unreachable. */
  async search(query: string, limit = 20): Promise<MediaTrack[]> {
    if (isSourceSimulatedDown('saavn')) return [];
    const trimmed = (query || '').trim();
    if (trimmed.length < 2) return [];
    await waitIfSourceDegraded('saavn');
    const capped = Math.min(Math.max(limit, 1), 50);

    // 1. Direct endpoint (main process) — fastest and never third-party.
    try {
      const direct = await window.electronAPI?.saavnSearch?.(trimmed, capped);
      if (Array.isArray(direct) && direct.length > 0) {
        return direct.map(fromDirect).filter((t): t is MediaTrack => !!t);
      }
    } catch {
      // Fall through to the hosted mirrors.
    }

    // 2. Public deployments of jiosaavn-api.
    const hosted = await fetchJson(`/api/search/songs?query=${encodeURIComponent(trimmed)}&limit=${capped}`);
    return hosted ? fromHostedSearch(hosted) : [];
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
    return bestAudioLink(song?.downloadUrl) || (typeof song?.downloadUrl === 'string' ? song.downloadUrl : null);
  }

  /** Last-resort stream lookup by title/artist (used when yt-dlp fails). */
  async resolveStreamByTitle(title: string, artist?: string, durationSeconds?: number): Promise<string | null> {
    if (isSourceSimulatedDown('saavn')) return null;
    const rawTitle = (title || '').trim();
    const cleanTitle = rawTitle.split('(')[0].split('[')[0].trim();
    if (cleanTitle.length < 2) return null;
    const cleanArtist =
      artist && !/^(unknown artist|unavailable on youtube|soundcloud)$/i.test(artist.trim())
        ? artist.split(',')[0].trim()
        : '';
    const query = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
    const songs = await this.search(query, 6);
    if (songs.length === 0) return null;

    const seedDur = Number(durationSeconds) || 0;
    const seed: MediaTrack = {
      id: '__saavn_seed__',
      title: rawTitle,
      artist: artist || '',
      album: '',
      durationSeconds: seedDur,
      artworkUrl: null,
    };

    // Use the same strict audio-only matcher as alternate uploads: exact title
    // tokens, credited artist, compatible duration and no video/remix variants.
    // This prevents a loosely named result (for example a remix or a music
    // video with street noise) from being played as the song.
    const verified = songs.filter(song => isAlternateUploadMatch(seed, song));

    const match = verified.find(song => song.mediaUri) ?? verified[0];
    if (!match) return null;
    if (match.mediaUri) return match.mediaUri;
    // A hosted result may omit the link; ask for it by id.
    return this.streamForId(match.id.replace(/^saavn:/, ''));
  }

  /** Which layer answered last — handy for diagnostics. */
  get instance(): string {
    return preferredIndex >= 0 ? INSTANCES[preferredIndex] : 'direct:jiosaavn.com';
  }
}

export const jioSaavnService = new JioSaavnService();

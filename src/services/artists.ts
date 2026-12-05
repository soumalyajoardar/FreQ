import { MediaTrack } from '../types';

/**
 * An artist that exists in the user's own library. Everything here is derived
 * on-device from liked songs, plays, playlists and downloads — no network, no
 * account, consistent with FreQ's local-first model.
 */
export interface ArtistSummary {
  /** Stable grouping key (lower-cased, trimmed artist name). */
  key: string;
  /** Display name as it appears on the tracks. */
  name: string;
  /** Artwork from the most-played track that has one. */
  artworkUrl: string | null;
  /** Distinct tracks in the library by this artist. */
  trackCount: number;
  /** Total play count across those tracks. */
  playCount: number;
  /** Timestamp of the most recent play (0 when never played). */
  lastPlayedAt: number;
  /** Deduped tracks, most-played first. */
  tracks: MediaTrack[];
}

export interface ArtistPlayStat {
  track: MediaTrack;
  count: number;
  lastPlayedAt: number;
}

export interface ArtistSource {
  likedTracks?: MediaTrack[];
  recentlyPlayed?: MediaTrack[];
  playlistTracks?: MediaTrack[];
  downloadedTracks?: MediaTrack[];
  playStats?: ArtistPlayStat[];
}

const UNKNOWN = 'unknown artist';

function cleanName(name: string | null | undefined): string {
  return (name || '').trim();
}

function isRealArtist(name: string): boolean {
  return !!name && name.toLowerCase() !== UNKNOWN;
}

function keyOf(name: string): string {
  return name.toLowerCase();
}

/**
 * Groups every track the app knows about into per-artist buckets and ranks
 * them by how much the user actually listens.
 */
export function buildArtistCatalog(source: ArtistSource): ArtistSummary[] {
  interface Bucket {
    name: string;
    tracks: Map<string, { track: MediaTrack; count: number; last: number }>;
  }

  const buckets = new Map<string, Bucket>();

  const addToBucket = (name: string, track: MediaTrack, count: number, last: number) => {
    const key = keyOf(name);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { name, tracks: new Map() };
      buckets.set(key, bucket);
    }
    const existing = bucket.tracks.get(track.id);
    if (existing) {
      existing.count = Math.max(existing.count, count);
      existing.last = Math.max(existing.last, last);
      if (!existing.track.artworkUrl && track.artworkUrl) existing.track = track;
    } else {
      bucket.tracks.set(track.id, { track, count, last });
    }
  };

  const add = (track: MediaTrack | null | undefined, count = 0, last = 0) => {
    if (!track || !track.id) return;
    const raw = cleanName(track.artist);
    if (!isRealArtist(raw)) return;
    // Library credits are often comma-joined ("A, B, C"). List each artist
    // individually so one track can belong to a featured artist too.
    for (const name of raw.split(',').map(part => part.trim())) {
      if (isRealArtist(name)) addToBucket(name, track, count, last);
    }
  };

  source.playStats?.forEach(stat => add(stat.track, stat.count, stat.lastPlayedAt));
  source.recentlyPlayed?.forEach(track => add(track));
  source.likedTracks?.forEach(track => add(track));
  source.playlistTracks?.forEach(track => add(track));
  source.downloadedTracks?.forEach(track => add(track));

  const artists: ArtistSummary[] = [];

  for (const [key, bucket] of buckets) {
    const entries = [...bucket.tracks.values()].sort(
      (a, b) => b.count - a.count || b.last - a.last || a.track.title.localeCompare(b.track.title),
    );
    const tracks = entries.map(entry => entry.track);
    const playCount = entries.reduce((sum, entry) => sum + entry.count, 0);
    const lastPlayedAt = entries.reduce((latest, entry) => Math.max(latest, entry.last), 0);
    const artworkUrl = entries.find(entry => entry.track.artworkUrl)?.track.artworkUrl ?? null;

    artists.push({
      key,
      name: bucket.name,
      artworkUrl,
      trackCount: tracks.length,
      playCount,
      lastPlayedAt,
      tracks,
    });
  }

  artists.sort(
    (a, b) =>
      b.playCount - a.playCount ||
      b.trackCount - a.trackCount ||
      b.lastPlayedAt - a.lastPlayedAt ||
      a.name.localeCompare(b.name),
  );

  return artists;
}

/** Build a stable key for an artist name (used in navigation params). */
export function artistKey(name: string): string {
  return keyOf(cleanName(name));
}

/**
 * A real artist found through the online artist directory (YouTube's verified
 * artist channels). The profile itself is loaded from the catalog API; this
 * record carries the avatar, verified badge and handle used by the page.
 */
export interface GlobalArtist {
  id: string;
  name: string;
  handle: string | null;
  description: string | null;
  artworkUrl: string | null;
  verified: boolean;
}

const globalArtistsById = new Map<string, GlobalArtist>();
const globalSearchCache = new Map<string, { results: GlobalArtist[]; at: number }>();
const GLOBAL_SEARCH_TTL_MS = 5 * 60 * 1000;

/** Cache a directory result so the artist page can show its avatar/badge. */
export function rememberGlobalArtist(artist: GlobalArtist): void {
  if (artist?.id) globalArtistsById.set(artist.id, artist);
}

export function getGlobalArtist(id: string | null | undefined): GlobalArtist | null {
  if (!id) return null;
  return globalArtistsById.get(id) ?? null;
}

/** Search real artists online (bridged through the Electron main process). */
export async function searchGlobalArtists(query: string, force = false): Promise<GlobalArtist[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const key = trimmed.toLowerCase();
  const cached = globalSearchCache.get(key);
  if (!force && cached && Date.now() - cached.at < GLOBAL_SEARCH_TTL_MS) {
    cached.results.forEach(rememberGlobalArtist);
    return cached.results;
  }

  const api = window.electronAPI;
  if (!api?.searchArtists) return [];

  let results: GlobalArtist[] = [];
  try {
    const found = await api.searchArtists(trimmed);
    results = Array.isArray(found) ? found : [];
  } catch {
    results = [];
  }

  results.forEach(rememberGlobalArtist);
  // Never cache an empty list: it may be a transient YouTube hiccup, and a
  // retry should be able to hit the network again.
  if (results.length > 0) {
    globalSearchCache.set(key, { results, at: Date.now() });
  } else {
    globalSearchCache.delete(key);
  }
  if (globalSearchCache.size > 40) {
    let oldestKey: string | null = null;
    let oldestAt = Infinity;
    for (const [cachedKey, entry] of globalSearchCache) {
      if (entry.at < oldestAt) {
        oldestAt = entry.at;
        oldestKey = cachedKey;
      }
    }
    if (oldestKey) globalSearchCache.delete(oldestKey);
  }
  return results;
}

/** True when an artist credit string (often "A, B, C") names this artist. */
export function creditIncludesArtist(credits: string, name: string): boolean {
  const target = keyOf(cleanName(name));
  if (!target) return false;
  return (credits || '')
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
    .map(part => keyOf(cleanName(part)))
    .some(part => part === target);
}

function normalizeSongTitle(title: string): string {
  return (title || '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds the "Popular" list for an artist page: catalog results (relevance
 * ranked, with durations and artwork) first, then any profile-only tracks
 * (e.g. brand-new releases). Duplicates by id or title are removed.
 */
export function mergeArtistTracks(
  profileTracks: MediaTrack[],
  catalogTracks: MediaTrack[],
  artistName: string,
): MediaTrack[] {
  const merged: MediaTrack[] = [];
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();

  const add = (track: MediaTrack) => {
    if (!track?.id) return;
    const titleKey = normalizeSongTitle(track.title);
    if (seenIds.has(track.id) || (titleKey && seenTitles.has(titleKey))) return;
    seenIds.add(track.id);
    if (titleKey) seenTitles.add(titleKey);
    merged.push(track);
  };

  for (const track of catalogTracks) {
    if (creditIncludesArtist(track.artist, artistName)) add(track);
  }
  for (const track of profileTracks) add(track);

  return merged.slice(0, 30);
}

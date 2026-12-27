import { AlbumDetails, ArtistDetails, CatalogItem, CatalogSection, MediaTrack } from '../types';
import { regionDef } from './regions';
import { jioSaavnService } from './jiosaavn';
import {
  artistKeysOf,
  hasUnrequestedVariant,
  isDurationCompatible,
  isSameSong,
  normTitle,
  sharedTitleTokens,
  styleSearchQueriesFor,
} from './vibeMatch';
import { isSourceSimulatedDown, waitIfSourceDegraded } from './sourceHealth';

const BASE_URL = 'https://freq-api.vercel.app';

// Upgrades YouTube / Google thumbnails to 544x544 or maxres
export function upgradeArtworkUrl(url: string | null | undefined, videoId?: string): string | null {
  let clean = typeof url === 'string' ? url.trim() : '';
  if (clean.startsWith('//')) clean = `https:${clean}`;
  else if (clean.startsWith('http://')) clean = `https://${clean.slice('http://'.length)}`;

  if (!clean || clean === 'null') {
    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      // mqdefault is bar-less 16:9 (hqdefault bakes black bars for widescreen).
      return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
    }
    return null;
  }

  try {
    if (clean.includes('googleusercontent.com') || clean.includes('ggpht.com')) {
      const sizeRegex = /=(?:w\d+-h\d+|s\d+)(-[^=/?#]+)?$/;
      if (sizeRegex.test(clean)) {
        return clean.replace(sizeRegex, '=w544-h544-l90-rj');
      } else if (!clean.includes('=')) {
        return `${clean}=w544-h544-l90-rj`;
      }
    }
  } catch (_e) {
    // Keep normalized original
  }
  return clean;
}

// Picks the most reliable thumbnail from a raw list: largest width when
// known, otherwise the last entry (YTM orders smallest-first).
export function pickBestThumbnail(list: any): string | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  const withUrl = list.filter((t: any) => t && typeof t.url === 'string' && t.url);
  if (withUrl.length === 0) return null;
  const withWidth = withUrl.filter((t: any) => typeof t.width === 'number');
  if (withWidth.length > 0) {
    return withWidth.reduce((a: any, b: any) => (b.width > a.width ? b : a)).url;
  }
  return withUrl[withUrl.length - 1].url;
}

export function parseDurationToSeconds(val: any): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    if (val > 10000 && val % 1000 === 0) return Math.round(val / 1000);
    return Math.round(val);
  }
  if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return 0;
    // Format "PT3M14S" or "PT4M30S" (ISO 8601)
    if (s.startsWith('PT') || s.startsWith('pt')) {
      const m = s.match(/(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
      if (m) {
        const h = parseInt(m[1] || '0', 10);
        const min = parseInt(m[2] || '0', 10);
        const sec = parseInt(m[3] || '0', 10);
        const total = h * 3600 + min * 60 + sec;
        if (total > 0) return total;
      }
    }
    // Format "HH:MM:SS" or "MM:SS"
    if (s.includes(':')) {
      const parts = s.split(':').map(p => parseInt(p.trim(), 10));
      if (parts.every(p => !isNaN(p))) {
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      }
    }
    const parsed = parseFloat(s);
    if (!isNaN(parsed) && Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed);
    }
  }
  return 0;
}

export function normalizeTrack(raw: any): MediaTrack {
  const id = raw.id || raw.videoId || '';
  const rawTitle = raw.title ?? raw.name ?? '';
  const title = typeof rawTitle === 'string' && rawTitle.trim() && rawTitle !== 'null'
    ? rawTitle
    : 'Unknown Title';
  let artist = 'Unknown Artist';

  if (typeof raw.artist === 'string' && raw.artist !== 'null') {
    artist = raw.artist;
  } else if (raw.artist && raw.artist.name) {
    artist = raw.artist.name;
  } else if (Array.isArray(raw.artists) && raw.artists.length > 0) {
    artist = raw.artists
      .map((a: any) => (typeof a === 'string' ? a : a.name || ''))
      .filter(Boolean)
      .join(', ');
  }

  let album = 'Single';
  if (typeof raw.album === 'string' && raw.album !== 'null') {
    album = raw.album;
  } else if (raw.album && raw.album.name) {
    album = raw.album.name;
  }

  // Robust multi-source duration extraction (seconds, ms, timestamp strings)
  const parsedDur =
    parseDurationToSeconds(raw.durationSeconds) ||
    parseDurationToSeconds(raw.duration_seconds) ||
    parseDurationToSeconds(raw.durationMs ? Math.round(raw.durationMs / 1000) : null) ||
    parseDurationToSeconds(raw.duration_ms ? Math.round(raw.duration_ms / 1000) : null) ||
    parseDurationToSeconds(raw.duration) ||
    parseDurationToSeconds(raw.duration_string) ||
    parseDurationToSeconds(raw.lengthSeconds) ||
    parseDurationToSeconds(raw.length_seconds) ||
    parseDurationToSeconds(raw.approxDurationMs ? Math.round(raw.approxDurationMs / 1000) : null);

  const durationSeconds = parsedDur > 0 ? parsedDur : 0;

  const artworkUrl = upgradeArtworkUrl(
    raw.artworkUrl || raw.thumbnail || pickBestThumbnail(raw.thumbnails),
    id
  );

  return {
    id,
    title,
    artist,
    album,
    durationSeconds,
    artworkUrl,
    provider: typeof raw.provider === 'string' && raw.provider ? raw.provider : 'youtube_music',
    ...(raw.unavailable ? { unavailable: true, unavailableReason: raw.unavailableReason || 'Song unavailable' } : {}),
  };
}

export interface AutoplaySources {
  watchTracks: MediaTrack[];
  artistPool: MediaTrack[];
  /** Always empty for autoplay; kept so older callers can keep passing it through. */
  catalogSections: CatalogSection[];
  extraTracks: MediaTrack[];
}

function primaryArtistName(artist: string): string {
  const primary = (artist || '')
    .split(/\s*(?:,|&|;|\/|\bfeat\.?\b|\bft\.?\b)\s*/i)[0]
    .trim();
  return primary && !/^(unknown artist|soundcloud|unavailable on youtube)$/i.test(primary) ? primary : '';
}

function searchTextOf(text: string, stripBrackets: boolean): string {
  let s = (text || '').toLowerCase();
  if (stripBrackets) s = s.replace(/[\[\(][^\]\)]*[\]\)]/g, ' ');
  return s
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Relevance score for a search result.
 * Rewards exact/phrase title matches, title-token coverage and artist matches,
 * and demotes unrequested variants (covers, slowed, lo-fi, loops) plus long
 * mixes so direct song queries surface the real song first.
 */
export function searchRelevanceScore(query: string, track: MediaTrack): number {
  const rawQuery = (query || '').trim();
  const nq = searchTextOf(rawQuery, false);
  if (!nq || !track) return 0;
  const words = nq.split(' ').filter(Boolean);
  if (words.length === 0) return 0;

  const titleFull = searchTextOf(track.title || '', false);
  const titleClean = searchTextOf(track.title || '', true);
  const artistText = searchTextOf(track.artist || '', false);
  const albumText = searchTextOf(track.album || '', false);
  const hay = `${titleFull} ${artistText} ${albumText}`.trim();
  if (!hay) return 0;

  let score = 0;
  const matched = words.filter(w => hay.includes(w)).length;
  const titleMatched = words.filter(w => titleFull.includes(w) || titleClean.includes(w)).length;
  const artistMatched = words.filter(w => artistText.includes(w)).length;
  score += (matched / words.length) * 2.0;
  score += (titleMatched / words.length) * 1.8;
  score += (artistMatched / words.length) * 1.0;

  if (titleClean === nq || titleFull === nq) score += 4.0;
  else if (titleClean.startsWith(`${nq} `) || titleFull.startsWith(`${nq} `)) score += 1.6;
  else if (titleFull.includes(nq)) score += 1.0;

  if (artistText === nq) score += 3.0;
  else if (artistText.includes(nq)) score += 1.0;
  if (albumText && albumText === nq) score += 1.2;

  // Every query word is in the title even if the order differs.
  if (words.every(w => titleFull.includes(w) || titleClean.includes(w) || artistText.includes(w))) {
    score += 0.8;
  }

  // Unrequested variants and long mixes rank lower unless the user asked.
  if (hasUnrequestedVariant(rawQuery, track.title || '', '', track.artist || '')) score -= 4.5;
  const asksForMix = /\b(mix|jukebox|compilation|full album|nonstop|non-stop|mashup|hours?)\b/i.test(rawQuery);
  const titleAsksForMix = /\b(full album|jukebox|nonstop|non-stop|mashup|compilation|playlist mix)\b/i.test(track.title || '');
  if (!asksForMix && (track.durationSeconds || 0) > 20 * 60) score -= 1.5;
  if (!asksForMix && titleAsksForMix) score -= 1.5;

  return score;
}

/**
 * Ranks a merged result list by relevance. Exact duplicate ids and the same
 * song under a different upload collapse into the best-scoring copy; ties keep
 * the providers' original order (catalog before YouTube).
 */
export function rankSearchResults(query: string, tracks: MediaTrack[]): MediaTrack[] {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  const best: MediaTrack[] = [];
  const bestScores: number[] = [];
  const seenIds = new Set<string>();

  for (const track of tracks) {
    if (!track || !track.id || seenIds.has(track.id)) continue;
    const score = searchRelevanceScore(query, track);
    const duplicateIndex = best.findIndex(existing => isSameSong(existing, track));
    if (duplicateIndex >= 0) {
      if (score > bestScores[duplicateIndex] + 0.05) {
        best[duplicateIndex] = track;
        bestScores[duplicateIndex] = score;
      }
      continue;
    }
    seenIds.add(track.id);
    best.push(track);
    bestScores.push(score);
  }

  return best
    .map((track, index) => ({ track, score: bestScores[index], index }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(entry => entry.track);
}

function mergeCatalogAndYouTube(
  query: string,
  catalogTracks: MediaTrack[],
  youtubeTracks: MediaTrack[],
): MediaTrack[] {
  const combined = [...(catalogTracks || []), ...(youtubeTracks || [])];
  if (combined.length === 0) return [];
  return rankSearchResults(query, combined);
}

class YtMusicService {
  async searchCatalog(query: string): Promise<MediaTrack[]> {
    if (!query || query.trim().length < 2 || isSourceSimulatedDown('cloud')) return [];
    const trimmed = query.trim();
    await waitIfSourceDegraded('cloud');

    try {
      const res = await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent(trimmed)}`);
      if (res.ok) {
        const data = await res.json();
        const rawList: any[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.tracks)
          ? data.tracks
          : Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data?.songs)
          ? data.songs
          : [];
        if (rawList.length > 0) {
          return rawList.map(normalizeTrack);
        }
      }
    } catch (err) {
      console.warn('Cloud search error:', err);
    }
    return [];
  }

  async searchYouTube(query: string, interactive = false): Promise<MediaTrack[]> {
    if (!query || query.trim().length < 2 || !window.electronAPI?.searchTracks || isSourceSimulatedDown('ytdlp')) return [];
    try {
      await waitIfSourceDegraded('ytdlp');
      const fallbackResults = await window.electronAPI.searchTracks(query.trim(), { interactive });
      if (Array.isArray(fallbackResults) && fallbackResults.length > 0) {
        return fallbackResults.map(normalizeTrack);
      }
    } catch (fbErr) {
      console.error('Local yt-dlp search failed:', fbErr);
    }
    return [];
  }

  /**
   * Queries YouTube Music catalog AND YouTube (`yt-dlp`) in parallel, calling
   * `onUpdate` immediately when fast catalog hits arrive and again after merging
   * unique songs found on YouTube.
   */
  async searchMerged(
    query: string,
    onUpdate?: (tracks: MediaTrack[], isFinal: boolean) => void,
  ): Promise<MediaTrack[]> {
    if (!query || query.trim().length < 2) return [];
    const trimmed = query.trim();

    const catalogPromise = this.searchCatalog(trimmed).then(list => {
      if (list.length > 0) onUpdate?.(rankSearchResults(trimmed, list), false);
      return list;
    });
    const youtubePromise = this.searchYouTube(trimmed, true);

    const [catalog, yt] = await Promise.all([catalogPromise, youtubePromise]);
    let merged = mergeCatalogAndYouTube(trimmed, catalog, yt);

    if (merged.length === 0) {
      try {
        const saavnResults = await jioSaavnService.search(trimmed, 24);
        if (saavnResults.length > 0) merged = rankSearchResults(trimmed, saavnResults);
      } catch (saavnErr) {
        console.warn('JioSaavn search fallback failed:', saavnErr);
      }
    }

    onUpdate?.(merged, true);
    return merged;
  }

  async search(query: string): Promise<MediaTrack[]> {
    if (!query || query.trim().length < 2) return [];
    const trimmed = query.trim();

    const catalog = rankSearchResults(trimmed, await this.searchCatalog(trimmed));
    const hasStrongCatalogHit = catalog.length > 0 && searchRelevanceScore(trimmed, catalog[0]) >= 5.0;
    if (catalog.length > 0 && (hasStrongCatalogHit || !window.electronAPI?.searchTracks)) {
      return catalog;
    }

    // If catalog missed exact hits (e.g. YouTube-only track) or failed, merge YouTube results.
    const yt = await this.searchYouTube(trimmed);
    const merged = mergeCatalogAndYouTube(trimmed, catalog, yt);
    if (merged.length > 0) return merged;

    // Last fallback: JioSaavn (independent catalog + direct streams).
    try {
      const saavnResults = await jioSaavnService.search(trimmed, 24);
      if (saavnResults.length > 0) return rankSearchResults(trimmed, saavnResults);
    } catch (saavnErr) {
      console.warn('JioSaavn search fallback failed:', saavnErr);
    }

    return [];
  }

  /**
   * Discovery search for broad Home rails and mood shelves: uses cloud catalog
   * and JioSaavn without spawning heavy yt-dlp subprocesses unless both fail.
   */
  async searchDiscovery(query: string): Promise<MediaTrack[]> {
    if (!query || query.trim().length < 2) return [];
    const trimmed = query.trim();

    const catalog = await this.searchCatalog(trimmed);
    if (catalog.length >= 4) {
      return catalog;
    }

    try {
      const saavnResults = await jioSaavnService.search(trimmed, 24);
      if (saavnResults.length > 0) {
        if (catalog.length === 0) return saavnResults;
        return mergeCatalogAndYouTube(trimmed, catalog, saavnResults);
      }
    } catch (saavnErr) {
      console.warn('JioSaavn discovery fallback failed:', saavnErr);
    }

    if (catalog.length > 0) return catalog;

    // Only spawn yt-dlp if both cloud catalog and JioSaavn returned nothing.
    return this.searchYouTube(trimmed);
  }

  async getHome(): Promise<{ sections: CatalogSection[] }> {
    if (isSourceSimulatedDown('cloud')) return { sections: [] };
    try {
      await waitIfSourceDegraded('cloud');
      const res = await fetch(`${BASE_URL}/api/home`);
      if (!res.ok) throw new Error(`Home failed: ${res.statusText}`);
      const data = await res.json();
      if (!data || !Array.isArray(data.sections)) return { sections: [] };

      const sections: CatalogSection[] = data.sections.map((sec: any) => ({
        title: sec.title || 'Featured',
        items: (sec.items || []).map((item: any) => {
          const type = (item.type || 'song').toLowerCase() as any;
          const id = item.id || item.videoId || item.albumId || item.playlistId || '';
          return {
            type,
            id,
            title: item.title || item.name || 'Untitled',
            artist: item.artist || undefined,
            artistId: item.artistId || null,
            album: item.album || null,
            year: item.year || null,
            durationSeconds: parseDurationToSeconds(item.durationSeconds ?? item.durationMs ?? item.duration) || 0,
            artworkUrl: upgradeArtworkUrl(item.artworkUrl, id),
          };
        }),
      }));

      return { sections };
    } catch (err) {
      console.error('YtMusic getHome error:', err);
      return { sections: [] };
    }
  }

  async getArtist(artistId: string): Promise<ArtistDetails | null> {
    if (!artistId || isSourceSimulatedDown('cloud')) return null;
    try {
      await waitIfSourceDegraded('cloud');
      const res = await fetch(`${BASE_URL}/api/artists/${artistId}`);
      if (!res.ok) throw new Error(`Artist failed: ${res.statusText}`);
      const data = await res.json();
      return {
        id: data.id || artistId,
        name: data.name || 'Unknown Artist',
        description: data.description,
        artworkUrl: upgradeArtworkUrl(data.artworkUrl),
        topSongs: (data.topSongs || []).map(normalizeTrack),
        albums: (data.albums || []).map((alb: any) => ({
          type: 'album',
          id: alb.id,
          title: alb.title || 'Untitled Album',
          artist: alb.artist || data.name,
          year: alb.year,
          artworkUrl: upgradeArtworkUrl(alb.artworkUrl),
        })),
      };
    } catch (err) {
      console.error('YtMusic getArtist error:', err);
      return null;
    }
  }

  async getAlbum(albumId: string): Promise<AlbumDetails | null> {
    if (!albumId || isSourceSimulatedDown('cloud')) return null;
    try {
      await waitIfSourceDegraded('cloud');
      const res = await fetch(`${BASE_URL}/api/albums/${albumId}`);
      if (!res.ok) throw new Error(`Album failed: ${res.statusText}`);
      const data = await res.json();
      return {
        id: data.id || albumId,
        title: data.title || 'Untitled Album',
        artist: data.artist || 'Unknown Artist',
        artistId: data.artistId,
        year: data.year,
        artworkUrl: upgradeArtworkUrl(data.artworkUrl),
        tracks: (data.tracks || []).map(normalizeTrack),
      };
    } catch (err) {
      console.error('YtMusic getAlbum error:', err);
      return null;
    }
  }
  // Regional home: curated rails per listening country (India default).
  // Cached 10 min fresh in memory + localStorage SWR cache for instant cold start.
  private regionalHomeCache: { at: number; region: string; sections: CatalogSection[] } = { at: 0, region: '', sections: [] };
  private inflightRegionalHome: Map<string, Promise<{ sections: CatalogSection[] }>> = new Map();
  private moodMemCache: Map<string, { at: number; tracks: MediaTrack[] }> = new Map();

  /**
   * Candidate sources for autoplay/radio, fetched in one parallel pass:
   * the seed's YouTube watch radio (the most seed-faithful source), the seed
   * artist's catalogue, any explicit extra search queries and, when the watch
   * radio is unavailable, deterministic style searches inferred from the seed.
   *
   * Regional Home rails are deliberately NOT used here: they are curated for
   * the listening country, not the seed song. Mixing them in made every
   * autoplay queue drift toward the same regional hits regardless of seed.
   */
  async collectAutoplaySources(
    seed: MediaTrack,
    options: { limit?: number; region?: string; extraQueries?: string[] } = {},
  ): Promise<AutoplaySources> {
    const limit = Math.max(5, options.limit ?? 25);
    const artist = primaryArtistName(seed?.artist || '');
    const explicitQueries = (options.extraQueries || [])
      .map(q => (q || '').trim())
      .filter((q, index, arr) => q.length >= 2 && arr.indexOf(q) === index)
      .slice(0, 4);

    const [watchTracks, artistPool, explicitGroups] = await Promise.all([
      this.getWatchForSeed(seed, Math.max(limit, 40)).catch(() => [] as MediaTrack[]),
      artist ? this.search(artist).catch(() => [] as MediaTrack[]) : Promise.resolve([] as MediaTrack[]),
      Promise.all(explicitQueries.map(q => this.searchDiscovery(q).catch(() => [] as MediaTrack[]))),
    ]);

    const extraTracks: MediaTrack[] = explicitGroups.flat();

    // Thin watch queue (catalog-only seed, unavailable radio): fall back to
    // deterministic style searches inferred from the seed itself.
    if (watchTracks.length < 5) {
      const styleQueries = styleSearchQueriesFor(seed)
        .filter(q => !explicitQueries.some(existing => existing.toLowerCase() === q.toLowerCase()));
      if (styleQueries.length > 0) {
        const styleGroups = await Promise.all(
          styleQueries.map(q => this.searchDiscovery(q).catch(() => [] as MediaTrack[])),
        );
        extraTracks.push(...styleGroups.flat());
      }
    }

    return {
      watchTracks,
      artistPool,
      catalogSections: [],
      extraTracks,
    };
  }

  /**
   * Watch radio for any seed. YouTube-shaped seed ids are queried directly;
   * catalog seeds (for example JioSaavn ids) are first matched to a YouTube
   * upload of the same song so their radio is still seed-faithful.
   */
  private async getWatchForSeed(seed: MediaTrack, limit: number): Promise<MediaTrack[]> {
    if (!seed?.id) return [];
    const isYtId = (value: string) => /^[A-Za-z0-9_-]{11}$/.test(value || '');
    const provider = (seed.provider || '').toLowerCase();
    const nonYouTubeProvider = /jiosaavn|spotify|soundcloud|saavn/.test(provider);

    if (!nonYouTubeProvider && isYtId(seed.id)) {
      const direct = await this.getWatch(seed.id, limit).catch(() => [] as MediaTrack[]);
      if (direct.length > 0) return direct;
    }

    // Resolve the seed to a YouTube upload via the fast cloud catalog, then
    // use that upload's radio. Only same-song matches are accepted.
    const title = (seed.title || '')
      .replace(/[\[\(][^\]\)]*[\]\)]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const artist = primaryArtistName(seed.artist || '');
    const query = [title, artist].filter(Boolean).join(' ').trim();
    if (query.length < 2) return [];

    let candidates: MediaTrack[] = [];
    try {
      candidates = await this.searchCatalog(query);
    } catch {
      candidates = [];
    }
    const seedKeys = new Set(artistKeysOf(seed));
    const matchesSeed = (candidate: MediaTrack): boolean => {
      if (!candidate || !isYtId(candidate.id)) return false;
      if (hasUnrequestedVariant(seed.title || '', candidate.title || '', seed.artist || '', candidate.artist || '')) {
        return false;
      }
      if (isSameSong(seed, candidate)) return true;
      const sameArtist = artistKeysOf(candidate).some(key => seedKeys.has(key));
      if (!sameArtist) return false;
      const a = normTitle(seed.title || '');
      const b = normTitle(candidate.title || '');
      if (!a || !b) return false;
      return a === b || a.includes(b) || b.includes(a) || sharedTitleTokens(seed, candidate) >= 2;
    };
    const match =
      candidates.find(c => c.provider === 'youtube_music' && matchesSeed(c)) ||
      candidates.find(matchesSeed);
    if (!match || match.id === seed.id) return [];
    return this.getWatch(match.id, limit).catch(() => [] as MediaTrack[]);
  }

  private static readonly HOME_STORAGE_KEY = 'freq_home_cache_v1';
  private static readonly HOME_FRESH_TTL_MS = 10 * 60 * 1000;
  private static readonly HOME_STALE_TTL_MS = 24 * 60 * 60 * 1000;

  private readHomeStorage(): {
    regions?: Record<string, { at: number; sections: CatalogSection[] }>;
    moods?: Record<string, { at: number; tracks: MediaTrack[] }>;
  } {
    try {
      const raw = localStorage.getItem(YtMusicService.HOME_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private writeHomeStorage(mutator: (data: {
    regions?: Record<string, { at: number; sections: CatalogSection[] }>;
    moods?: Record<string, { at: number; tracks: MediaTrack[] }>;
  }) => void): void {
    try {
      const data = this.readHomeStorage();
      mutator(data);
      localStorage.setItem(YtMusicService.HOME_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota or serialization failures.
    }
  }

  readCachedRegionalHome(regionCode: string): { sections: CatalogSection[]; stale: boolean } | null {
    const def = regionDef(regionCode);
    const now = Date.now();
    if (this.regionalHomeCache.region === def.code && this.regionalHomeCache.sections.length > 0) {
      const age = now - this.regionalHomeCache.at;
      if (age < YtMusicService.HOME_STALE_TTL_MS) {
        return { sections: this.regionalHomeCache.sections, stale: age >= YtMusicService.HOME_FRESH_TTL_MS };
      }
    }
    const stored = this.readHomeStorage().regions?.[def.code];
    if (stored && Array.isArray(stored.sections) && stored.sections.length > 0) {
      const age = now - (stored.at || 0);
      if (age < YtMusicService.HOME_STALE_TTL_MS) {
        this.regionalHomeCache = { at: stored.at, region: def.code, sections: stored.sections };
        return { sections: stored.sections, stale: age >= YtMusicService.HOME_FRESH_TTL_MS };
      }
    }
    return null;
  }

  getCachedMoodTracks(query: string): { tracks: MediaTrack[]; stale: boolean } | null {
    const key = query.trim().toLowerCase();
    if (!key) return null;
    const now = Date.now();
    const mem = this.moodMemCache.get(key);
    if (mem && mem.tracks.length > 0) {
      const age = now - mem.at;
      if (age < YtMusicService.HOME_STALE_TTL_MS) {
        return { tracks: mem.tracks, stale: age >= YtMusicService.HOME_FRESH_TTL_MS };
      }
    }
    const stored = this.readHomeStorage().moods?.[key];
    if (stored && Array.isArray(stored.tracks) && stored.tracks.length > 0) {
      const age = now - (stored.at || 0);
      if (age < YtMusicService.HOME_STALE_TTL_MS) {
        this.moodMemCache.set(key, stored);
        return { tracks: stored.tracks, stale: age >= YtMusicService.HOME_FRESH_TTL_MS };
      }
    }
    return null;
  }

  async searchMoodTracks(query: string, forceRefresh = false): Promise<MediaTrack[]> {
    const key = query.trim().toLowerCase();
    if (!key) return [];
    if (!forceRefresh) {
      const cached = this.getCachedMoodTracks(key);
      if (cached && !cached.stale) return cached.tracks;
    }
    const tracks = (await this.searchDiscovery(query)).slice(0, 12);
    if (tracks.length > 0) {
      const entry = { at: Date.now(), tracks };
      this.moodMemCache.set(key, entry);
      this.writeHomeStorage(data => {
        const moods = { ...(data.moods || {}), [key]: entry };
        const entries = Object.entries(moods).sort((a, b) => b[1].at - a[1].at).slice(0, 8);
        data.moods = Object.fromEntries(entries);
      });
    }
    return tracks;
  }

  async getRegionalHome(regionCode: string, forceRefresh = false): Promise<{ sections: CatalogSection[] }> {
    const def = regionDef(regionCode);
    if (!forceRefresh) {
      const cached = this.readCachedRegionalHome(def.code);
      if (cached && !cached.stale) {
        return { sections: cached.sections };
      }
    }

    const existing = this.inflightRegionalHome.get(def.code);
    if (existing) return existing;

    const task = (async (): Promise<{ sections: CatalogSection[] }> => {
      const results: (CatalogSection | null)[] = new Array(def.rails.length).fill(null);
      let cursor = 0;
      const concurrency = Math.min(3, def.rails.length);
      const workers = Array.from({ length: concurrency }, async () => {
        while (cursor < def.rails.length) {
          const idx = cursor++;
          const rail = def.rails[idx];
          try {
            const tracks = (await this.searchDiscovery(rail.query)).slice(0, 12);
            if (tracks.length === 0) continue;
            results[idx] = {
              title: rail.title,
              items: tracks.map(t => ({
                type: 'song' as const,
                id: t.id,
                title: t.title,
                artist: t.artist,
                artistId: null as string | null,
                album: t.album,
                year: null as string | null,
                durationSeconds: t.durationSeconds,
                artworkUrl: t.artworkUrl,
              })),
            };
          } catch {
            // Skip failed rail without blocking sibling rails.
          }
        }
      });

      await Promise.all(workers);
      const sections = results.filter((s): s is CatalogSection => s !== null);
      if (sections.length > 0) {
        const at = Date.now();
        this.regionalHomeCache = { at, region: def.code, sections };
        this.writeHomeStorage(data => {
          const regions = { ...(data.regions || {}), [def.code]: { at, sections } };
          const entries = Object.entries(regions).sort((a, b) => b[1].at - a[1].at).slice(0, 4);
          data.regions = Object.fromEntries(entries);
        });
      }
      return { sections };
    })();

    this.inflightRegionalHome.set(def.code, task);
    try {
      return await task;
    } finally {
      this.inflightRegionalHome.delete(def.code);
    }
  }

  async getWatch(trackId: string, limit = 25): Promise<MediaTrack[]> {
    if (!trackId || isSourceSimulatedDown('cloud')) return [];
    try {
      await waitIfSourceDegraded('cloud');
      const res = await fetch(`${BASE_URL}/api/watch/${encodeURIComponent(trackId)}?limit=${Math.min(Math.max(limit, 1), 50)}`);
      if (!res.ok) return [];
      const data = await res.json();
      const rawList: any[] = Array.isArray(data?.tracks) ? data.tracks : [];
      return rawList.map(normalizeTrack).filter(t => t.id);
    } catch (err) {
      console.warn('getWatch failed, falling back to local autoplay:', err);
      return [];
    }
  }

  // Multi-platform playlist link import: Spotify, YouTube / YT Music, and SoundCloud.
  // Preserves playlist cover thumbnail and keeps unplayable entries flagged as `unavailable`.
  async importPlaylistLink(url: string): Promise<{
    title: string;
    thumbnailUrl: string | null;
    tracks: MediaTrack[];
    unavailableCount: number;
  } | null> {
    if (!window.electronAPI?.importPlaylistLink || isSourceSimulatedDown('ytdlp')) return null;
    await waitIfSourceDegraded('ytdlp');
    const data = await window.electronAPI.importPlaylistLink(url);
    if (!data || !Array.isArray(data.tracks) || data.tracks.length === 0) return null;

    const title = typeof data.title === 'string' && data.title.trim()
      ? data.title.trim()
      : 'Imported Playlist';
    const thumbnailUrl = typeof data.thumbnailUrl === 'string' && data.thumbnailUrl ? data.thumbnailUrl : null;

    const normWords = (s: string) =>
      s.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter(w => w.length >= 2);
    const stripDecor = (s: string) =>
      s
        .replace(/[\(\[].*?(official|video|audio|lyrics|Visualizer|NCS Release|Remix|feat\.|ft\.|prod\.).*?[\)\]]/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const toUnavailable = (raw: any, idx: number): MediaTrack => ({
      id: raw.id || `unavail_${Date.now()}_${idx}`,
      title: raw.title && raw.title.trim() ? raw.title.trim() : 'Song unavailable',
      artist: raw.artist && raw.artist.trim() ? raw.artist.trim() : 'Unknown Artist',
      album: raw.album || title,
      durationSeconds: typeof raw.durationSeconds === 'number' ? raw.durationSeconds : 0,
      artworkUrl: raw.artworkUrl || thumbnailUrl,
      provider: raw.provider,
      unavailable: true,
      unavailableReason: raw.unavailableReason || 'Song unavailable',
    });

    if (data.source === 'youtube') {
      const tracks = data.tracks
        .map((raw: any, idx: number) =>
          raw?.unavailable
            ? toUnavailable(raw, idx)
            : normalizeTrack({
                id: raw.id,
                title: raw.title,
                artist: raw.artist,
                album: raw.album || title,
                duration: raw.durationSeconds,
                thumbnails: raw.thumbnails,
                artworkUrl: raw.artworkUrl,
              }),
        )
        .filter((t: MediaTrack) => t.id);
      if (tracks.length === 0) return null;
      return {
        title,
        thumbnailUrl: thumbnailUrl || tracks.find(t => !t.unavailable && t.artworkUrl)?.artworkUrl || null,
        tracks,
        unavailableCount: tracks.filter(t => t.unavailable).length,
      };
    }

    // Spotify & SoundCloud: resolve playable matches concurrently against YTM / JioSaavn.
    const resolveExternalTrack = async (raw: any, idx: number): Promise<MediaTrack> => {
      if (raw?.unavailable) return toUnavailable(raw, idx);

      const cleanTitle = stripDecor(String(raw.title || ''));
      const primaryArtist = String(raw.artist || '')
        .split(/[,&]|feat\.|ft\./i)[0]
        .trim();
      const query = primaryArtist && !cleanTitle.toLowerCase().includes(primaryArtist.toLowerCase())
        ? `${cleanTitle} ${primaryArtist}`.trim()
        : cleanTitle || `${raw.title || ''} ${raw.artist || ''}`.trim();
      if (!query || query.length < 2) return toUnavailable(raw, idx);

      let candidates: MediaTrack[] = [];
      try {
        candidates = await this.search(query);
      } catch {}
      if (candidates.length === 0) {
        try {
          candidates = await this.searchYouTube(query);
        } catch {}
      }
      if (candidates.length === 0) {
        try {
          candidates = await jioSaavnService.search(query, 5);
        } catch {}
      }

      const targetTitleWords = normWords(cleanTitle || String(raw.title || ''));
      const targetArtistWords = normWords(String(raw.artist || ''));
      const targetDur = typeof raw.durationSeconds === 'number' ? raw.durationSeconds : 0;

      let best: MediaTrack | null = null;
      let bestScore = -Infinity;
      for (const c of candidates.slice(0, 5)) {
        if (!c.id || c.unavailable) continue;
        if (hasUnrequestedVariant(String(raw.title || ''), c.title || '', String(raw.artist || ''), c.artist || '')) continue;
        if (!isDurationCompatible(targetDur, c.durationSeconds)) continue;
        const candTitleWords = normWords(stripDecor(c.title));
        const titleOverlap = targetTitleWords.filter(w => candTitleWords.includes(w)).length;
        const titleContains =
          targetTitleWords.length > 0 &&
          (c.title.toLowerCase().includes(cleanTitle.toLowerCase()) ||
            cleanTitle.toLowerCase().includes(stripDecor(c.title).toLowerCase()));
        if (targetTitleWords.length > 0 && titleOverlap === 0 && !titleContains) continue;

        let score = titleOverlap * 2 + (titleContains ? 2 : 0);
        const candArtistWords = normWords(c.artist);
        score += targetArtistWords.filter(w => candArtistWords.includes(w)).length * 2;
        if (targetDur > 15 && c.durationSeconds > 15) {
          const diff = Math.abs(c.durationSeconds - targetDur);
          if (diff <= 8) score += 4;
          else if (diff <= 20) score += 2;
          else if (diff > 90) score -= 6;
        }
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }

      if (!best || bestScore < 1) {
        return toUnavailable(raw, idx);
      }

      return {
        id: best.id,
        title: String(raw.title || best.title),
        artist: String(raw.artist || best.artist),
        album: String(raw.album || best.album || title),
        durationSeconds: targetDur > 0 ? targetDur : best.durationSeconds,
        artworkUrl: best.artworkUrl || raw.artworkUrl || thumbnailUrl,
        provider: best.provider || 'youtube_music',
      };
    };

    const tracks: MediaTrack[] = new Array(data.tracks.length);
    const concurrency = 6;
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(concurrency, data.tracks.length) }, async () => {
        while (cursor < data.tracks.length) {
          const myIdx = cursor++;
          tracks[myIdx] = await resolveExternalTrack(data.tracks[myIdx], myIdx);
        }
      }),
    );

    const filtered = tracks.filter(Boolean);
    if (filtered.length === 0) return null;
    return {
      title,
      thumbnailUrl: thumbnailUrl || filtered.find(t => !t.unavailable && t.artworkUrl)?.artworkUrl || null,
      tracks: filtered,
      unavailableCount: filtered.filter(t => t.unavailable).length,
    };
  }
}

export const ytMusicService = new YtMusicService();

import { CatalogSection, MediaTrack, TrackFeedbackEntry, UserPlaylist } from '../types';
import { ytMusicService } from './ytmusic';
import {
  isSameAlbum,
  isSameCoreTitle,
  isSameSong,
  resolveSeedScript,
  scriptScore,
  sharedTitleTokens,
  isUnrequestedVariation,
  primaryArtistKey,
  artistKeysOf,
  artistKeysFromName,
  styleTagsOf,
  MAX_TOKEN_HITS,
} from './vibeMatch';

// Weighted, feedback-aware autoplay ranking.
// Candidates from every source (watch/radio, artist catalogue, explicit/style
// discovery, library) are merged and ranked by one score so backend order
// never wins by default. Seed-faithful sources are always exhausted before
// generic fallback candidates (catalog rails, unrelated library tracks) so
// every song gets a queue in its own style and different seeds do not collapse
// onto the same regional hits. Diversity limits keep one artist or album from
// dominating Up Next.

export interface AutoplayOptions {
  watchTracks?: MediaTrack[];
  artistPool?: MediaTrack[];
  extraTracks?: MediaTrack[];
  feedback?: TrackFeedbackEntry[];
  playStats?: Array<{ track: MediaTrack; count: number; lastPlayedAt: number }>;
  excludeIds?: Iterable<string>;
  /** Clock override used by tests. */
  now?: number;
}

export interface RadioOptions {
  region?: string;
  feedback?: TrackFeedbackEntry[];
  playStats?: Array<{ track: MediaTrack; count: number; lastPlayedAt: number }>;
  limit?: number;
  extraQueries?: string[];
  now?: number;
}

export interface DiscoveryMixInput {
  seed?: MediaTrack | null;
  likedTracks: MediaTrack[];
  recentlyPlayed: MediaTrack[];
  userPlaylists: UserPlaylist[];
  playStats: Array<{ track: MediaTrack; count: number; lastPlayedAt: number }>;
  feedback?: TrackFeedbackEntry[];
  region?: string;
  limit?: number;
  now?: number;
}

type SourceKind = 'catalog' | 'watch' | 'artist' | 'extra' | 'library';

interface CandidateSource {
  track: MediaTrack;
  watchRank: number;
  artistRank: number;
  extraRank: number;
  inWatch: boolean;
  inArtistPool: boolean;
  inExtra: boolean;
  inCatalog: boolean;
  inLibrary: boolean;
}

interface ScoredCandidate {
  track: MediaTrack;
  score: number;
  order: number;
  tier: number;
  primary: string;
  albumKey: string;
}

const FEEDBACK_HALF_LIFE_DAYS = 21;
const FRESH_DISCOVERY_BONUS = 2;
const SCRIPT_MATCH_BONUS = 5;
const STYLE_MATCH_BONUS = 8;
const STYLE_MISMATCH_PENALTY = 10;
const MAX_PER_ARTIST = 2;
const MAX_PER_ALBUM = 1;
const MAX_FEEDBACK_ENTRIES = 800;

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

function cleanArtistPoolName(artist: string): string {
  const primary = primaryArtistKey(artist || '');
  return primary && !/^(unknown artist|soundcloud|unavailable on youtube)$/i.test(primary) ? primary : '';
}

function buildPlayStatMap(
  playStats?: Array<{ track: MediaTrack; count: number; lastPlayedAt: number }>,
): Map<string, { count: number; lastPlayedAt: number }> {
  const map = new Map<string, { count: number; lastPlayedAt: number }>();
  for (const stat of playStats || []) {
    if (!stat?.track?.id) continue;
    map.set(stat.track.id, { count: stat.count || 0, lastPlayedAt: stat.lastPlayedAt || 0 });
  }
  return map;
}

/**
 * Pure ranking pass. All inputs are plain data, so it is deterministic and
 * easy to test without network access.
 */
export function rankAutoplayTracks(
  currentTrack: MediaTrack,
  catalogSections: CatalogSection[] = [],
  likedTracks: MediaTrack[] = [],
  recentlyPlayed: MediaTrack[] = [],
  userPlaylists: UserPlaylist[] = [],
  limit: number = 15,
  options: AutoplayOptions = {},
): MediaTrack[] {
  const capped = Math.max(0, Math.floor(limit));
  if (!currentTrack?.id || capped === 0) return [];
  const now = options.now ?? Date.now();
  const watchTracks = options.watchTracks || [];
  const artistPool = options.artistPool || [];
  const extraTracks = options.extraTracks || [];
  const feedback = (options.feedback || []).slice(0, MAX_FEEDBACK_ENTRIES);
  const statById = buildPlayStatMap(options.playStats);

  const excludeIds = new Set<string>(options.excludeIds || []);
  excludeIds.add(currentTrack.id);

  // --- Artist affinity from likes, history, playlists and real play counts ---
  // Kept deliberately small: personal taste warms an artist, but must never
  // outrank the seed's own radio or let liked songs flood every queue.
  const artistAffinity = new Map<string, number>();
  const bumpArtist = (name: string, weight: number) => {
    for (const key of artistKeysFromName(name || '')) {
      artistAffinity.set(key, (artistAffinity.get(key) || 0) + weight);
    }
  };
  likedTracks.forEach(t => bumpArtist(t.artist, 1.5));
  recentlyPlayed.slice(0, 25).forEach(t => bumpArtist(t.artist, 0.7));
  userPlaylists.forEach(p => p.tracks.forEach(t => bumpArtist(t.artist, 0.7)));
  (options.playStats || []).slice(0, 50).forEach(stat => {
    bumpArtist(stat.track.artist, Math.min(stat.count || 0, 10) * 0.35);
  });

  // --- Decayed behavioural feedback (completions, skips, likes) ---
  const trackFeedback = new Map<string, number>();
  const artistFeedback = new Map<string, number>();
  for (const entry of feedback) {
    if (!entry?.track?.id) continue;
    const ageDays = Math.max(0, (now - (entry.lastAt || now)) / 86400000);
    const decay = Math.pow(0.5, ageDays / FEEDBACK_HALF_LIFE_DAYS);
    const value = (Number(entry.score) || 0) * decay;
    if (Math.abs(value) < 0.01) continue;
    trackFeedback.set(entry.track.id, (trackFeedback.get(entry.track.id) || 0) + value);
    for (const key of artistKeysOf(entry.track)) {
      artistFeedback.set(key, (artistFeedback.get(key) || 0) + value);
    }
  }

  const likedIds = new Set(likedTracks.map(t => t && t.id).filter(Boolean) as string[]);
  const recentIds = new Set(recentlyPlayed.slice(0, 15).map(t => t.id));
  const playlistIds = new Set<string>();
  userPlaylists.forEach(p => p.tracks.forEach(t => { if (t?.id) playlistIds.add(t.id); }));

  // --- Merge every candidate source into one pool ---
  const candidates = new Map<string, CandidateSource>();
  const order: string[] = [];
  const addCandidate = (track: MediaTrack, source: SourceKind, rank: number) => {
    if (!track || !track.id || track.unavailable) return;
    if (excludeIds.has(track.id)) return;
    if (isSameSong(currentTrack, track) || isSameCoreTitle(currentTrack, track)) return;
    // Loops, covers, slowed edits and other variants the seed did not ask for
    // must never slip into autoplay.
    if (isUnrequestedVariation(currentTrack, track)) return;
    let entry = candidates.get(track.id);
    if (!entry) {
      entry = {
        track,
        watchRank: Number.MAX_SAFE_INTEGER,
        artistRank: Number.MAX_SAFE_INTEGER,
        extraRank: Number.MAX_SAFE_INTEGER,
        inWatch: false,
        inArtistPool: false,
        inExtra: false,
        inCatalog: false,
        inLibrary: false,
      };
      candidates.set(track.id, entry);
      order.push(track.id);
    }
    if (source === 'catalog') {
      entry.inCatalog = true;
    } else if (source === 'watch') {
      entry.inWatch = true;
      entry.watchRank = Math.min(entry.watchRank, rank);
    } else if (source === 'artist') {
      entry.inArtistPool = true;
      entry.artistRank = Math.min(entry.artistRank, rank);
    } else if (source === 'extra') {
      entry.inExtra = true;
      entry.extraRank = Math.min(entry.extraRank, rank);
    } else if (source === 'library') {
      entry.inLibrary = true;
    }
  };

  let catalogIndex = 0;
  for (const section of catalogSections || []) {
    if (!section) continue;
    for (const item of section.items || []) {
      if (!item || item.type !== 'song' || !item.id) continue;
      addCandidate({
        id: item.id,
        title: item.title || 'Unknown Title',
        artist: item.artist || 'Unknown Artist',
        album: item.album || 'Single',
        durationSeconds: item.durationSeconds || 0,
        artworkUrl: item.artworkUrl || null,
        provider: 'youtube_music',
      }, 'catalog', catalogIndex);
      catalogIndex++;
    }
  }
  watchTracks.forEach((track, index) => addCandidate(track, 'watch', index));
  artistPool.forEach((track, index) => addCandidate(track, 'artist', index));
  extraTracks.forEach((track, index) => addCandidate(track, 'extra', index));
  likedTracks.forEach(track => addCandidate(track, 'library', 0));
  recentlyPlayed.forEach(track => addCandidate(track, 'library', 0));
  userPlaylists.forEach(p => p.tracks.forEach(track => addCandidate(track, 'library', 0)));

  if (candidates.size === 0) return [];

  const libraryContext = [
    ...recentlyPlayed,
    ...likedTracks,
    ...userPlaylists.flatMap(p => p.tracks),
  ];
  const seedArtistKeys = new Set(artistKeysOf(currentTrack));
  const seedStyleTags = styleTagsOf(currentTrack);
  const resolvedSeedScript = resolveSeedScript(currentTrack, libraryContext);
  // Only boost script match for distinctive non-Latin scripts; Latin matches
  // English, Romanized Hindi, Punjabi, Spanish and Phonk equally (no signal).
  const scriptIsDistinct = resolvedSeedScript !== 'NONE' && resolvedSeedScript !== 'LATIN';

  // --- Score each candidate ---
  const scored: ScoredCandidate[] = [];
  let orderIndex = 0;
  for (const id of order) {
    const entry = candidates.get(id)!;
    const track = entry.track;
    const keys = artistKeysOf(track);
    const sharedArtist = keys.some(k => seedArtistKeys.has(k));
    const sameAlbum = isSameAlbum(currentTrack, track);
    const sharedTokens = Math.min(sharedTitleTokens(currentTrack, track), MAX_TOKEN_HITS);

    const trackStyleTags = styleTagsOf(track);
    let sharedStyleTags = 0;
    if (seedStyleTags.length > 0 && trackStyleTags.length > 0) {
      sharedStyleTags = trackStyleTags.filter(tag => seedStyleTags.includes(tag)).length;
    }
    const libraryRelevant =
      sharedArtist || sameAlbum || sharedStyleTags > 0 || sharedTokens >= 2;

    let score = 0;

    // Source priors: YouTube Music's watch radio reflects real co-listening
    // vibe similarity and MUST lead autoplay. Artist pool and style discovery
    // reinforce or fill thin radios; unrelated library tracks stay in Tier 1.
    if (entry.inWatch) score += 36 + Math.max(0, 14 - entry.watchRank * 0.45);
    if (entry.inArtistPool) score += 10 - Math.min(entry.artistRank, 12) * 0.25;
    if (entry.inExtra) score += 9 - Math.min(entry.extraRank, 12) * 0.25;
    if (entry.inLibrary) score += libraryRelevant ? 3 : 0;

    // Similarity bonuses: reinforce the seed's artist, album, distinctive
    // script and explicit style tags without letting personal history hijack
    // a completely different song's mood.
    if (sharedArtist) score += 14;
    if (sameAlbum) score += 10;
    if (scriptIsDistinct && scriptScore(currentTrack, track, libraryContext) > 0) {
      score += SCRIPT_MATCH_BONUS;
    }
    score += Math.min(sharedTokens, 2) * 3;
    if (sharedStyleTags > 0) {
      score += Math.min(sharedStyleTags, 2) * STYLE_MATCH_BONUS;
    } else if (seedStyleTags.length > 0 && trackStyleTags.length > 0) {
      // Both tracks carry style tags but share none: different scene/genre.
      score -= STYLE_MISMATCH_PENALTY;
    }

    // Personal affinity (tightly bounded so liked/played songs of another mood
    // never drown out the current song's watch radio).
    let affinitySignal = 0;
    for (const key of keys) affinitySignal += artistAffinity.get(key) || 0;
    score += clamp(affinitySignal, 0, 6);
    score += clamp(trackFeedback.get(track.id) || 0, -5, 4) * 5;
    if (keys.length > 0) {
      let artistSignal = 0;
      for (const key of keys) artistSignal += artistFeedback.get(key) || 0;
      score += clamp(artistSignal, -6, 5) * 1.8;
    }
    const stat = statById.get(track.id);
    if (stat) score += Math.min(stat.count || 0, 8) * 0.6;

    // Library membership: favourites can return gently, very recent plays stay
    // demoted so the queue stays fresh and faithful to the seed.
    if (likedIds.has(track.id)) score += 3;
    if (playlistIds.has(track.id)) score += 1;
    if (recentIds.has(track.id)) score -= 10;
    if (!likedIds.has(track.id) && !recentIds.has(track.id) && !playlistIds.has(track.id)) {
      score += FRESH_DISCOVERY_BONUS;
    }

    // Tier 0: seed-faithful candidates (watch radio, artist pool, explicit or
    // style discovery, library songs that actually match the seed).
    // Tier 1: generic fallback (catalog rails, unrelated library songs), only
    // used when tier 0 cannot fill the queue.
    const seedFaithful =
      entry.inWatch || entry.inArtistPool || entry.inExtra || (entry.inLibrary && libraryRelevant);

    scored.push({
      track,
      score,
      order: orderIndex++,
      tier: seedFaithful ? 0 : 1,
      primary: primaryArtistKey(track) || (track.artist || '').trim().toLowerCase(),
      albumKey: (track.album || '').trim().toLowerCase(),
    });
  }

  // Strongest seed-faithful candidates first; earlier source order breaks ties.
  scored.sort((a, b) => a.tier - b.tier || b.score - a.score || a.order - b.order);

  // --- Greedy diverse selection, tier by tier ---
  const artistCounts = new Map<string, number>();
  const albumCounts = new Map<string, number>();
  const selected: MediaTrack[] = [];
  const pool = scored;

  const accept = (candidate: ScoredCandidate) => {
    selected.push(candidate.track);
    if (candidate.primary) {
      artistCounts.set(candidate.primary, (artistCounts.get(candidate.primary) || 0) + 1);
    }
    if (candidate.albumKey && candidate.albumKey !== 'single') {
      albumCounts.set(candidate.albumKey, (albumCounts.get(candidate.albumKey) || 0) + 1);
    }
  };

  const pickPass = (strict: boolean, tier: number) => {
    while (selected.length < capped && pool.length > 0) {
      let bestIdx = -1;
      let bestValue = -Infinity;
      for (let i = 0; i < pool.length; i++) {
        const candidate = pool[i];
        if (candidate.tier !== tier) continue;
        const artists = artistCounts.get(candidate.primary) || 0;
        const albums =
          candidate.albumKey && candidate.albumKey !== 'single'
            ? albumCounts.get(candidate.albumKey) || 0
            : 0;
        if (strict && artists >= MAX_PER_ARTIST) continue;
        if (strict && albums >= MAX_PER_ALBUM) continue;
        if (selected.some(t => isSameSong(t, candidate.track) || isSameCoreTitle(t, candidate.track))) continue;
        // A second track from the same artist only wins when it clearly beats
        // every alternative, and albums never repeat within the same queue.
        const value = candidate.score - artists * 16 - albums * 10;
        if (value > bestValue) {
          bestValue = value;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) break;
      const [chosen] = pool.splice(bestIdx, 1);
      accept(chosen);
    }
  };

  for (const tier of [0, 1]) {
    pickPass(true, tier);
    // Thin seed-faithful pool: relax the artist/album caps before touching the
    // generic fallback tier.
    if (selected.length < capped) pickPass(false, tier);
    if (selected.length >= capped) break;
  }

  return selected;
}

export class AutoplayEngine {
  public static DEFAULT_LIMIT = 15;
  public static POSITION_NUDGE_MAX = 6;

  /**
   * Build the Up Next queue for a seed track.
   * Legacy callers that pass no source options still work: watch, artist and
   * style candidates are fetched here. App passes them in to share one
   * network pass.
   */
  public static async generateAutoplayQueue(
    currentTrack: MediaTrack,
    likedTracks: MediaTrack[] = [],
    recentlyPlayed: MediaTrack[] = [],
    userPlaylists: UserPlaylist[] = [],
    catalogSections: CatalogSection[] = [],
    limit: number = 15,
    options: AutoplayOptions = {},
  ): Promise<MediaTrack[]> {
    const hasExplicitSources =
      options.watchTracks !== undefined ||
      options.artistPool !== undefined ||
      options.extraTracks !== undefined;
    let watchTracks = options.watchTracks || [];
    let artistPool = options.artistPool || [];
    let extraTracks = options.extraTracks || [];

    if (!hasExplicitSources) {
      const sources = await ytMusicService
        .collectAutoplaySources(currentTrack, { limit: Math.max(limit, 25) })
        .catch(() => ({ watchTracks: [], artistPool: [], catalogSections: [], extraTracks: [] }));
      watchTracks = sources.watchTracks;
      artistPool = sources.artistPool;
      extraTracks = sources.extraTracks;
    }

    return rankAutoplayTracks(
      currentTrack,
      catalogSections,
      likedTracks,
      recentlyPlayed,
      userPlaylists,
      limit,
      { ...options, watchTracks, artistPool, extraTracks },
    );
  }

  /** Fresh, diverse queue in the style of this song (Start radio). */
  public static async buildRadioQueue(
    currentTrack: MediaTrack,
    likedTracks: MediaTrack[] = [],
    recentlyPlayed: MediaTrack[] = [],
    userPlaylists: UserPlaylist[] = [],
    options: RadioOptions = {},
  ): Promise<MediaTrack[]> {
    if (!currentTrack?.id) return [];
    const limit = Math.max(1, options.limit ?? 25);
    const sources = await ytMusicService
      .collectAutoplaySources(currentTrack, {
        limit,
        region: options.region,
        extraQueries: options.extraQueries,
      })
      .catch(() => ({ watchTracks: [], artistPool: [], catalogSections: [], extraTracks: [] }));
    return rankAutoplayTracks(
      currentTrack,
      sources.catalogSections,
      likedTracks,
      recentlyPlayed,
      userPlaylists,
      limit,
      {
        watchTracks: sources.watchTracks,
        artistPool: sources.artistPool,
        extraTracks: sources.extraTracks,
        feedback: options.feedback,
        playStats: options.playStats,
        now: options.now,
      },
    );
  }

  /**
   * Discovery Mix: fresh songs for the user's taste profile, excluding songs
   * already in the library so the mix actually discovers something new.
   */
  public static async buildDiscoveryMix(input: DiscoveryMixInput): Promise<MediaTrack[]> {
    const limit = Math.max(1, input.limit ?? 25);
    const pool = [...(input.playStats || [])].sort(
      (a, b) => (b.count || 0) - (a.count || 0) || (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0),
    );
    const usable = (t: MediaTrack | undefined | null): t is MediaTrack =>
      !!t && !!t.id && !/^unknown artist$/i.test((t.artist || '').trim());
    let seed: MediaTrack | null = usable(input.seed) ? input.seed! : pool.find(s => usable(s.track))?.track || null;
    if (!seed) seed = input.likedTracks.find(usable) || input.recentlyPlayed.find(usable) || null;
    if (!seed) return [];

    const sources = await ytMusicService
      .collectAutoplaySources(seed, { limit, region: input.region })
      .catch(() => ({ watchTracks: [], artistPool: [], catalogSections: [], extraTracks: [] }));

    const knownIds = new Set<string>();
    pool.slice(0, 30).forEach(s => { if (s.track?.id) knownIds.add(s.track.id); });
    input.likedTracks.forEach(t => { if (t?.id) knownIds.add(t.id); });
    input.recentlyPlayed.slice(0, 25).forEach(t => { if (t?.id) knownIds.add(t.id); });
    input.userPlaylists.forEach(p => p.tracks.forEach(t => { if (t?.id) knownIds.add(t.id); }));

    const baseOptions: AutoplayOptions = {
      watchTracks: sources.watchTracks,
      artistPool: sources.artistPool,
      extraTracks: sources.extraTracks,
      feedback: input.feedback,
      playStats: input.playStats,
      now: input.now,
    };

    let ranked = rankAutoplayTracks(
      seed,
      sources.catalogSections,
      input.likedTracks,
      input.recentlyPlayed,
      input.userPlaylists,
      limit,
      { ...baseOptions, excludeIds: knownIds },
    );

    // Small or new libraries: allow liked/playlist favourites back before
    // giving up, while still excluding the songs played most recently.
    if (ranked.length < Math.min(8, limit)) {
      const softExclude = new Set<string>();
      pool.slice(0, 12).forEach(s => { if (s.track?.id) softExclude.add(s.track.id); });
      input.recentlyPlayed.slice(0, 12).forEach(t => { if (t?.id) softExclude.add(t.id); });
      const second = rankAutoplayTracks(
        seed,
        sources.catalogSections,
        input.likedTracks,
        input.recentlyPlayed,
        input.userPlaylists,
        limit,
        { ...baseOptions, excludeIds: softExclude },
      );
      const seen = new Set(ranked.map(t => t.id));
      for (const track of second) {
        if (ranked.length >= limit) break;
        if (seen.has(track.id)) continue;
        seen.add(track.id);
        ranked.push(track);
      }
    }

    return ranked.slice(0, limit);
  }

  public static isAutoplaySafeToGenerate(existingQueueSize: number, isExplicitQueue: boolean): boolean {
    return !isExplicitQueue && existingQueueSize <= 1;
  }

  /**
   * Endless autoplay batch builder:
   *  1. Primary seed (current track) watch radio / artist pool / style discovery.
   *  2. Secondary seeds (tail of queue or recent autoplay tracks) when the
   *     primary seed yields fewer than 8 fresh tracks.
   *  3. Broad regional discovery from Home if seed radios return zero new tracks.
   *  4. Last-resort recycling of older tracks (skipping the last 4 played) so
   *     listening never runs out even on tiny or offline catalogs.
   */
  public static async fetchEndlessAutoplayBatch(input: {
    seedTrack: MediaTrack;
    secondarySeeds?: MediaTrack[];
    existingIds: Set<string>;
    likedTracks: MediaTrack[];
    recentlyPlayed: MediaTrack[];
    userPlaylists: UserPlaylist[];
    feedback?: TrackFeedbackEntry[];
    playStats?: Array<{ track: MediaTrack; count: number; lastPlayedAt: number }>;
    region?: string;
    limit?: number;
    allowRecycle?: boolean;
    recyclePool?: MediaTrack[];
  }): Promise<MediaTrack[]> {
    const limit = Math.max(5, input.limit ?? 20);
    const exclude = new Set<string>(input.existingIds);
    const collected: MediaTrack[] = [];
    const collectedIds = new Set<string>();

    const pushUnique = (tracks: MediaTrack[]) => {
      for (const t of tracks) {
        if (!t?.id || exclude.has(t.id) || collectedIds.has(t.id) || t.unavailable) continue;
        collectedIds.add(t.id);
        exclude.add(t.id);
        collected.push(t);
        if (collected.length >= limit) break;
      }
    };

    const runSeed = async (seed: MediaTrack, target: number) => {
      if (!seed?.id || target <= 0) return;
      const sources = await ytMusicService
        .collectAutoplaySources(seed, { limit: Math.max(target, 25), region: input.region })
        .catch(() => ({ watchTracks: [], artistPool: [], catalogSections: [], extraTracks: [] }));
      const ranked = await this.generateAutoplayQueue(
        seed,
        input.likedTracks,
        input.recentlyPlayed,
        input.userPlaylists,
        sources.catalogSections,
        target,
        {
          watchTracks: sources.watchTracks,
          artistPool: sources.artistPool,
          extraTracks: sources.extraTracks,
          feedback: input.feedback,
          playStats: input.playStats,
          excludeIds: exclude,
        },
      );
      pushUnique(ranked);
    };

    await runSeed(input.seedTrack, limit);

    if (collected.length < Math.min(8, limit) && input.secondarySeeds?.length) {
      for (const sec of input.secondarySeeds) {
        if (!sec?.id || sec.id === input.seedTrack.id) continue;
        await runSeed(sec, limit - collected.length);
        if (collected.length >= Math.min(8, limit)) break;
      }
    }

    if (collected.length === 0) {
      try {
        const home = await ytMusicService.getHome().catch(() => ({ sections: [] }));
        const homeTracks: MediaTrack[] = [];
        for (const sec of home.sections || []) {
          for (const item of sec?.items || []) {
            if (item?.type !== 'song' || !item.id) continue;
            homeTracks.push({
              id: item.id,
              title: item.title || 'Untitled',
              artist: item.artist || 'Unknown Artist',
              album: item.album || 'Single',
              durationSeconds: item.durationSeconds || 0,
              artworkUrl: item.artworkUrl || null,
              provider: 'youtube_music',
            });
          }
        }
        pushUnique(homeTracks);
      } catch {}
    }

    if (collected.length === 0 && input.allowRecycle && input.recyclePool?.length) {
      const recentIds = new Set([input.seedTrack.id, ...input.recyclePool.slice(-4).map(t => t.id)]);
      const older = input.recyclePool.filter(t => t?.id && !recentIds.has(t.id) && !t.unavailable);
      const pool = older.length > 0 ? older : input.recyclePool;
      for (const t of pool) {
        if (!t?.id || t.id === input.seedTrack.id || collectedIds.has(t.id) || t.unavailable) continue;
        collectedIds.add(t.id);
        collected.push(t);
        if (collected.length >= Math.min(10, limit)) break;
      }
    }

    return collected;
  }
}

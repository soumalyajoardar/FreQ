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
  detectTrackLanguage,
  resolveSeedLanguage,
  isLanguageCompatible,
  languageMatchBonus,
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

export type AutoplayRadioMode = 'all' | 'familiar' | 'discover' | 'popular' | 'deep_cuts';

export const AUTOPLAY_RADIO_MODES: ReadonlyArray<{ id: AutoplayRadioMode; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'familiar', label: 'Familiar' },
  { id: 'discover', label: 'Discover' },
  { id: 'popular', label: 'Popular' },
  { id: 'deep_cuts', label: 'Deep cuts' },
];

export interface AutoplayOptions {
  watchTracks?: MediaTrack[];
  artistPool?: MediaTrack[];
  extraTracks?: MediaTrack[];
  feedback?: TrackFeedbackEntry[];
  playStats?: Array<{ track: MediaTrack; count: number; lastPlayedAt: number }>;
  excludeIds?: Iterable<string>;
  /** YouTube Music-style Up Next tuner mode (defaults to 'all'). */
  radioMode?: AutoplayRadioMode;
  /** Track IDs appearing in multiple RDAMVM watch radios (co-listening consensus boost). */
  watchConsensusIds?: Iterable<string>;
  /** Primary artists played most recently (prevents back-to-back artist repeats). */
  recentArtists?: Iterable<string>;
  /** Tracks skipped early during the current autoplay session (demoted immediately). */
  sessionSkippedTrackIds?: Iterable<string>;
  /** Per-artist early skip counts during the current session (live suppression). */
  sessionSkippedArtists?: Record<string, number>;
  /** Known duration of the seed track for soft duration-outlier pacing. */
  seedDurationSeconds?: number;
  /** Enable controlled sequence variation so replaying the same seed yields a fresh queue. */
  variation?: boolean;
  /** Track IDs queued recently for this seed (demoted when variation is enabled). */
  recentSeedQueueIds?: Iterable<string>;
  /** Optional RNG override for deterministic tests. */
  rng?: () => number;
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
const RECENT_SEED_REPEAT_PENALTY = 24;
const WATCH_CONSENSUS_BONUS = 14;
const SESSION_ARTIST_SKIP_PENALTY = 22;
const MIN_ARTIST_GAP = 3;
const VARIATION_WINDOW = 6;
const VARIATION_TOP_K = 4;
const MAX_PER_ARTIST = 2;
const MAX_PER_ALBUM = 1;
const MAX_FEEDBACK_ENTRIES = 800;

const SEED_HISTORY_STORAGE_KEY = 'freq_autoplay_seed_history_v1';
const SEED_HISTORY_MAX_SEEDS = 40;
const SEED_HISTORY_MAX_IDS = 12;

type SeedHistoryMap = Record<string, { ids: string[]; at: number }>;

function readSeedHistory(): SeedHistoryMap {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(SEED_HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SeedHistoryMap) : {};
  } catch {
    return {};
  }
}

function writeSeedHistory(map: SeedHistoryMap): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const entries = Object.entries(map)
      .sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0))
      .slice(0, SEED_HISTORY_MAX_SEEDS);
    const trimmed: SeedHistoryMap = {};
    for (const [k, v] of entries) trimmed[k] = v;
    localStorage.setItem(SEED_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {}
}

export function getRecentSeedQueueIds(seedId: string): string[] {
  if (!seedId) return [];
  const entry = readSeedHistory()[seedId];
  return Array.isArray(entry?.ids) ? entry.ids.filter(id => typeof id === 'string' && id) : [];
}

export function recordSeedQueueIds(seedId: string, trackIds: string[]): void {
  if (!seedId || !Array.isArray(trackIds) || trackIds.length === 0) return;
  const map = readSeedHistory();
  const prev = Array.isArray(map[seedId]?.ids) ? map[seedId].ids : [];
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const id of [...trackIds, ...prev]) {
    if (!id || id === seedId || seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
    if (merged.length >= SEED_HISTORY_MAX_IDS) break;
  }
  map[seedId] = { ids: merged, at: Date.now() };
  writeSeedHistory(map);
}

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
  for (const skippedId of options.sessionSkippedTrackIds || []) {
    if (skippedId) excludeIds.add(skippedId);
  }
  const radioMode: AutoplayRadioMode = options.radioMode || 'all';
  const consensusSet = options.watchConsensusIds ? new Set<string>(options.watchConsensusIds) : null;
  const sessionSkippedArtists = options.sessionSkippedArtists || {};
  const seedDur = Number(options.seedDurationSeconds ?? currentTrack.durationSeconds) || 0;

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
  const seedLang = resolveSeedLanguage(currentTrack, [...watchTracks, ...artistPool, ...extraTracks, ...libraryContext]);
  const useVariation = !!options.variation;
  const recentSeedSet = useVariation && options.recentSeedQueueIds
    ? new Set<string>(options.recentSeedQueueIds)
    : null;
  const rng = options.rng ?? Math.random;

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

    // Source priors: YouTube Music's watch radio (RDAMVM) reflects real
    // co-listening vibe similarity and MUST lead autoplay. Consensus across
    // multiple watch radios amplifies confidence like graph propagation.
    if (entry.inWatch) {
      if (radioMode === 'popular') {
        score += 38 + Math.max(0, 18 - entry.watchRank * 0.7);
        if (entry.watchRank < 10) score += 12;
        else if (entry.watchRank >= 25) score -= 8;
      } else if (radioMode === 'deep_cuts') {
        score += 36 + (entry.watchRank >= 10 && entry.watchRank <= 45 ? 10 : 0);
        if (entry.watchRank < 6) score -= 10;
      } else {
        score += 36 + Math.max(0, 14 - entry.watchRank * 0.45);
      }
      if (consensusSet && consensusSet.has(track.id)) {
        score += WATCH_CONSENSUS_BONUS;
      }
    }
    if (entry.inArtistPool) score += 10 - Math.min(entry.artistRank, 12) * 0.25;
    if (entry.inExtra) score += 9 - Math.min(entry.extraRank, 12) * 0.25;
    if (entry.inLibrary) score += libraryRelevant ? 3 : 0;

    // Soft duration pacing (only when both durations are actually known).
    const candDur = Number(track.durationSeconds) || 0;
    if (seedDur > 0 && candDur > 0) {
      const ratio = candDur / seedDur;
      if (ratio > 2.2 || ratio < 0.45 || (seedDur <= 270 && candDur > 540)) {
        score -= 18;
      }
    }

    // Live session skip suppression: skipping an artist early immediately
    // pushes remaining tracks by that artist down the Up Next tail.
    let sessionSkipCount = 0;
    for (const key of keys) {
      const c = Number(sessionSkippedArtists[key]) || 0;
      if (c > sessionSkipCount) sessionSkipCount = c;
    }
    if (sessionSkipCount > 0) {
      score -= Math.min(2, sessionSkipCount) * SESSION_ARTIST_SKIP_PENALTY;
    }

    // Similarity bonuses: reinforce the seed's artist, album, distinctive
    // script and explicit style tags without letting personal history hijack
    // a completely different song's mood.
    if (sharedArtist) score += 14;
    if (sameAlbum) score += 10;
    if (scriptIsDistinct && scriptScore(currentTrack, track, libraryContext) > 0) {
      score += SCRIPT_MATCH_BONUS;
    }
    const candLang = detectTrackLanguage(track);
    const langCompat = isLanguageCompatible(seedLang, candLang);
    score += languageMatchBonus(seedLang, candLang);
    if (recentSeedSet && recentSeedSet.has(track.id)) {
      score -= RECENT_SEED_REPEAT_PENALTY;
    }
    score += Math.min(sharedTokens, 2) * 3;
    if (sharedStyleTags > 0) {
      score += Math.min(sharedStyleTags, 2) * STYLE_MATCH_BONUS;
    } else if (seedStyleTags.length > 0 && trackStyleTags.length > 0) {
      // Both tracks carry style tags but share none: different scene/genre.
      score -= STYLE_MISMATCH_PENALTY;
    }

    // Personal affinity (shaped by the active YT Music radio tuner mode).
    let affinitySignal = 0;
    for (const key of keys) affinitySignal += artistAffinity.get(key) || 0;
    const isKnownTrack = likedIds.has(track.id) || playlistIds.has(track.id) || (statById.get(track.id)?.count || 0) > 0;
    if (radioMode === 'familiar') {
      score += clamp(affinitySignal, 0, 12);
    } else if (radioMode === 'discover') {
      score -= Math.min(10, affinitySignal * 1.4);
    } else {
      score += clamp(affinitySignal, 0, 6);
    }
    score += clamp(trackFeedback.get(track.id) || 0, -5, 4) * 5;
    if (keys.length > 0) {
      let artistSignal = 0;
      for (const key of keys) artistSignal += artistFeedback.get(key) || 0;
      score += clamp(artistSignal, -6, 5) * 1.8;
    }
    const stat = statById.get(track.id);
    if (stat) {
      if (radioMode === 'familiar') {
        score += Math.min(stat.count || 0, 10) * 1.0;
      } else if (radioMode === 'discover') {
        score -= Math.min(stat.count || 0, 6) * 2.0;
      } else if (radioMode === 'deep_cuts' && (stat.count || 0) >= 3) {
        score -= 8;
      } else {
        score += Math.min(stat.count || 0, 8) * 0.6;
      }
    }

    // Library membership tuned to YouTube Music's Familiar / Discover / All modes.
    if (radioMode === 'familiar') {
      if (likedIds.has(track.id)) score += 16;
      if (playlistIds.has(track.id)) score += 10;
      if (recentIds.has(track.id)) score -= 4;
      if (!isKnownTrack && affinitySignal <= 0) score -= 10;
    } else if (radioMode === 'discover') {
      if (likedIds.has(track.id)) score -= 14;
      if (playlistIds.has(track.id)) score -= 12;
      if (recentIds.has(track.id)) score -= 22;
      if (!isKnownTrack && !recentIds.has(track.id)) score += 12;
    } else {
      if (likedIds.has(track.id)) score += 3;
      if (playlistIds.has(track.id)) score += 1;
      if (recentIds.has(track.id)) score -= 10;
      if (!likedIds.has(track.id) && !recentIds.has(track.id) && !playlistIds.has(track.id)) {
        score += FRESH_DISCOVERY_BONUS;
      }
    }

    // Tier 0: seed-faithful & language-compatible (watch radio, artist pool,
    //         explicit/style discovery, relevant library songs).
    // Tier 1: seed-faithful but different language (only used when same-language
    //         candidates run thin so autoplay stays smooth instead of stalling).
    // Tier 2: generic fallback (catalog rails, unrelated library), same language.
    // Tier 3: generic fallback, different language (last resort).
    const seedFaithful =
      entry.inWatch || entry.inArtistPool || entry.inExtra || (entry.inLibrary && libraryRelevant);
    const tier = seedFaithful ? (langCompat ? 0 : 1) : (langCompat ? 2 : 3);

    scored.push({
      track,
      score,
      order: orderIndex++,
      tier,
      primary: primaryArtistKey(track) || (track.artist || '').trim().toLowerCase(),
      albumKey: (track.album || '').trim().toLowerCase(),
    });
  }

  // Strongest seed-faithful candidates first; earlier source order breaks ties.
  scored.sort((a, b) => a.tier - b.tier || b.score - a.score || a.order - b.order);

  // --- Greedy diverse selection with YT Music-style artist gap spacing ---
  const artistCounts = new Map<string, number>();
  const albumCounts = new Map<string, number>();
  const selected: MediaTrack[] = [];
  const seedPrimary = primaryArtistKey(currentTrack) || '';
  const initialRecent: string[] = [];
  for (const raw of options.recentArtists || []) {
    const key = primaryArtistKey(raw || '');
    if (key) initialRecent.push(key);
  }
  if (seedPrimary && initialRecent[initialRecent.length - 1] !== seedPrimary) {
    initialRecent.push(seedPrimary);
  }
  const recentArtistQueue: string[] = initialRecent.slice(-MIN_ARTIST_GAP);
  const pool = scored;

  const isWithinArtistGap = (primary: string): boolean => {
    if (!primary) return false;
    return recentArtistQueue.slice(-MIN_ARTIST_GAP).includes(primary);
  };

  const accept = (candidate: ScoredCandidate) => {
    selected.push(candidate.track);
    if (candidate.primary) {
      artistCounts.set(candidate.primary, (artistCounts.get(candidate.primary) || 0) + 1);
      recentArtistQueue.push(candidate.primary);
    }
    if (candidate.albumKey && candidate.albumKey !== 'single') {
      albumCounts.set(candidate.albumKey, (albumCounts.get(candidate.albumKey) || 0) + 1);
    }
  };

  const pickPass = (strict: boolean, tier: number) => {
    while (selected.length < capped && pool.length > 0) {
      let bestIdx = -1;
      let bestValue = -Infinity;
      const eligible: Array<{ idx: number; value: number }> = [];
      for (let i = 0; i < pool.length; i++) {
        const candidate = pool[i];
        if (candidate.tier !== tier) continue;
        const artists = artistCounts.get(candidate.primary) || 0;
        const albums =
          candidate.albumKey && candidate.albumKey !== 'single'
            ? albumCounts.get(candidate.albumKey) || 0
            : 0;
        const tooSoon = isWithinArtistGap(candidate.primary);
        if (strict && artists >= MAX_PER_ARTIST) continue;
        if (strict && albums >= MAX_PER_ALBUM) continue;
        if (strict && tooSoon) continue;
        if (selected.some(t => isSameSong(t, candidate.track) || isSameCoreTitle(t, candidate.track))) continue;
        // Prefer spacing out artists even when relaxed so back-to-back repeats
        // only happen if the pool genuinely runs out of distinct artists.
        const value = candidate.score - artists * 16 - albums * 10 - (tooSoon ? 28 : 0);
        if (useVariation) eligible.push({ idx: i, value });
        if (value > bestValue) {
          bestValue = value;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) break;
      let chosenIdx = bestIdx;
      if (useVariation && eligible.length > 1) {
        const nearBest = eligible
          .filter(item => item.value >= bestValue - VARIATION_WINDOW)
          .sort((a, b) => b.value - a.value)
          .slice(0, VARIATION_TOP_K);
        if (nearBest.length > 1) {
          const pick = Math.min(nearBest.length - 1, Math.max(0, Math.floor(rng() * nearBest.length)));
          chosenIdx = nearBest[pick].idx;
        }
      }
      const [chosen] = pool.splice(chosenIdx, 1);
      accept(chosen);
    }
  };

  for (const tier of [0, 1, 2, 3]) {
    pickPass(true, tier);
    // Thin pool in this tier: relax the artist/album caps before mixing in the
    // next language or fallback tier.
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
    const ranked = rankAutoplayTracks(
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
        variation: true,
        recentSeedQueueIds: getRecentSeedQueueIds(currentTrack.id),
        now: options.now,
      },
    );
    if (ranked.length > 0) {
      recordSeedQueueIds(currentTrack.id, ranked.slice(0, SEED_HISTORY_MAX_IDS).map(t => t.id));
    }
    return ranked;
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
   * Endless YT Music-style autoplay batch builder:
   *  1. Multi-seed RDAMVM co-listening graph: queries the current seed AND
   *     optionally an anchor track (last completed song) in parallel, boosting
   *     tracks that appear in both radios (consensus propagation).
   *  2. Applies live session skip suppression, artist-gap spacing, radio tuner
   *     mode (All / Familiar / Discover / Popular / Deep cuts), language tiering,
   *     and per-seed variation.
   *  3. Secondary seeds when primary + anchor yield fewer than 8 fresh tracks.
   *  4. Broad regional Home discovery (language-prioritized) if radios return none.
   *  5. Last-resort recycling of older tracks (skipping current + last 4 played).
   */
  public static async fetchEndlessAutoplayBatch(input: {
    seedTrack: MediaTrack;
    anchorTrack?: MediaTrack | null;
    secondarySeeds?: MediaTrack[];
    existingIds: Set<string>;
    likedTracks: MediaTrack[];
    recentlyPlayed: MediaTrack[];
    userPlaylists: UserPlaylist[];
    feedback?: TrackFeedbackEntry[];
    playStats?: Array<{ track: MediaTrack; count: number; lastPlayedAt: number }>;
    region?: string;
    limit?: number;
    radioMode?: AutoplayRadioMode;
    recentArtists?: string[];
    sessionSkippedTrackIds?: Iterable<string>;
    sessionSkippedArtists?: Record<string, number>;
    allowRecycle?: boolean;
    recyclePool?: MediaTrack[];
    variation?: boolean;
    rng?: () => number;
  }): Promise<MediaTrack[]> {
    const limit = Math.max(5, input.limit ?? 20);
    const exclude = new Set<string>(input.existingIds);
    for (const sid of input.sessionSkippedTrackIds || []) {
      if (sid) exclude.add(sid);
    }
    const collected: MediaTrack[] = [];
    const collectedIds = new Set<string>();
    const useVariation = input.variation !== false;
    const radioMode: AutoplayRadioMode = input.radioMode || 'all';
    const primarySeedLang = resolveSeedLanguage(input.seedTrack, [
      ...(input.anchorTrack ? [input.anchorTrack] : []),
      ...(input.secondarySeeds || []),
      ...input.recentlyPlayed,
      ...input.likedTracks,
    ]);

    const pushUnique = (tracks: MediaTrack[]) => {
      for (const t of tracks) {
        if (!t?.id || exclude.has(t.id) || collectedIds.has(t.id) || t.unavailable) continue;
        collectedIds.add(t.id);
        exclude.add(t.id);
        collected.push(t);
        if (collected.length >= limit) break;
      }
    };

    const mergeUniqueTracks = (...groups: MediaTrack[][]): MediaTrack[] => {
      const seen = new Set<string>();
      const out: MediaTrack[] = [];
      for (const g of groups) {
        for (const t of g) {
          if (!t?.id || seen.has(t.id)) continue;
          seen.add(t.id);
          out.push(t);
        }
      }
      return out;
    };

    const runPrimaryAndAnchor = async () => {
      const hasAnchor = !!(input.anchorTrack?.id && input.anchorTrack.id !== input.seedTrack.id);
      const [primarySources, anchorSources] = await Promise.all([
        ytMusicService
          .collectAutoplaySources(input.seedTrack, { limit: Math.max(limit, 30), region: input.region })
          .catch(() => ({ watchTracks: [], artistPool: [], catalogSections: [], extraTracks: [] })),
        hasAnchor
          ? ytMusicService
              .collectAutoplaySources(input.anchorTrack!, { limit: Math.max(limit, 25), region: input.region })
              .catch(() => ({ watchTracks: [], artistPool: [], catalogSections: [], extraTracks: [] }))
          : Promise.resolve({ watchTracks: [] as MediaTrack[], artistPool: [] as MediaTrack[], catalogSections: [], extraTracks: [] as MediaTrack[] }),
      ]);

      const primaryWatchIds = new Set(primarySources.watchTracks.map(t => t.id).filter(Boolean));
      const consensusIds: string[] = [];
      if (hasAnchor && primaryWatchIds.size > 0) {
        for (const t of anchorSources.watchTracks) {
          if (t?.id && primaryWatchIds.has(t.id)) consensusIds.push(t.id);
        }
      }

      const ranked = await this.generateAutoplayQueue(
        input.seedTrack,
        input.likedTracks,
        input.recentlyPlayed,
        input.userPlaylists,
        primarySources.catalogSections,
        limit,
        {
          watchTracks: mergeUniqueTracks(primarySources.watchTracks, anchorSources.watchTracks),
          artistPool: mergeUniqueTracks(primarySources.artistPool, anchorSources.artistPool),
          extraTracks: mergeUniqueTracks(primarySources.extraTracks, anchorSources.extraTracks),
          feedback: input.feedback,
          playStats: input.playStats,
          excludeIds: exclude,
          radioMode,
          watchConsensusIds: consensusIds,
          recentArtists: input.recentArtists,
          sessionSkippedTrackIds: input.sessionSkippedTrackIds,
          sessionSkippedArtists: input.sessionSkippedArtists,
          seedDurationSeconds: input.seedTrack.durationSeconds,
          variation: useVariation,
          recentSeedQueueIds: useVariation ? getRecentSeedQueueIds(input.seedTrack.id) : undefined,
          rng: input.rng,
        },
      );
      pushUnique(ranked);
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
          radioMode,
          recentArtists: input.recentArtists,
          sessionSkippedTrackIds: input.sessionSkippedTrackIds,
          sessionSkippedArtists: input.sessionSkippedArtists,
          seedDurationSeconds: seed.durationSeconds,
          variation: useVariation,
          recentSeedQueueIds: useVariation ? getRecentSeedQueueIds(seed.id) : undefined,
          rng: input.rng,
        },
      );
      pushUnique(ranked);
    };

    await runPrimaryAndAnchor();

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
        // Prefer same/compatible language before mixing in other languages.
        homeTracks.sort((a, b) => {
          const ca = isLanguageCompatible(primarySeedLang, detectTrackLanguage(a)) ? 0 : 1;
          const cb = isLanguageCompatible(primarySeedLang, detectTrackLanguage(b)) ? 0 : 1;
          return ca - cb;
        });
        pushUnique(homeTracks);
      } catch {}
    }

    if (collected.length === 0 && input.allowRecycle && input.recyclePool?.length) {
      const recentIds = new Set([input.seedTrack.id, ...input.recyclePool.slice(-4).map(t => t.id)]);
      const older = input.recyclePool.filter(t => t?.id && !recentIds.has(t.id) && !t.unavailable);
      const pool = (older.length > 0 ? older : input.recyclePool).slice().sort((a, b) => {
        const ca = isLanguageCompatible(primarySeedLang, detectTrackLanguage(a)) ? 0 : 1;
        const cb = isLanguageCompatible(primarySeedLang, detectTrackLanguage(b)) ? 0 : 1;
        return ca - cb;
      });
      for (const t of pool) {
        if (!t?.id || t.id === input.seedTrack.id || collectedIds.has(t.id) || t.unavailable) continue;
        collectedIds.add(t.id);
        collected.push(t);
        if (collected.length >= Math.min(10, limit)) break;
      }
    }

    if (useVariation && collected.length > 0) {
      recordSeedQueueIds(
        input.seedTrack.id,
        collected.slice(0, SEED_HISTORY_MAX_IDS).map(t => t.id),
      );
    }

    return collected;
  }
}

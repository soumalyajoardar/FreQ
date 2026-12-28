import { MediaTrack } from '../types';

// Port of Android VibeMatch.kt — script-aware vibe scoring.
// Same bonuses: artist 50, album 30, script 25, token 4x3, sections 12/10/8/4.
export type TrackScript =
  | 'NONE' | 'BENGALI' | 'DEVANAGARI' | 'TAMIL' | 'TELUGU'
  | 'KANNADA' | 'MALAYALAM' | 'GURMUKHI' | 'GUJARATI'
  | 'ARABIC' | 'CJK' | 'LATIN' | 'OTHER';

export const SAME_ARTIST_BONUS = 50;
export const SAME_ALBUM_BONUS = 30;
export const SAME_SCRIPT_BONUS = 25;
export const TOKEN_BONUS = 4;
export const MAX_TOKEN_HITS = 3;
export const SECTION_TRENDING_BONUS = 12;
export const SECTION_TOP_BONUS = 10;
export const SECTION_HITS_BONUS = 8;
export const SECTION_NEW_BONUS = 4;

export function sectionPopularityBonus(sectionTitle: string): number {
  const t = (sectionTitle || '').toLowerCase();
  let best = 0;
  if (t.includes('trend') || t.includes('chart')) best = Math.max(best, SECTION_TRENDING_BONUS);
  if (/\btop\b/.test(t) || t.includes('viral') || t.includes('popular')) best = Math.max(best, SECTION_TOP_BONUS);
  if (t.includes('hits') || /\bhot\b/.test(t)) best = Math.max(best, SECTION_HITS_BONUS);
  if (t.includes('new')) best = Math.max(best, SECTION_NEW_BONUS);
  return best;
}

function codeIn(code: number, lo: number, hi: number): boolean {
  return code >= lo && code <= hi;
}

export function dominantScript(text: string): TrackScript {
  let latin = 0, bengali = 0, devanagari = 0, tamil = 0, telugu = 0,
    kannada = 0, malayalam = 0, gurmukhi = 0, gujarati = 0,
    arabic = 0, cjk = 0, other = 0;
  for (const ch of text || '') {
    const code = ch.codePointAt(0) || 0;
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) || (code >= 192 && code <= 591)) latin++;
    else if (codeIn(code, 0x0980, 0x09FF)) bengali++;
    else if (codeIn(code, 0x0900, 0x097F)) devanagari++;
    else if (codeIn(code, 0x0B80, 0x0BFF)) tamil++;
    else if (codeIn(code, 0x0C00, 0x0C7F)) telugu++;
    else if (codeIn(code, 0x0C80, 0x0CFF)) kannada++;
    else if (codeIn(code, 0x0D00, 0x0D7F)) malayalam++;
    else if (codeIn(code, 0x0A00, 0x0A7F)) gurmukhi++;
    else if (codeIn(code, 0x0A80, 0x0AFF)) gujarati++;
    else if (codeIn(code, 0x0600, 0x06FF)) arabic++;
    else if (codeIn(code, 0x3040, 0x30FF) || codeIn(code, 0x4E00, 0x9FFF) || codeIn(code, 0xAC00, 0xD7AF)) cjk++;
    else if (/\p{L}/u.test(ch)) other++;
  }
  const ranked: Array<[TrackScript, number]> = [
    ['BENGALI', bengali], ['DEVANAGARI', devanagari], ['TAMIL', tamil],
    ['TELUGU', telugu], ['KANNADA', kannada], ['MALAYALAM', malayalam],
    ['GURMUKHI', gurmukhi], ['GUJARATI', gujarati], ['ARABIC', arabic],
    ['CJK', cjk], ['LATIN', latin], ['OTHER', other],
  ];
  let best: TrackScript = 'NONE';
  let bestCount = 0;
  for (const [s, c] of ranked) {
    if (c > bestCount) { bestCount = c; best = s; }
  }
  return bestCount === 0 ? 'NONE' : best;
}

export function trackScriptOf(track: MediaTrack): TrackScript {
  const titleScript = dominantScript(track.title || '');
  if (titleScript !== 'NONE' && titleScript !== 'LATIN') return titleScript;
  return dominantScript(`${track.title || ''} ${track.artist || ''} ${track.album || ''}`);
}

function pickDominant(counts: Map<TrackScript, number>, nativeFirstOnTie: boolean): TrackScript {
  if (counts.size === 0) return 'NONE';
  if (!nativeFirstOnTie) {
    let best: TrackScript = 'NONE';
    let bestN = -1;
    counts.forEach((n, s) => { if (n > bestN) { bestN = n; best = s; } });
    return best;
  }
  const rank = (s: TrackScript) => (s === 'LATIN' ? 1 : s === 'OTHER' ? 2 : s === 'NONE' ? 3 : 0);
  const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || rank(a[0]) - rank(b[0]));
  return entries[0]?.[0] || 'NONE';
}

export function dominantScriptOfTracks(tracks: MediaTrack[], nativeFirstOnTie = false): TrackScript {
  const counts = new Map<TrackScript, number>();
  for (const t of tracks) {
    const s = trackScriptOf(t);
    if (s === 'NONE') continue;
    counts.set(s, (counts.get(s) || 0) + 1);
  }
  return pickDominant(counts, nativeFirstOnTie);
}

export function dominantTitleScript(tracks: MediaTrack[], nativeFirstOnTie = false): TrackScript {
  const counts = new Map<TrackScript, number>();
  for (const t of tracks) {
    const s = dominantScript(t.title || '');
    if (s === 'NONE') continue;
    counts.set(s, (counts.get(s) || 0) + 1);
  }
  return pickDominant(counts, nativeFirstOnTie);
}

export function resolveSeedScript(seed: MediaTrack, libraryTracks: MediaTrack[] = []): TrackScript {
  const own = trackScriptOf(seed);
  if (own !== 'LATIN' && own !== 'NONE') return own;
  if (libraryTracks.length > 0) {
    const byArtist = libraryTracks.filter(t => isSameArtist(seed, t));
    if (byArtist.length > 0) {
      const artistScript = dominantTitleScript(byArtist, true);
      if (artistScript !== 'NONE') return artistScript;
    }
    if (own !== 'LATIN') {
      const libScript = dominantScriptOfTracks(libraryTracks);
      if (libScript !== 'NONE') return libScript;
    }
  }
  return own;
}

/** Split an artist credit ("A, B feat. C", "A x B") into individual names. */
export function artistKeysFromName(name: string): string[] {
  return (name || '')
    .split(/\s*(?:,|&|;|\/|\bfeat\.?(?=\s|$)|\bft\.?(?=\s|$)|\bfeaturing\b|\bwith\b|\bx\b)\s*/i)
    .map(part => part.trim().toLowerCase())
    .filter(part => part.length > 0 && part !== 'unknown artist');
}

export function artistKeysOf(track: MediaTrack): string[] {
  return artistKeysFromName(track?.artist || '');
}

/** The first credited artist, used as the diversity bucket key. */
export function primaryArtistKey(trackOrName: MediaTrack | string): string {
  const name = typeof trackOrName === 'string' ? trackOrName : trackOrName?.artist || '';
  const keys = artistKeysFromName(name);
  return keys[0] || (name || '').trim().toLowerCase();
}

export function isSameArtist(a: MediaTrack, b: MediaTrack): boolean {
  const ka = artistKeysOf(a);
  if (ka.length === 0) return false;
  const kb = new Set(artistKeysOf(b));
  if (kb.size === 0) return false;
  return ka.some(k => kb.has(k));
}

export function isSameAlbum(a: MediaTrack, b: MediaTrack): boolean {
  const ka = (a.album || '').trim().toLowerCase();
  const kb = (b.album || '').trim().toLowerCase();
  if (!ka || !kb) return false;
  if (ka === 'single' || kb === 'single') return false;
  return ka === kb;
}

// Normalized title for duplicate detection: lowercase, bracket content
// dropped ("Kaahe Mose (Lyrical)" → "kaahe mose"), punctuation dropped.
export function normTitle(title: string): string {
  return (title || '')
    .toLowerCase()
    .replace(/[([][^()\][\]]*[)\]]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Same song under a different upload (different videoId, same title +
// overlapping artist). Such dupes must never fill Up Next — the queue
// should vibe-match, not echo the current song.
export function isSameSong(a: MediaTrack, b: MediaTrack): boolean {
  const ta = normTitle(a.title || '');
  const tb = normTitle(b.title || '');
  if (!ta || ta !== tb) return false;
  const aa = (a.artist || '').trim().toLowerCase();
  const bb = (b.artist || '').trim().toLowerCase();
  if (!aa || !bb) return false;
  return aa === bb || aa.includes(bb) || bb.includes(aa);
}

function cleanTitleForAlternateMatch(str: string): string {
  return (str || '')
    .toLowerCase()
    .replace(/[\[\(][^\]\)]*[\]\)]/g, ' ')
    .replace(/\b(official|music|video|full video|lyrical video|audio|lyric|lyrics|full|song|hd|4k|remastered|version|visualizer|feat|ft|bonus track|bonus)\b/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function foldVowels(s: string): string {
  return (s || '').replace(/aa+/g, 'a').replace(/ee+/g, 'i').replace(/oo+/g, 'u');
}

// Tags that mark an upload as a different listening experience (loops,
// stretched edits, nightcore and similar variants). A candidate carrying one
// is only allowed when the seed title already asked for it.
const VARIANT_PATTERNS: RegExp[] = [
  /\bkaraoke\b/i,
  /\binstrumental\b/i,
  /\ba\s*capp?ella\b/i,
  /\bvocals?\s+only\b/i,
  /\bonly\s+vocals?\b/i,
  /\bvoice\s+only\b/i,
  /\bwithout\s+music\b/i,
  /\bno\s+music\b/i,
  /\bno\s+vocals?\b/i,
  /[-–—]\s*vocals?\b/i,
  /\bvocals?\s+(?:version|edit|mix|stem|track|cut|edition|take)\b/i,
  /\braw\s+(?:version|audio|vocals?|voice)\b/i,
  /\bstripped\b/i,
  /\bdemo\b/i,
  /\bcover(?:s|ed)?\b/i,
  /\bremix(?:ed|es)?\b/i,
  /\brelight\b/i,
  /\brework(?:ed|s)?\b/i,
  /\brefix\b/i,
  /\bbootleg\b/i,
  /\bmashup\b/i,
  /\blo-?fi\b/i,
  /\bslowed\b/i,
  /\breverb\b/i,
  /\breprise\b/i,
  /\bacoustic\b/i,
  /\bunplugged\b/i,
  /\bnightcore\b/i,
  /\bsped[- ]?up\b/i,
  /\bspeed[- ]?up\b/i,
  /\b8d(?:\s+audio)?\b/i,
  /\bbass[- ]?boost(?:ed)?\b/i,
  /\bextended\b/i,
  /\bvip(?:\s+(?:mix|edit|remix))?\b/i,
  /\b(?:female|male|sad|happy|duet|solo|piano|guitar|flute|violin|sitar|orchestral|symphony|strip(?:ped)?|choir|a\s*cappella|wedding(?:\s+\w+)?|trending|dj|club|party|synthwave|binaural|chipmunk|slow\s*motion)\s+(?:version|cover|mix|edit|flip|remix)\b/i,
  /[\(\[]\s*(?:guitar|piano|flute|violin|live|edit|mix|flip|relight|rework|refix|vip|unplugged|acoustic|female|male|sad|stripped|synthwave|phonk|binaural|chipmunk|wedding|dj|vocals?|acapella|a\s*cappella|stem|stems)\s*[\)\]]/i,
  /\blive\s+(?:session|version|at|in|from|performance|concert|recording)\b/i,
  /\bloop(?:ed|ing|s)?\b/i,
  /\b(?:16d|3d(?:\s+audio)?|binaural|chipmunk|jukebox|non[- ]?stop|full\s+album|compilation)\b/i,
  /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s*(?:hours?|hrs?|minutes?|mins?)\b/i,
  // DJ / EDM / club edits are different recordings, not the same song.
  /\b(?:edm|dj|club|dance|party|trap|hip[- ]?hop|bollywood|punjabi|bass|chill|summer|festival)\s+(?:mix|edit|flip|rework|relight)\b/i,
  // Music videos often carry skits, dialogue or location noise; only pure
  // audio uploads are safe fallbacks for a song.
  /\bmusic\s+video\b/i,
  /\bofficial\s+video\b/i,
  /\bfull\s+video\b/i,
  /\bvideo\s+song\b/i,
  /\bshort\s+film\b/i,
  /\b(?:whatsapp\s+)?status(?:\s+video)?\b/i,
  /\bringtone\b/i,
  /\breaction\b/i,
  /\binterview\b/i,
  /\bpodcast\b/i,
  /\bvlog\b/i,
  /\bgameplay\b/i,
  /\bprank\b/i,
  /\bskit\b/i,
  /\bcomedy\b/i,
  /\bmaking\b/i,
  /\bteaser\b/i,
  /\btrailer\b/i,
  /\bnoise\b/i,
  /\bsfx\b/i,
  /\bdialogues?\b/i,
  /\bmonologue\b/i,
  /\b(?:street|traffic|road|car|cars|drive|driving)\s+(?:noise|noises|sound|sounds|ambience|ambiance)\b/i,
];

/** True for a plain video upload that is not a lyric/visualizer/audio video. */
export function isVideoOnlyUpload(seedTitle: string, candTitle: string): boolean {
  const seed = (seedTitle || '').toLowerCase();
  const cand = (candTitle || '').toLowerCase();
  if (!/\bvideo\b/.test(cand) || /\bvideo\b/.test(seed)) return false;
  if (/\b(?:lyric|lyrical|lyrics|visuali[sz]er|audio)\b/.test(cand)) return false;
  return true;
}

/** True when the candidate carries a loop/extended/variant tag the seed did not ask for. */
export function hasUnrequestedVariant(seedTitle: string, candTitle: string, seedArtist = '', candArtist = ''): boolean {
  const seedText = `${seedTitle || ''} ${seedArtist || ''}`.toLowerCase();
  const candText = `${candTitle || ''} ${candArtist || ''}`.toLowerCase();
  if (!candText.trim()) return false;
  if (isVideoOnlyUpload(seedTitle, candTitle)) return true;
  return VARIANT_PATTERNS.some(re => re.test(candText) && !re.test(seedText));
}

export function isUnrequestedVariation(seed: MediaTrack, cand: MediaTrack): boolean {
  return hasUnrequestedVariant(seed?.title || '', cand?.title || '', seed?.artist || '', cand?.artist || '');
}

/**
 * Alternate streams must roughly match the seed's length. Unknown durations
 * are allowed (some providers omit them), but known wildly different lengths
 * (for example a 1-hour loop vs a 3-minute song) are rejected.
 */
export function isDurationCompatible(
  seedDurationSec: number | null | undefined,
  candDurationSec: number | null | undefined,
): boolean {
  const a = Number(seedDurationSec) || 0;
  const b = Number(candDurationSec) || 0;
  if (a <= 0 || b <= 0) return true;
  // Tight enough to reject music videos carrying intros/outros (for example a
  // 3:08 song vs a 3:47 music video) while still allowing normal metadata drift.
  const tolerance = Math.max(15, Math.round(a * 0.10));
  return Math.abs(a - b) <= tolerance;
}

/** Sanity check for the actual decoded media length against the song metadata. */
export function isPlausibleAudioDuration(
  expectedDurationSec: number | null | undefined,
  actualDurationSec: number | null | undefined,
): boolean {
  const expected = Number(expectedDurationSec) || 0;
  const actual = Number(actualDurationSec);
  if (!Number.isFinite(actual) || actual <= 0) return true;
  if (!Number.isFinite(expected) || expected <= 0) return true;
  const slack = Math.max(600, expected * 3);
  return actual <= expected + slack;
}

function matchTokens(text: string): string[] {
  return foldVowels(
    (text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .split(' ')
    .filter(Boolean);
}

function alternateArtistKeys(artist: string): string[] {
  return (artist || '')
    .toLowerCase()
    .replace(/[\[\(][^\]\)]*[\]\)]/g, ' ')
    .replace(/\s*[-–—]\s*(?:topic|official)\s*$/i, ' ')
    .split(/\s*(?:,|&|;|\/|\band\b|\bfeat\.?(?=\s|$)|\bft\.?(?=\s|$)|\bfeaturing\b|\bwith\b|\bx\b)\s*/i)
    .map(part => matchTokens(part).filter(t => t !== 'topic' && t !== 'official').join(' '))
    .map(part => part.replace(/\b(?:topic|official)\s*$/i, '').trim())
    .filter(part => part.length >= 2 && !/^(unknown artist|youtube|topic|soundcloud|unavailable on youtube)$/.test(part));
}

function containsTokenPhrase(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    let all = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        all = false;
        break;
      }
    }
    if (all) return true;
  }
  return false;
}

// Extra words that signal a video/context clip rather than the song upload.
const EXTRA_NOISE_TOKENS = /\b(?:vocal|vocals|acapella|karaoke|instrumental|stem|stems|street|streets|traffic|road|roads|car|cars|drive|driving|ride|vlog|noise|noises|sound|sounds|ambience|ambiance|sfx|status|ringtone|reaction|interview|podcast|gameplay|prank|skit|comedy|making|trailer|teaser|movie|film|cinema|scene|scenes|clip|clips|footage)\b/i;

/**
 * Strict alternate-upload matcher for dead-stream fallbacks.
 * Accepts only an audio upload of the same title (allowing artist/album names in
 * the candidate title), same credited artist, compatible duration and a clean
 * non-video title. Music videos, noisy/story videos, remixes, covers, loops,
 * other artists' same-named songs and unrelated uploads are rejected.
 */
export function isAlternateUploadMatch(
  seed: MediaTrack,
  cand: MediaTrack,
  opts?: { ignoreDuration?: boolean },
): boolean {
  if (!cand || !cand.id || cand.id === seed.id) return false;
  if (isUnrequestedVariation(seed, cand)) return false;
  if (!opts?.ignoreDuration && !isDurationCompatible(seed.durationSeconds, cand.durationSeconds)) return false;

  const seedTokens = matchTokens(cleanTitleForAlternateMatch(seed.title)).filter(w => w.length >= 2);
  const candTokens = matchTokens(cleanTitleForAlternateMatch(cand.title)).filter(w => w.length >= 2);
  if (seedTokens.length === 0 || candTokens.length === 0) return false;

  const candTokenSet = new Set(candTokens);
  if (!seedTokens.every(t => candTokenSet.has(t))) return false;

  // Allowed extra title words: names of the seed's credited artists and album,
  // e.g. "Noor, Khan, Madhurxo - Aarzu (Official Audio)" for seed "Aarzu".
  const allowed = new Set<string>(seedTokens);
  const allowFrom = (text: string | undefined | null) => {
    for (const token of matchTokens(text || '')) allowed.add(token);
  };
  allowFrom(seed.artist);
  allowFrom(seed.album);
  const extras = Array.from(new Set(candTokens.filter(t => !allowed.has(t))));
  if (extras.length > 1) return false;
  if (extras.some(t => EXTRA_NOISE_TOKENS.test(t))) return false;

  const artistKeys = alternateArtistKeys(seed.artist || '');
  if (artistKeys.length > 0) {
    const candMetaTokens = matchTokens(`${cand.title || ''} ${cand.artist || ''}`);
    const candCompact = candMetaTokens.join('');
    // Match credited names as a token phrase, allowing spacing differences in
    // names (for example "Roop Kumar Rathod" vs "Roopkumar Rathod") and
    // spelling-insensitive vowel folds already applied by matchTokens.
    const artistMatches = artistKeys.some(key => {
      const keyTokens = key.split(' ').filter(Boolean);
      if (containsTokenPhrase(candMetaTokens, keyTokens)) return true;
      const compactKey = keyTokens.join('');
      return compactKey.length >= 4 && candCompact.includes(compactKey);
    });
    if (!artistMatches) return false;
  }

  return true;
}

// Bracketed annotations allowed on an exact JioSaavn studio match even when
// absent from the thumbnail title (soundtrack credit, featured artist, audio
// release metadata). Everything else in brackets (e.g. "(Slow)", "(Sad)",
// "(Special)", "(Tribute)") signals a different recording or edit.
const ALLOWED_BRACKET_NOTE = /^(?:from\b|feat\.?\b|ft\.?\b|featuring\b|with\b|official\b|audio\b|lyric|visuali[sz]er\b|original\s+motion\s+picture|motion\s+picture|soundtrack\b|ost\b|movie\b|film\b|bonus\s+track\b|explicit\b|clean\b|remaster(?:ed)?\b|title\s+track\b|full\s+song\b|radio\s+edit\b|album\s+version\b|single\b|\d{4}\b)/i;

function hasUnmatchedBracketDescriptor(seedTitle: string, candTitle: string): boolean {
  const seedNotes = new Set<string>();
  for (const m of (seedTitle || '').matchAll(/[([]([^()\][\]]+)[)\]]/g)) {
    const k = matchTokens(m[1]).join(' ');
    if (k) seedNotes.add(k);
  }
  for (const m of (candTitle || '').matchAll(/[([]([^()\][\]]+)[)\]]/g)) {
    const raw = m[1].trim();
    const k = matchTokens(raw).join(' ');
    if (!k || seedNotes.has(k)) continue;
    if (ALLOWED_BRACKET_NOTE.test(raw)) continue;
    return true;
  }
  return false;
}

function artistMatchesList(key: string, candArtistTokens: string[], candArtistCompact: string): boolean {
  const keyTokens = key.split(' ').filter(Boolean);
  if (keyTokens.length === 0) return true;
  if (containsTokenPhrase(candArtistTokens, keyTokens)) return true;
  const compactKey = keyTokens.join('');
  return compactKey.length >= 4 && candArtistCompact.includes(compactKey);
}

/**
 * Exact JioSaavn studio matcher for Windows playback:
 * only accepts a JioSaavn entry that matches the thumbnail's exact core title,
 * credited artists (checked strictly against `cand.artist`, never `cand.title`),
 * compatible duration, and carries no unrequested variant or descriptor.
 * When no JioSaavn song matches this bar, Windows falls back to yt-dlp for the
 * exact YouTube videoId on the thumbnail.
 */
export function isExactSaavnMatch(seed: MediaTrack, cand: MediaTrack): boolean {
  if (!cand || !cand.id || cand.id === seed.id) return false;
  if (isUnrequestedVariation(seed, cand)) return false;
  if (!isDurationCompatible(seed.durationSeconds, cand.durationSeconds)) return false;
  if (hasUnmatchedBracketDescriptor(seed.title || '', cand.title || '')) return false;

  const seedTokens = matchTokens(cleanTitleForAlternateMatch(seed.title)).filter(w => w.length >= 1);
  const candTokens = matchTokens(cleanTitleForAlternateMatch(cand.title)).filter(w => w.length >= 1);
  if (seedTokens.length === 0 || candTokens.length === 0) return false;
  if (seedTokens.join(' ') !== candTokens.join(' ')) return false;

  const seedArtistKeys = alternateArtistKeys(seed.artist || '').filter(k => k !== 'various artists');
  if (seedArtistKeys.length > 0) {
    const candArtistKeys = alternateArtistKeys(cand.artist || '').filter(k => k !== 'various artists');
    if (candArtistKeys.length === 0) return false;
    const candArtistTokens = matchTokens(candArtistKeys.join(' '));
    const candArtistCompact = candArtistTokens.join('');
    // Primary artist and every credited artist from the thumbnail must appear
    // in the JioSaavn artist credits (order-independent, spacing-tolerant).
    if (!seedArtistKeys.every(key => artistMatchesList(key, candArtistTokens, candArtistCompact))) {
      return false;
    }
  }

  return true;
}

/** Returns a hidden fallback id only when the current matcher verified it. */
export function verifiedAudioFallbackId(track: MediaTrack | null | undefined): string | null {
  if (!track?.audioFallbackId || track.audioFallbackId === track.id) return null;
  return track.audioFallbackVerified === true ? track.audioFallbackId : null;
}

/**
 * Ranks already-validated alternate candidates: direct audio catalogues first,
 * then official audio / Topic / lyric uploads, then closest duration match.
 */
export function alternateUploadScore(seed: MediaTrack, cand: MediaTrack): number {
  if (!cand) return -Infinity;
  let score = 0;
  const id = cand.id || '';
  const provider = (cand.provider || '').toLowerCase();
  const title = cand.title || '';
  const artist = cand.artist || '';
  if (id.startsWith('saavn:') || provider === 'jiosaavn' || !!cand.mediaUri) score += 100;
  if (provider === 'youtube_music') score += 85;
  if (/\btopic\b/i.test(artist)) score += 30;
  if (/\bofficial\s+audio\b/i.test(title)) score += 45;
  else if (/\baudio\b/i.test(title)) score += 25;
  if (/\b(?:lyric|lyrical|lyrics)\b/i.test(title)) score += 15;
  if (/\bvisuali[sz]er\b/i.test(title)) score += 15;
  if (/\bofficial\b/i.test(title)) score += 5;
  const a = Number(seed.durationSeconds) || 0;
  const b = Number(cand.durationSeconds) || 0;
  if (a > 0 && b > 0) score += Math.max(0, 20 - Math.abs(a - b) * 0.5);
  return score;
}

// Common filler/title words that must never count as vibe similarity
// (otherwise "(From ...)" or "love" promotes unrelated library songs to Tier 0).
const TITLE_STOP_WORDS = new Set([
  'from', 'feat', 'with', 'song', 'songs', 'music', 'official', 'audio', 'video',
  'lyric', 'lyrics', 'lyrical', 'full', 'version', 'edit', 'remix', 'mix', 'movie',
  'film', 'part', 'original', 'soundtrack', 'theme', 'title', 'track', 'single',
  'album', 'edition', 'bonus', 'explicit', 'clean', 'radio', 'live', 'hindi',
  'english', 'punjabi', 'tamil', 'telugu', 'bengali', 'love', 'time', 'life',
  'night', 'heart', 'baby', 'girl', 'mera', 'meri', 'mere', 'tera', 'teri', 'tere',
  'main', 'mein', 'tumhe', 'tujhe', 'mujhe', 'kaise', 'kuch', 'yaar', 'pyaar',
  'pyar', 'ishq', 'zindagi', 'duniya', 'nahi', 'nahin', 'hota', 'hote', 'wala',
  'wali', 'wale', 'that', 'this', 'your', 'just', 'like', 'know', 'what', 'when',
  'back', 'down', 'into', 'over', 'away', 'more', 'good', 'best', 'only',
]);

function titleTokens(title: string): Set<string> {
  const cleaned = (title || '')
    .toLowerCase()
    .replace(/[([][^()\][\]]*[)\]]/g, ' ');
  return new Set(
    cleaned
      .split(/[^\p{L}\p{N}]+/u)
      .filter(w => w.length >= 4 && !TITLE_STOP_WORDS.has(w)),
  );
}

/** True when two tracks share the exact same cleaned core title (prevents remix/cover echoes). */
export function isSameCoreTitle(a: MediaTrack, b: MediaTrack): boolean {
  const ta = normTitle(a?.title || '');
  const tb = normTitle(b?.title || '');
  return ta.length >= 4 && ta === tb;
}

export function sharedTitleTokens(a: MediaTrack, b: MediaTrack): number {
  const ta = titleTokens(a.title || '');
  if (ta.size === 0) return 0;
  const tb = titleTokens(b.title || '');
  if (tb.size === 0) return 0;
  let n = 0;
  ta.forEach(w => { if (tb.has(w)) n++; });
  return n;
}

export function scriptScore(seed: MediaTrack, candidate: MediaTrack, libraryTracks: MediaTrack[] = []): number {
  const resolved = resolveSeedScript(seed, libraryTracks);
  if (resolved === 'NONE') return 0;
  return trackScriptOf(candidate) === resolved ? SAME_SCRIPT_BONUS : 0;
}

export function vibeScore(seed: MediaTrack, candidate: MediaTrack, libraryTracks: MediaTrack[] = []): number {
  let score = 0;
  if (isSameArtist(seed, candidate)) score += SAME_ARTIST_BONUS;
  if (isSameAlbum(seed, candidate)) score += SAME_ALBUM_BONUS;
  score += scriptScore(seed, candidate, libraryTracks);
  score += Math.min(sharedTitleTokens(seed, candidate), MAX_TOKEN_HITS) * TOKEN_BONUS;
  return score;
}

export function isVibeMatch(seed: MediaTrack, candidate: MediaTrack, libraryTracks: MediaTrack[] = []): boolean {
  return isSameArtist(seed, candidate) || isSameAlbum(seed, candidate) || scriptScore(seed, candidate, libraryTracks) > 0;
}

export function countVibeMatches(seed: MediaTrack, tracks: MediaTrack[], libraryTracks: MediaTrack[] = []): number {
  return tracks.filter(t => isVibeMatch(seed, t, libraryTracks)).length;
}

export function shouldUseContinuation(seed: MediaTrack, watchTracks: MediaTrack[], libraryTracks: MediaTrack[] = []): boolean {
  if (watchTracks.length === 0) return false;
  if (countVibeMatches(seed, watchTracks, libraryTracks) > 0) return true;
  const resolved = resolveSeedScript(seed, libraryTracks);
  return resolved === 'LATIN' || resolved === 'NONE';
}

// Genre / scene / language tags inferred from track metadata (title, album,
// artist). Used to keep autoplay true to the seed's style, especially when the
// YouTube watch queue is unavailable and on-device fallbacks have to fill in.
const STYLE_TAG_PATTERNS: Array<[string, RegExp]> = [
  ['phonk', /\bphonk\b/i],
  ['rock', /\brock\b/i],
  ['metal', /\bmetal(?:core)?\b/i],
  ['punk', /\bpunk\b/i],
  ['indie', /\bindie\b/i],
  ['pop', /\bpop\b/i],
  ['hip hop', /\bhip[-\s]?hop\b/i],
  ['rap', /\brap\b/i],
  ['trap', /\btrap\b/i],
  ['drill', /\bdrill\b/i],
  ['r&b', /\br\s*&\s*b\b|\brnb\b/i],
  ['soul', /\bsoul\b/i],
  ['funk', /\bfunk\b/i],
  ['disco', /\bdisco\b/i],
  ['house', /\bhouse\b/i],
  ['techno', /\btechno\b/i],
  ['trance', /\btrance\b/i],
  ['dubstep', /\bdubstep\b/i],
  ['edm', /\bedm\b/i],
  ['electronic', /\belectronic\b/i],
  ['dance', /\bdance\b/i],
  ['reggae', /\breggae\b/i],
  ['latin', /\blatin(?:o)?\b/i],
  ['afrobeats', /\bafrobeats?\b/i],
  ['country', /\bcountry\b/i],
  ['folk', /\bfolk\b/i],
  ['blues', /\bblues\b/i],
  ['jazz', /\bjazz\b/i],
  ['classical', /\bclassical\b/i],
  ['ambient', /\bambient\b/i],
  ['lofi', /\blo-?fi\b/i],
  ['synthwave', /\bsynthwave\b/i],
  ['hardstyle', /\bhardstyle\b/i],
  ['gabber', /\bgabber\b/i],
  ['bollywood', /\bbollywood\b/i],
  ['hindi', /\bhindi\b/i],
  ['punjabi', /\bpunjabi\b/i],
  ['bhangra', /\bbhangra\b/i],
  ['tamil', /\btamil\b/i],
  ['telugu', /\btelugu\b/i],
  ['bengali', /\bbengali\b/i],
  ['k-pop', /\bk[-\s]?pop\b/i],
  ['j-pop', /\bj[-\s]?pop\b/i],
  ['anime', /\banime\b/i],
  ['soundtrack', /\bost\b|\bsoundtrack\b/i],
  ['party', /\bparty\b/i],
  ['romantic', /\bromantic\b/i],
];

export function styleTagsOf(track: MediaTrack): string[] {
  const text = [track?.title, track?.album, track?.artist].filter(Boolean).join(' ');
  if (!text) return [];
  const tags: string[] = [];
  for (const [tag, re] of STYLE_TAG_PATTERNS) {
    if (re.test(text)) tags.push(tag);
  }
  return tags;
}

// Tags that make sense as a standalone discovery search when the seed does
// not carry a clean watch radio. Order is deterministic (vocabulary order).
const STYLE_QUERY_TAGS = new Set([
  'phonk', 'rock', 'metal', 'punk', 'indie', 'pop', 'hip hop', 'rap', 'trap',
  'drill', 'r&b', 'house', 'techno', 'dubstep', 'edm', 'electronic', 'dance',
  'reggae', 'latin', 'afrobeats', 'country', 'folk', 'blues', 'jazz',
  'classical', 'ambient', 'lofi', 'synthwave', 'hardstyle', 'bollywood',
  'hindi', 'punjabi', 'bhangra', 'tamil', 'telugu', 'bengali', 'k-pop',
  'j-pop', 'anime',
]);

export function styleSearchQueriesFor(track: MediaTrack, max = 2): string[] {
  const queries: string[] = [];
  for (const tag of styleTagsOf(track)) {
    if (!STYLE_QUERY_TAGS.has(tag)) continue;
    queries.push(tag === 'hip hop' ? 'hip hop songs' : `${tag} songs`);
    if (queries.length >= Math.max(0, max)) break;
  }
  return queries;
}

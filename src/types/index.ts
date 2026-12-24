export interface MediaTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  artworkUrl: string | null;
  mediaUri?: string | null;
  provider?: string;
  unavailable?: boolean;
  unavailableReason?: string;
  /** Hidden audio fallback: an alternate upload that actually plays when the
   *  primary upload is dead. Display identity never changes; only stream
   *  resolution uses this id. Persisted with saved playlists. */
  audioFallbackId?: string | null;
  /** True only when the fallback was picked by the audio-only matcher. Older
   *  saves lack this flag and are re-resolved instead of trusted blindly. */
  audioFallbackVerified?: boolean;
}

export type AudioMode = 'NORMAL' | 'SNR' | 'NIGHTCORE';

export type RepeatMode = 'OFF' | 'ALL' | 'ONE';

export interface SyncedLyricWord {
  text: string;
  startMs: number;
  endMs: number;
  backing?: boolean;
  emphasis?: boolean;
}

export interface SyncedLyricLine {
  timeMs: number;
  endMs?: number;
  text: string;
  words?: SyncedLyricWord[];
  sub?: string;
  explicitBreak?: boolean;
}

export interface TrackLyrics {
  lines: string[];
  synced: SyncedLyricLine[];
  wordSynced?: boolean;
  source?: string;
  instrumental?: boolean;
  matchedDuration?: number;
}

export type LyricsStyleId =
  | 'glow'
  | 'ship'
  | 'fisheye'
  | 'codestyle'
  | 'constellation'
  | 'branches'
  | 'bubbles'
  | 'scroll';

export interface LyricsOverlayPayload {
  track: MediaTrack | null;
  lyrics: TrackLyrics | null;
  position: number;
  sentAt: number;
  isPlaying: boolean;
  style: LyricsStyleId;
  offsetMs: number;
  clickThrough: boolean;
  accent: string;
  accentRgb: string;
}

export interface UserPlaylist {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  tracks: MediaTrack[];
  artworkUrl?: string | null;
  /** User-uploaded cover (compressed data URL). Takes priority over artworkUrl. */
  coverUrl?: string | null;
}

export interface SmartMix {
  id: string;
  title: string;
  description: string;
  tracks: MediaTrack[];
}

/** Local taste signal for recommendation ranking (decayed at read time). */
export interface TrackFeedbackEntry {
  track: MediaTrack;
  /** Signed interest: completions and likes add, skips subtract. */
  score: number;
  completions: number;
  skips: number;
  lastAt: number;
}

export interface DuplicateGroup {
  key: string;
  title: string;
  artist: string;
  copies: number;
}

export interface CatalogItem {
  type: 'song' | 'album' | 'playlist' | 'artist';
  id: string;
  title: string;
  artist?: string;
  artistId?: string | null;
  album?: string | null;
  year?: string | null;
  durationMs?: number;
  durationSeconds?: number;
  artworkUrl: string | null;
}

export interface CatalogSection {
  title: string;
  items: CatalogItem[];
}

export interface ArtistDetails {
  id: string;
  name: string;
  description?: string | null;
  artworkUrl?: string | null;
  topSongs: MediaTrack[];
  albums: CatalogItem[];
}

export interface AlbumDetails {
  id: string;
  title: string;
  artist: string;
  artistId?: string | null;
  year?: string | null;
  artworkUrl: string | null;
  tracks: MediaTrack[];
}


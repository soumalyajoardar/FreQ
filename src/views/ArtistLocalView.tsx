import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Disc,
  Globe2,
  Heart,
  Music,
  Pause,
  Play,
  Shuffle,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { ArtistSummary } from '../services/artists';
import { MediaTrack } from '../types';
import { playbackManager } from '../services/playbackManager';
import { formatTime } from '../components/PlayerBar';
import { SquareArt } from '../components/SquareArt';

interface ArtistLocalViewProps {
  artist: ArtistSummary | null;
  onBack: () => void;
  onPlayTrack: (track: MediaTrack, queue?: MediaTrack[]) => void;
  onShufflePlay: (tracks: MediaTrack[]) => void;
  onToggleLike: (track: MediaTrack) => void;
  isLiked: (trackId: string) => boolean;
  onTrackContextMenu?: (e: React.MouseEvent, track: MediaTrack) => void;
  currentTrackId?: string | null;
  isPlaying?: boolean;
  onPlayPause?: () => void;
  isFollowing?: boolean;
  onToggleFollow?: (artist: { id: string; name: string; artworkUrl?: string | null }) => void;
  onExploreOnline?: (artistName: string) => void;
}

const ArtistLocalViewComponent: React.FC<ArtistLocalViewProps> = ({
  artist,
  onBack,
  onPlayTrack,
  onShufflePlay,
  onToggleLike,
  isLiked,
  onTrackContextMenu,
  currentTrackId,
  isPlaying = false,
  onPlayPause,
  isFollowing = false,
  onToggleFollow,
  onExploreOnline,
}) => {
  const [showAll, setShowAll] = useState(false);

  const albumGroups = useMemo(() => {
    if (!artist) return [];
    const map = new Map<string, { title: string; artworkUrl: string | null; tracks: MediaTrack[] }>();
    for (const t of artist.tracks) {
      const alb = (t.album || '').trim();
      if (!alb || alb.toLowerCase() === 'single') continue;
      const key = alb.toLowerCase();
      const cur = map.get(key);
      if (cur) {
        if (!cur.tracks.some(x => x.id === t.id)) cur.tracks.push(t);
        if (!cur.artworkUrl && t.artworkUrl) cur.artworkUrl = t.artworkUrl;
      } else {
        map.set(key, { title: alb, artworkUrl: t.artworkUrl || null, tracks: [t] });
      }
    }
    return [...map.values()].filter(g => !!g.artworkUrl);
  }, [artist]);

  if (!artist) {
    return (
      <div className="fq-view" style={{ paddingTop: '60px' }}>
        <button onClick={onBack} className="fq-back">
          <ArrowLeft size={14} />
          Back
        </button>
        <div style={{ marginTop: '20px', color: 'var(--text-muted)' }}>Artist not found.</div>
      </div>
    );
  }

  const playable = artist.tracks.filter(t => !t.unavailable);
  const totalSeconds = artist.tracks.reduce((sum, t) => sum + (t.durationSeconds || 0), 0);
  const visibleTracks = showAll ? artist.tracks : artist.tracks.slice(0, 5);
  const isPlayingArtist = !!currentTrackId && artist.tracks.some(t => t.id === currentTrackId) && isPlaying;

  return (
    <div className="fq-view view-enter" style={{ display: 'flex', flexDirection: 'column', gap: '30px', paddingTop: '18px' }}>
      <button onClick={onBack} className="fq-back">
        <ArrowLeft size={14} />
        Back
      </button>

      {/* Spotify-style banner for Library Artist */}
      <header className="fq-artist-hero">
        {artist.artworkUrl && (
          <div className="fq-artist-hero-bg" style={{ backgroundImage: `url(${artist.artworkUrl})` }} aria-hidden="true" />
        )}
        <div className="fq-artist-hero-scrim" aria-hidden="true" />

        <div className="fq-artist-hero-inner">
          <div className="fq-artist-portrait">
            {artist.artworkUrl ? (
              <SquareArt
                src={artist.artworkUrl}
                alt={artist.name}
                fit="cover"
                quality="high"
                style={{ width: '100%', height: '100%', borderRadius: '50%' }}
              />
            ) : (
              <UserRound size={54} color="var(--text-muted)" />
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0, flex: 1 }}>
            <span className="fq-kicker" style={{ color: 'var(--accent-cyan)' }}>Your Library Artist</span>
            <h1 className="fq-artist-display-title">{artist.name}</h1>
            <div className="fq-detail-meta">
              {artist.trackCount} {artist.trackCount === 1 ? 'track' : 'tracks'} in your library
              {artist.playCount > 0 ? ` · ${artist.playCount} ${artist.playCount === 1 ? 'play' : 'plays'}` : ''}
              {totalSeconds > 0 ? ` · ${formatTime(totalSeconds)} total` : ''}
            </div>

            <div className="fq-artist-action-bar">
              <button
                type="button"
                className="fq-artist-play-big"
                onClick={() => {
                  if (isPlayingArtist && onPlayPause) onPlayPause();
                  else if (playable.length > 0) onPlayTrack(playable[0], playable);
                }}
                disabled={playable.length === 0}
                title={isPlayingArtist ? 'Pause' : `Play ${artist.name}`}
              >
                {isPlayingArtist ? (
                  <Pause size={21} fill="currentColor" />
                ) : (
                  <Play size={21} fill="currentColor" style={{ marginLeft: '2px' }} />
                )}
              </button>

              <button
                type="button"
                className="fq-btn"
                onClick={() => playable.length > 0 && onShufflePlay(playable)}
                disabled={playable.length === 0}
              >
                <Shuffle size={13} />
                Shuffle
              </button>

              {onToggleFollow && (
                <button
                  type="button"
                  className={`fq-artist-follow-btn${isFollowing ? ' is-following' : ''}`}
                  onClick={() =>
                    onToggleFollow({
                      id: artist.key,
                      name: artist.name,
                      artworkUrl: artist.artworkUrl,
                    })
                  }
                >
                  {isFollowing ? <Check size={14} /> : <UserPlus size={14} />}
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}

              {onExploreOnline && (
                <button
                  type="button"
                  className="fq-btn fq-btn-ghost"
                  style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.22)' }}
                  onClick={() => onExploreOnline(artist.name)}
                >
                  <Globe2 size={13} />
                  Explore full discography
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <section className="fq-section">
        <div className="fq-section-head">
          <div className="fq-section-title-wrap">
            <h2 className="fq-h2">Popular in your library</h2>
            <span className="fq-muted" style={{ fontSize: '12px' }}>Songs you have saved, played or downloaded</span>
          </div>
        </div>

        <div className="fq-table">
          <div className="fq-thead">
            <span style={{ width: '24px', textAlign: 'right' }}>#</span>
            <span style={{ flex: 1 }}>Title</span>
            <span className="fq-talbum">Album</span>
            <span style={{ width: '56px', textAlign: 'right' }}>Time</span>
            <span style={{ width: '48px', textAlign: 'right' }} />
          </div>

          {visibleTracks.map((track, idx) => {
            const isCurrent = !!currentTrackId && track.id === currentTrackId;
            return (
              <div
                key={`${track.id}-${idx}`}
                className={`fq-trow${isCurrent ? ' is-current' : ''}`}
                onContextMenu={e => onTrackContextMenu?.(e, track)}
                onMouseEnter={() => { if (!track.unavailable) playbackManager.scheduleHoverPrefetch(track); }}
                onMouseLeave={() => { if (!track.unavailable) playbackManager.cancelHoverPrefetch(track.id); }}
              >
                <span
                  className="fq-tnum"
                  style={{ width: '24px', cursor: 'pointer', color: isCurrent ? 'var(--accent-cyan)' : 'var(--text-muted)' }}
                  onClick={() => {
                    if (isCurrent && onPlayPause) onPlayPause();
                    else onPlayTrack(track, playable.length > 0 ? playable : artist.tracks);
                  }}
                >
                  <span className="fq-tnum-idx">{idx + 1}</span>
                  <span className="fq-tnum-play">
                    {isCurrent && isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                  </span>
                </span>

                <div
                  className="fq-tmain"
                  onClick={() => onPlayTrack(track, playable.length > 0 ? playable : artist.tracks)}
                  style={{ cursor: 'pointer' }}
                >
                  <SquareArt
                    src={track.artworkUrl}
                    videoId={track.id}
                    alt={track.title}
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '8px',
                      objectFit: 'cover',
                      flexShrink: 0,
                      opacity: track.unavailable ? 0.55 : 1,
                    }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <span className="fq-ttitle">{track.title}</span>
                    <span className="fq-tsub">{track.album}</span>
                  </div>
                </div>

                <span className="fq-talbum" title={track.album}>{track.album}</span>
                <span className="fq-tdur">{track.durationSeconds > 0 ? formatTime(track.durationSeconds) : '--:--'}</span>

                <div className="fq-tact" style={{ width: '48px', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => onToggleLike(track)}
                    title={isLiked(track.id) ? 'Unlike' : 'Like'}
                    className="fq-icon-btn"
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '8px',
                      color: isLiked(track.id) ? 'var(--accent-cyan)' : 'var(--text-muted)',
                    }}
                  >
                    <Heart size={14} fill={isLiked(track.id) ? 'currentColor' : 'transparent'} />
                  </button>
                </div>
              </div>
            );
          })}

          {artist.tracks.length > 5 && (
            <button
              type="button"
              className="fq-artist-see-more"
              onClick={() => setShowAll(v => !v)}
            >
              {showAll ? 'Show less' : `See more (${artist.tracks.length - 5} more)`}
            </button>
          )}

          {artist.tracks.length === 0 && (
            <div
              className="fq-panel"
              style={{ padding: '48px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}
            >
              <Music size={24} color="var(--text-muted)" />
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>No tracks here</div>
            </div>
          )}
        </div>
      </section>

      {albumGroups.length > 0 && (
        <section className="fq-section">
          <div className="fq-section-head">
            <div className="fq-section-title-wrap">
              <h2 className="fq-h2">Releases in your library</h2>
            </div>
          </div>

          <div className="fq-rail">
            {albumGroups.map(alb => (
              <div
                key={alb.title}
                className="fq-card"
                onClick={() => alb.tracks[0] && onPlayTrack(alb.tracks[0], alb.tracks)}
              >
                <div className="fq-card-media">
                  {alb.artworkUrl ? (
                    <SquareArt src={alb.artworkUrl} alt={alb.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center' }}>
                      <Disc size={40} color="var(--text-muted)" />
                    </div>
                  )}
                  <span className="fq-card-play">
                    <Play size={15} fill="currentColor" style={{ marginLeft: '2px' }} />
                  </span>
                </div>
                <div className="fq-card-title">{alb.title}</div>
                <div className="fq-card-meta">
                  {alb.tracks.length} {alb.tracks.length === 1 ? 'track' : 'tracks'}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export const ArtistLocalView = React.memo(ArtistLocalViewComponent);

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Disc,
  Heart,
  Pause,
  Play,
  Shuffle,
  UserPlus,
} from 'lucide-react';
import { ArtistDetails, MediaTrack } from '../types';
import { ytMusicService } from '../services/ytmusic';
import { playbackManager } from '../services/playbackManager';
import { formatTime } from '../components/PlayerBar';
import { SquareArt } from '../components/SquareArt';
import { creditIncludesArtist, getGlobalArtist, mergeArtistTracks } from '../services/artists';

interface ArtistDetailViewProps {
  artistId: string;
  onBack: () => void;
  onPlayTrack: (track: MediaTrack, playlist: MediaTrack[]) => void;
  onShufflePlay?: (tracks: MediaTrack[]) => void;
  onOpenAlbum: (albumId: string) => void;
  onTrackContextMenu?: (e: React.MouseEvent, track: MediaTrack) => void;
  currentTrackId?: string | null;
  isPlaying?: boolean;
  onPlayPause?: () => void;
  onToggleLike?: (track: MediaTrack) => void;
  isLiked?: (trackId: string) => boolean;
  isFollowing?: boolean;
  onToggleFollow?: (artist: {
    id: string;
    name: string;
    artworkUrl?: string | null;
    verified?: boolean;
    handle?: string | null;
  }) => void;
}

interface DiscographyEntry {
  id: string;
  title: string;
  year: string | null;
  artworkUrl: string | null;
  kind: 'album' | 'single';
  isCatalogAlbum: boolean;
  tracks: MediaTrack[];
}

const artistCache = new Map<string, ArtistDetails>();

export const ArtistDetailView: React.FC<ArtistDetailViewProps> = ({
  artistId,
  onBack,
  onPlayTrack,
  onShufflePlay,
  onOpenAlbum,
  onTrackContextMenu,
  currentTrackId,
  isPlaying = false,
  onPlayPause,
  onToggleLike,
  isLiked,
  isFollowing = false,
  onToggleFollow,
}) => {
  const initial = artistCache.get(artistId) || null;
  const [artist, setArtist] = useState<ArtistDetails | null>(initial);
  const [isLoading, setIsLoading] = useState(!initial);
  const [showAllSongs, setShowAllSongs] = useState(false);
  const [discogTab, setDiscogTab] = useState<'all' | 'album' | 'single'>('all');
  const [expandBio, setExpandBio] = useState(false);

  useEffect(() => {
    setShowAllSongs(false);
    setDiscogTab('all');
    setExpandBio(false);
  }, [artistId]);

  useEffect(() => {
    let alive = true;
    const hit = artistCache.get(artistId);
    if (hit) {
      setArtist(hit);
      setIsLoading(false);
      return () => {
        alive = false;
      };
    }

    setIsLoading(true);
    let catalogTracks: MediaTrack[] | null = null;
    const loadCatalog = async (name: string) => {
      if (catalogTracks === null) {
        catalogTracks = await ytMusicService.searchCatalog(name).catch(() => []);
      }
      return catalogTracks;
    };

    const load = async () => {
      const directoryArtist = getGlobalArtist(artistId);
      const profile = await ytMusicService.getArtist(artistId).catch(() => null);

      let next: ArtistDetails | null = profile;
      if (next && directoryArtist) {
        next = {
          ...next,
          name: directoryArtist.name || next.name,
          artworkUrl: directoryArtist.artworkUrl || next.artworkUrl,
          description: next.description || directoryArtist.description,
        };
      }

      if (!next && directoryArtist) {
        const catalog = await loadCatalog(directoryArtist.name);
        next = {
          id: artistId,
          name: directoryArtist.name,
          description: directoryArtist.description,
          artworkUrl: directoryArtist.artworkUrl,
          topSongs: catalog.filter(track => creditIncludesArtist(track.artist, directoryArtist.name)),
          albums: [],
        };
      }

      if (!alive) return;
      if (!next) {
        setArtist(null);
        setIsLoading(false);
        return;
      }

      artistCache.set(artistId, next);
      setArtist(next);
      setIsLoading(false);

      const displayName = directoryArtist?.name || next.name;
      if (next.topSongs.length < 20) {
        const catalog = await loadCatalog(displayName);
        const merged = mergeArtistTracks(next.topSongs, catalog, displayName);
        if (alive && merged.length > 0) {
          const enriched: ArtistDetails = { ...next, topSongs: merged };
          artistCache.set(artistId, enriched);
          setArtist(enriched);
        }
      }
    };

    void load();
    return () => {
      alive = false;
    };
  }, [artistId]);

  const directoryArtist = getGlobalArtist(artistId);
  const songs = artist?.topSongs || [];
  const bio = (artist?.description || '').replace(/\s*From Wikipedia[\s\S]*$/i, '').trim();

  const discography = useMemo<DiscographyEntry[]>(() => {
    if (!artist) return [];
    const seenTitles = new Set<string>();
    const out: DiscographyEntry[] = [];

    for (const alb of artist.albums || []) {
      const key = (alb.title || '').trim().toLowerCase();
      if (!key || seenTitles.has(key)) continue;
      seenTitles.add(key);
      out.push({
        id: alb.id,
        title: alb.title,
        year: alb.year || null,
        artworkUrl: alb.artworkUrl || null,
        kind: 'album',
        isCatalogAlbum: true,
        tracks: [],
      });
    }

    // Group track-level albums/singles cleanly so even channels without /api/artists albums get a full discography.
    const grouped = new Map<string, { title: string; artworkUrl: string | null; tracks: MediaTrack[] }>();
    for (const track of songs) {
      const albTitle = (track.album || '').trim();
      if (!albTitle || albTitle.toLowerCase() === 'single') continue;
      const key = albTitle.toLowerCase();
      if (seenTitles.has(key)) continue;
      const existing = grouped.get(key);
      if (existing) {
        if (!existing.tracks.some(t => t.id === track.id)) existing.tracks.push(track);
        if (!existing.artworkUrl && track.artworkUrl) existing.artworkUrl = track.artworkUrl;
      } else {
        grouped.set(key, {
          title: albTitle,
          artworkUrl: track.artworkUrl || null,
          tracks: [track],
        });
      }
    }

    for (const [key, group] of grouped) {
      if (!group.artworkUrl) continue;
      seenTitles.add(key);
      out.push({
        id: `local-rel:${key}`,
        title: group.title,
        year: group.tracks.length >= 3 ? `${group.tracks.length} tracks` : 'Single',
        artworkUrl: group.artworkUrl,
        kind: group.tracks.length >= 3 ? 'album' : 'single',
        isCatalogAlbum: false,
        tracks: group.tracks,
      });
    }

    return out.slice(0, 18);
  }, [artist, songs]);

  const filteredDiscog = useMemo(
    () => (discogTab === 'all' ? discography : discography.filter(d => d.kind === discogTab)),
    [discography, discogTab],
  );

  const visibleSongs = showAllSongs ? songs : songs.slice(0, 5);
  const isPlayingArtist = !!currentTrackId && songs.some(s => s.id === currentTrackId) && isPlaying;
  const heroArt = artist?.artworkUrl || songs.find(s => s.artworkUrl)?.artworkUrl || null;

  if (isLoading) {
    return (
      <div className="fq-view" style={{ paddingTop: '18px' }}>
        <button onClick={onBack} className="fq-back">
          <ArrowLeft size={14} />
          Back
        </button>
        <div style={{ paddingTop: '80px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
          Loading artist…
        </div>
      </div>
    );
  }

  if (!artist) {
    return (
      <div className="fq-view" style={{ paddingTop: '18px' }}>
        <button onClick={onBack} className="fq-back">
          <ArrowLeft size={14} />
          Back
        </button>
        <div style={{ marginTop: '20px', color: 'var(--text-muted)' }}>Artist not found.</div>
      </div>
    );
  }

  return (
    <div className="fq-view view-enter" style={{ display: 'flex', flexDirection: 'column', gap: '32px', paddingTop: '18px' }}>
      <button onClick={onBack} className="fq-back">
        <ArrowLeft size={14} />
        Back
      </button>

      {/* Spotify-style full-width Artist Banner */}
      <header className="fq-artist-hero">
        {heroArt && (
          <div className="fq-artist-hero-bg" style={{ backgroundImage: `url(${heroArt})` }} aria-hidden="true" />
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
              <Disc size={56} color="var(--text-muted)" />
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0, flex: 1 }}>
            {directoryArtist?.verified ? (
              <span className="fq-artist-verified-badge">
                <BadgeCheck size={16} />
                Verified Artist
              </span>
            ) : (
              <span className="fq-kicker" style={{ color: 'var(--accent-cyan)' }}>Artist</span>
            )}

            <h1 className="fq-artist-display-title">{artist.name}</h1>

            <div className="fq-detail-meta" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {directoryArtist?.handle && <span>{directoryArtist.handle}</span>}
              {directoryArtist?.handle && <span>·</span>}
              <span>{songs.length} {songs.length === 1 ? 'popular song' : 'popular songs'}</span>
              {discography.length > 0 && (
                <>
                  <span>·</span>
                  <span>{discography.length} {discography.length === 1 ? 'release' : 'releases'}</span>
                </>
              )}
            </div>

            <div className="fq-artist-action-bar">
              <button
                type="button"
                className="fq-artist-play-big"
                onClick={() => {
                  if (isPlayingArtist && onPlayPause) onPlayPause();
                  else if (songs.length > 0) onPlayTrack(songs[0], songs);
                }}
                disabled={songs.length === 0}
                title={isPlayingArtist ? 'Pause' : `Play ${artist.name}`}
              >
                {isPlayingArtist ? (
                  <Pause size={21} fill="currentColor" />
                ) : (
                  <Play size={21} fill="currentColor" style={{ marginLeft: '2px' }} />
                )}
              </button>

              {onShufflePlay && (
                <button
                  type="button"
                  className="fq-btn"
                  onClick={() => songs.length > 0 && onShufflePlay(songs)}
                  disabled={songs.length === 0}
                >
                  <Shuffle size={14} />
                  Shuffle
                </button>
              )}

              {onToggleFollow && (
                <button
                  type="button"
                  className={`fq-artist-follow-btn${isFollowing ? ' is-following' : ''}`}
                  onClick={() =>
                    onToggleFollow({
                      id: artist.id,
                      name: artist.name,
                      artworkUrl: artist.artworkUrl,
                      verified: directoryArtist?.verified,
                      handle: directoryArtist?.handle,
                    })
                  }
                >
                  {isFollowing ? <Check size={14} /> : <UserPlus size={14} />}
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Popular Top 5 + See More */}
      <section className="fq-section">
        <div className="fq-section-head">
          <div className="fq-section-title-wrap">
            <h2 className="fq-h2">Popular</h2>
            <span className="fq-muted" style={{ fontSize: '12px' }}>
              {songs.length > 0 ? `Top tracks from ${artist.name}` : 'No songs available right now'}
            </span>
          </div>
        </div>

        <div className="fq-table">
          <div className="fq-thead">
            <span style={{ width: '24px', textAlign: 'right' }}>#</span>
            <span style={{ flex: 1 }}>Title</span>
            <span className="fq-talbum">Album</span>
            <span style={{ width: '56px', textAlign: 'right' }}>Time</span>
            {onToggleLike && <span style={{ width: '40px', textAlign: 'right' }} />}
          </div>

          {visibleSongs.map((track, idx) => {
            const isCurrent = !!currentTrackId && track.id === currentTrackId;
            const liked = isLiked ? isLiked(track.id) : false;
            return (
              <div
                key={`${track.id}-${idx}`}
                className={`fq-trow${isCurrent ? ' is-current' : ''}`}
                onContextMenu={e => onTrackContextMenu?.(e, track)}
                onMouseEnter={() => {
                  if (!track.unavailable) playbackManager.scheduleHoverPrefetch(track);
                }}
                onMouseLeave={() => {
                  if (!track.unavailable) playbackManager.cancelHoverPrefetch(track.id);
                }}
              >
                <span
                  className="fq-tnum"
                  style={{ width: '24px', cursor: 'pointer', color: isCurrent ? 'var(--accent-cyan)' : 'var(--text-muted)' }}
                  onClick={() => {
                    if (isCurrent && onPlayPause) onPlayPause();
                    else onPlayTrack(track, songs);
                  }}
                >
                  <span className="fq-tnum-idx">{idx + 1}</span>
                  <span className="fq-tnum-play">
                    {isCurrent && isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                  </span>
                </span>

                <div
                  className="fq-tmain"
                  onClick={() => onPlayTrack(track, songs)}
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
                    <span className="fq-tsub">{track.artist}</span>
                  </div>
                </div>

                <span className="fq-talbum" title={track.album}>{track.album}</span>
                <span className="fq-tdur">
                  {track.durationSeconds > 0 ? formatTime(track.durationSeconds) : '--:--'}
                </span>

                {onToggleLike && (
                  <div className="fq-tact" style={{ width: '40px', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => onToggleLike(track)}
                      title={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                      className="fq-icon-btn"
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        color: liked ? 'var(--accent-cyan)' : 'var(--text-muted)',
                      }}
                    >
                      <Heart size={14} fill={liked ? 'currentColor' : 'transparent'} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {songs.length > 5 && (
            <button
              type="button"
              className="fq-artist-see-more"
              onClick={() => setShowAllSongs(v => !v)}
            >
              {showAllSongs ? 'Show less' : `See more (${songs.length - 5} more)`}
            </button>
          )}

          {songs.length === 0 && (
            <div
              className="fq-panel"
              style={{ padding: '48px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}
            >
              <Disc size={24} color="var(--text-muted)" />
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>No songs yet</div>
            </div>
          )}
        </div>
      </section>

      {/* Discography */}
      {discography.length > 0 && (
        <section className="fq-section">
          <div className="fq-section-head">
            <div className="fq-section-title-wrap">
              <h2 className="fq-h2">Discography</h2>
              <span className="fq-muted" style={{ fontSize: '12px' }}>Albums, singles &amp; releases</span>
            </div>

            <div className="fq-discog-tabs" role="tablist" aria-label="Discography filter">
              {([
                { id: 'all', label: 'Popular releases' },
                { id: 'album', label: 'Albums' },
                { id: 'single', label: 'Singles & EPs' },
              ] as const).map(tab => {
                const count = tab.id === 'all' ? discography.length : discography.filter(d => d.kind === tab.id).length;
                if (tab.id !== 'all' && count === 0) return null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={discogTab === tab.id}
                    className={`fq-discog-pill${discogTab === tab.id ? ' is-active' : ''}`}
                    onClick={() => setDiscogTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="fq-rail">
            {filteredDiscog.map(alb => (
              <div
                key={alb.id}
                className="fq-card"
                onClick={() => {
                  if (alb.isCatalogAlbum) onOpenAlbum(alb.id);
                  else if (alb.tracks.length > 0) onPlayTrack(alb.tracks[0], alb.tracks);
                }}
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
                  {alb.year || (alb.kind === 'single' ? 'Single' : 'Album')}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Spotify-style About card */}
      {(bio || artist.artworkUrl) && (
        <section className="fq-section">
          <div className="fq-section-head">
            <h2 className="fq-h2">About</h2>
          </div>

          <div className="fq-artist-about">
            <div className="fq-artist-about-thumb">
              {artist.artworkUrl ? (
                <SquareArt src={artist.artworkUrl} alt={artist.name} style={{ width: '100%', height: '100%', borderRadius: '50%' }} />
              ) : (
                <div className="fq-artist-fallback"><Disc size={36} color="var(--text-muted)" /></div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-strong)' }}>{artist.name}</span>
                {directoryArtist?.verified && (
                  <span className="fq-verified-pill">
                    <BadgeCheck size={12} /> Verified Artist
                  </span>
                )}
              </div>
              <p
                className="fq-artist-bio"
                style={{
                  WebkitLineClamp: expandBio ? 'unset' : 3,
                  display: expandBio ? 'block' : '-webkit-box',
                  maxWidth: '720px',
                }}
              >
                {bio || `${songs.length} tracks and ${discography.length} releases available in FreQ.`}
              </p>
              {bio.length > 160 && (
                <button
                  type="button"
                  className="fq-artist-see-more"
                  style={{ marginTop: 0, paddingLeft: 0 }}
                  onClick={() => setExpandBio(v => !v)}
                >
                  {expandBio ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

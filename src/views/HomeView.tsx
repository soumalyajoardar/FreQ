import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Disc3,
  Shuffle,
  Sun,
  Coffee,
  Sunrise,
  Music,
  Headphones,
  Zap,
  Sunset,
  Sparkles,
  Moon,
  Star,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { CatalogSection, MediaTrack } from '../types';
import { ytMusicService } from '../services/ytmusic';
import { playbackManager } from '../services/playbackManager';
import { regionDef } from '../services/regions';
import { SafeArtwork } from '../components/SafeArtwork';
import { SquareArt } from '../components/SquareArt';
import { shuffle } from '../utils/shuffle';
import { useLowPowerMode } from '../services/powerMode';
import { useDominantColor } from '../services/dominantColor';

type Daypart = 'morning' | 'afternoon' | 'evening' | 'night';

function loadAtmosphericBackground(part: Daypart): Promise<string> {
  switch (part) {
    case 'morning':
      return import('../assets/backgrounds/app_background_morning.webp').then(m => m.default);
    case 'afternoon':
      return import('../assets/backgrounds/app_background_afternoon.webp').then(m => m.default);
    case 'evening':
      return import('../assets/backgrounds/app_background_evening.webp').then(m => m.default);
    default:
      return import('../assets/backgrounds/app_background_night.webp').then(m => m.default);
  }
}

interface HomeViewProps {
  onPlayTrack: (track: MediaTrack, playlist?: MediaTrack[]) => void;
  onOpenAlbum: (albumId: string) => void;
  onOpenArtist: (artistId: string) => void;
  onOpenArtistByName?: (artistName: string) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onToggleLike: (track: MediaTrack) => void;
  isLiked: (trackId: string) => boolean;
  recentlyPlayed: MediaTrack[];
  onSearchSubmit: (query: string) => void;
  currentTrackId?: string | null;
  isPlaying?: boolean;
  onOpenPlayer?: () => void;
  onTrackContextMenu?: (e: React.MouseEvent, track: MediaTrack) => void;
  region?: string;
}

interface MoodLine {
  text: string;
  Icon: LucideIcon;
  query: string;
}

const MOOD_ICONS: Record<'morning' | 'afternoon' | 'evening' | 'night', LucideIcon[]> = {
  morning: [Sun, Coffee, Sunrise, Music],
  afternoon: [Headphones, Coffee, Zap, Sun],
  evening: [Sunset, Sun, Sparkles, Music],
  night: [Moon, Headphones, Star, Moon],
};

const DAYPART_LABEL: Record<string, string> = {
  morning: 'Morning edition',
  afternoon: 'Afternoon edition',
  evening: 'Evening edition',
  night: 'Late night edition',
};

function daypart(): keyof typeof MOOD_ICONS {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 22) return 'evening';
  return 'night';
}

const CARD_ART_STYLE: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' };
const PLAY_ICON_STYLE: React.CSSProperties = { marginLeft: '2px' };
const EQ_WRAP_STYLE: React.CSSProperties = { display: 'flex', alignItems: 'flex-end', gap: '2px', height: '14px' };
const EQ_BAR_STYLES: React.CSSProperties[] = [0, 1, 2].map(i => ({
  width: '2.5px',
  height: '100%',
  borderRadius: '2px',
  background: 'currentColor',
  transformOrigin: 'bottom',
  animation: `freqEq 0.9s ease-in-out ${i * 0.15}s infinite`,
}));

const TrackCard: React.FC<{
  track: MediaTrack;
  isCurrent: boolean;
  isPlaying: boolean;
  openPlayerOnCurrent?: boolean;
  onPlayTrack: (track: MediaTrack, playlist?: MediaTrack[]) => void;
  onOpenPlayer?: () => void;
  onOpenArtistByName?: (artistName: string) => void;
  onTrackContextMenu?: (e: React.MouseEvent, track: MediaTrack) => void;
}> = React.memo(({ track, isCurrent, isPlaying, openPlayerOnCurrent, onPlayTrack, onOpenPlayer, onOpenArtistByName, onTrackContextMenu }) => (
  <div
    className={`fq-card${isCurrent ? ' is-current' : ''}`}
    onClick={() => {
      if (openPlayerOnCurrent && isCurrent) onOpenPlayer?.();
      else onPlayTrack(track);
    }}
    onContextMenu={onTrackContextMenu ? e => onTrackContextMenu(e, track) : undefined}
    onMouseEnter={() => playbackManager.scheduleHoverPrefetch(track)}
    onMouseLeave={() => playbackManager.cancelHoverPrefetch(track.id)}
    role="button"
    tabIndex={0}
  >
    <div className="fq-card-media">
      <SquareArt
        src={track.artworkUrl}
        videoId={track.id}
        alt={track.title}
        style={CARD_ART_STYLE}
      />
      <span className="fq-card-play">
        {isCurrent && isPlaying ? (
          <span style={EQ_WRAP_STYLE}>
            {EQ_BAR_STYLES.map((barStyle, i) => (
              <span key={i} style={barStyle} />
            ))}
          </span>
        ) : (
          <Play size={15} fill="currentColor" style={PLAY_ICON_STYLE} />
        )}
      </span>
    </div>
    <div className="fq-card-title">{track.title}</div>
    <div className="fq-card-meta">
      {onOpenArtistByName && track.artist && track.artist !== 'Unknown Artist' ? (
        <span
          className="fq-artist-link"
          onClick={e => {
            e.stopPropagation();
            onOpenArtistByName(track.artist);
          }}
        >
          {track.artist}
        </span>
      ) : (
        track.artist
      )}
    </div>
  </div>
));

const SKELETON_RAILS = [0, 1];
const SKELETON_CARDS = [0, 1, 2, 3, 4, 5];

const HomeViewComponent: React.FC<HomeViewProps> = ({
  onPlayTrack,
  onOpenArtistByName,
  recentlyPlayed,
  onSearchSubmit,
  currentTrackId,
  isPlaying = false,
  onOpenPlayer,
  onTrackContextMenu,
  region = 'IN',
}) => {
  const initialCachedHome = ytMusicService.readCachedRegionalHome(region);
  const [sections, setSections] = useState<CatalogSection[]>(() => initialCachedHome?.sections || []);
  const [isLoading, setIsLoading] = useState(() => !initialCachedHome || initialCachedHome.sections.length === 0);
  const [moodIdx, setMoodIdx] = useState(() => Math.floor(Math.random() * 4));
  const [moodTracks, setMoodTracks] = useState<MediaTrack[]>(() => {
    const p = daypart();
    const lines = regionDef(region).moods[p];
    const first = lines[0]?.query;
    return first ? (ytMusicService.getCachedMoodTracks(first)?.tracks.slice(0, 20) || []) : [];
  });

  const part = daypart();
  const [heroBgUrl, setHeroBgUrl] = useState<string>('');

  useEffect(() => {
    let alive = true;
    loadAtmosphericBackground(part)
      .then(url => {
        if (alive) setHeroBgUrl(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [part]);

  useEffect(() => {
    const cached = ytMusicService.readCachedRegionalHome(region);
    if (cached && cached.sections.length > 0) {
      setSections(cached.sections);
      setIsLoading(false);
      if (!cached.stale) {
        return;
      }
    } else {
      setIsLoading(true);
    }
    let isMounted = true;
    ytMusicService.getRegionalHome(region).then(res => {
      if (isMounted) {
        if (res.sections && res.sections.length > 0) {
          setSections(res.sections);
        }
        setIsLoading(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [region]);

  const lowPower = useLowPowerMode();

  useEffect(() => {
    if (lowPower) return;
    const t = setInterval(() => setMoodIdx(Math.floor(Math.random() * 4)), 25000);
    return () => clearInterval(t);
  }, [lowPower]);

  const defLines = regionDef(region).moods[part];
  const line = defLines[moodIdx % defLines.length];
  const mood: MoodLine = {
    text: line.text,
    query: line.query,
    Icon: MOOD_ICONS[part][moodIdx % MOOD_ICONS[part].length],
  };

  // Load real thumbnails/tracks for the active mood banner so the hero art reflects
  // that specific mood (e.g. "Midday energy?"), rather than unrelated recent history.
  useEffect(() => {
    const cached = ytMusicService.getCachedMoodTracks(mood.query);
    if (cached && cached.tracks.length > 0) {
      const usable = cached.tracks.filter(t => !!t.id && !!t.artworkUrl).slice(0, 20);
      setMoodTracks(usable);
      if (!cached.stale) return;
    }
    let alive = true;
    ytMusicService
      .searchMoodTracks(mood.query)
      .then(res => {
        const usable = res.filter(t => !!t.id && !!t.artworkUrl).slice(0, 20);
        if (alive) setMoodTracks(usable);
      })
      .catch(() => {
        if (alive && !cached) setMoodTracks([]);
      });
    return () => {
      alive = false;
    };
  }, [mood.query]);

  // Pre-build memoized song lists per section so card references remain stable.
  const preparedSections = useMemo(
    () =>
      sections.map(section => {
        const songs: MediaTrack[] = section.items
          .filter(item => item.type === 'song')
          .map(item => ({
            id: item.id,
            title: item.title,
            artist: item.artist || 'Unknown Artist',
            album: item.album || 'Single',
            durationSeconds: item.durationSeconds || 194,
            artworkUrl: item.artworkUrl,
            provider: 'youtube_music',
          }));
        return { title: section.title, songs };
      }),
    [sections]
  );

  // Album groups from every rail plus your own history.
  const albumSource = useMemo<MediaTrack[]>(
    () => [...preparedSections.flatMap(s => s.songs), ...recentlyPlayed],
    [preparedSections, recentlyPlayed]
  );

  const albumGroups = useMemo(
    () =>
      Array.from(
        albumSource
          .reduce((map, t) => {
            const key = (t.album || '').trim();
            if (!key || key.toLowerCase() === 'single') return map;
            if (!map.has(key))
              map.set(key, { title: key, artist: t.artist, artworkUrl: t.artworkUrl, tracks: [t] });
            else {
              const g = map.get(key)!;
              if (!g.tracks.some(x => x.id === t.id)) g.tracks.push(t);
              if (!g.artworkUrl && t.artworkUrl) g.artworkUrl = t.artworkUrl;
            }
            return map;
          }, new Map<string, { title: string; artist: string; artworkUrl: string | null; tracks: MediaTrack[] }>())
          .values()
      )
        .filter(g => g.tracks.length >= 1 && g.artworkUrl)
        .sort((a, b) => b.tracks.length - a.tracks.length)
        .slice(0, 14),
    [albumSource]
  );

  // Collage art for the hero: active mood's own songs first, regional catalog while loading.
  const collage = useMemo(() => {
    const moodArtPool = moodTracks.length > 0 ? moodTracks : albumSource;
    return Array.from(
      new Map(
        moodArtPool
          .filter(t => !!t.artworkUrl)
          .map(t => [t.id, t.artworkUrl as string])
      ).values()
    ).slice(0, 3);
  }, [moodTracks, albumSource]);

  const heroSongs = useMemo(() => preparedSections.flatMap(s => s.songs), [preparedSections]);
  const recentSlice = useMemo(() => recentlyPlayed.slice(0, 10), [recentlyPlayed]);
  const heroColor = useDominantColor(collage[0] || null, mood.query);

  const shuffleSomething = () => {
    const pool = recentlyPlayed.length > 0 ? recentlyPlayed : heroSongs;
    if (pool.length === 0) return;
    const shuffled = shuffle(pool);
    onPlayTrack(shuffled[0], shuffled);
  };

  return (
    <div className="fq-view view-enter" style={{ display: 'flex', flexDirection: 'column', gap: '34px' }}>
      {/* Hero */}
      <section
        className="fq-hero"
        onClick={() => onSearchSubmit(mood.query)}
        aria-label={`Made for you: ${mood.text}`}
        style={{ '--hero-tint': heroColor } as React.CSSProperties}
      >
        <div
          className="fq-hero-bg"
          style={heroBgUrl ? { backgroundImage: `url(${heroBgUrl})` } : undefined}
        />
        <div className="fq-hero-scrim" />

        <div className="fq-hero-content">
          <span className="fq-kicker" style={{ color: 'rgba(var(--ink-rgb), 0.72)' }}>
            Made for you · {DAYPART_LABEL[part] || 'Today'}
          </span>

          <h1 className="fq-hero-title" key={mood.text} style={{ animation: 'freqRiseIn 0.45s ease' }}>
            {mood.text}
          </h1>

          <p className="fq-hero-sub">
            A live mix pulled from your region and tuned to right now. Press play and let FreQ
            keep it going.
          </p>

          <div className="fq-hero-actions">
            <button
              className="fq-btn fq-btn-primary"
              onClick={e => {
                e.stopPropagation();
                if (moodTracks.length > 0) {
                  onPlayTrack(moodTracks[0], moodTracks);
                } else {
                  onSearchSubmit(mood.query);
                }
              }}
            >
              <Play size={13} fill="currentColor" />
              Play this mood
            </button>
            <button
              className="fq-btn"
              onClick={e => {
                e.stopPropagation();
                shuffleSomething();
              }}
            >
              <Shuffle size={13} />
              Shuffle something
            </button>
            <span
              className="fq-chip"
              style={{
                border: '1px solid rgba(var(--ink-rgb), 0.12)',
                background: 'rgba(var(--ink-rgb), 0.05)',
                color: 'rgba(var(--ink-rgb), 0.65)',
                height: '30px',
              }}
            >
              <mood.Icon size={12} />
              {part}
            </span>
          </div>
        </div>

        {collage.length > 0 && (
          <div className="fq-hero-art" aria-hidden="true">
            {collage.map((src, i) => (
              <img key={`${src}-${i}`} src={src} alt="" loading="lazy" decoding="async" />
            ))}
          </div>
        )}
      </section>

      {/* Recently played — compact 2-row quick-resume grid */}
      {recentSlice.length > 0 && (
        <section className="fq-section">
          <div className="fq-section-head">
            <div className="fq-section-title-wrap">
              <h2 className="fq-h2">Recently played</h2>
              <span className="fq-muted" style={{ fontSize: '12px' }}>
                Pick up where you left off
              </span>
            </div>
            <span className="fq-kicker">{recentSlice.length} tracks</span>
          </div>

          <div className="fq-quick-grid">
            {recentSlice.map(track => {
              const isCurrent = !!currentTrackId && track.id === currentTrackId;
              return (
                <button
                  key={track.id}
                  type="button"
                  className={`fq-quick-tile${isCurrent ? ' is-current' : ''}`}
                  onClick={() => {
                    if (isCurrent) onOpenPlayer?.();
                    else onPlayTrack(track);
                  }}
                  onContextMenu={onTrackContextMenu ? e => onTrackContextMenu(e, track) : undefined}
                  onMouseEnter={() => playbackManager.scheduleHoverPrefetch(track)}
                  onMouseLeave={() => playbackManager.cancelHoverPrefetch(track.id)}
                >
                  <span className="fq-quick-art">
                    <SquareArt
                      src={track.artworkUrl}
                      videoId={track.id}
                      alt={track.title}
                      style={CARD_ART_STYLE}
                    />
                  </span>
                  <span className="fq-quick-text">
                    <span className="fq-quick-title">{track.title}</span>
                    <span className="fq-quick-sub">{track.artist}</span>
                  </span>
                  <span className="fq-quick-play" aria-hidden="true">
                    {isCurrent && isPlaying ? (
                      <span style={EQ_WRAP_STYLE}>
                        {EQ_BAR_STYLES.map((barStyle, i) => (
                          <span key={i} style={barStyle} />
                        ))}
                      </span>
                    ) : (
                      <Play size={13} fill="currentColor" style={PLAY_ICON_STYLE} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Popular albums */}
      {albumGroups.length > 0 && (
        <section className="fq-section">
          <div className="fq-section-head">
            <div className="fq-section-title-wrap">
              <h2 className="fq-h2">Popular albums</h2>
              <span className="fq-muted" style={{ fontSize: '12px' }}>
                Gathered from today&apos;s rails and your history
              </span>
            </div>
            <span className="fq-kicker">{albumGroups.length} albums</span>
          </div>

          <div className="fq-rail">
            {albumGroups.map(alb => (
              <div
                key={alb.title}
                className="fq-card fq-album-card"
                onClick={() => alb.tracks.length > 0 && onPlayTrack(alb.tracks[0], alb.tracks)}
                onContextMenu={e => alb.tracks[0] && onTrackContextMenu?.(e, alb.tracks[0])}
                onMouseEnter={() => alb.tracks.length > 0 && playbackManager.scheduleHoverPrefetch(alb.tracks[0])}
                onMouseLeave={() => alb.tracks.length > 0 && playbackManager.cancelHoverPrefetch(alb.tracks[0].id)}
              >
                <div className="fq-card-media">
                  <SquareArt
                    src={alb.artworkUrl}
                    alt={alb.title}
                    style={CARD_ART_STYLE}
                  />
                  <span className="fq-card-play">
                    <Play size={15} fill="currentColor" style={PLAY_ICON_STYLE} />
                  </span>
                </div>
                <div className="fq-card-title">{alb.title}</div>
                <div className="fq-card-meta">
                  {onOpenArtistByName && alb.artist && alb.artist !== 'Unknown Artist' ? (
                    <span
                      className="fq-artist-link"
                      onClick={e => {
                        e.stopPropagation();
                        onOpenArtistByName(alb.artist);
                      }}
                    >
                      {alb.artist}
                    </span>
                  ) : (
                    alb.artist
                  )} · {alb.tracks.length} {alb.tracks.length === 1 ? 'song' : 'songs'}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Catalog rails */}
      {isLoading ? (
        SKELETON_RAILS.map(rIdx => (
          <section key={`skel-${rIdx}`} className="fq-section" aria-hidden="true">
            <div className="fq-section-head">
              <div className="fq-section-title-wrap">
                <div
                  style={{
                    width: rIdx === 0 ? '180px' : '140px',
                    height: '20px',
                    borderRadius: '6px',
                    background: 'rgba(var(--ink-rgb), 0.06)',
                  }}
                />
              </div>
            </div>
            <div className="fq-rail">
              {SKELETON_CARDS.map(cIdx => (
                <div key={cIdx} className="fq-card" style={{ pointerEvents: 'none' }}>
                  <div className="fq-card-media fq-skel" />
                  <div className="fq-skel" style={{ width: '78%', height: '13px', borderRadius: '4px', marginTop: '8px' }} />
                  <div className="fq-skel" style={{ width: '52%', height: '11px', borderRadius: '4px', marginTop: '6px' }} />
                </div>
              ))}
            </div>
          </section>
        ))
      ) : (
        preparedSections.map((section, sIdx) => (
          <section key={section.title || sIdx} className="fq-section">
            <div className="fq-section-head">
              <div className="fq-section-title-wrap">
                <h2 className="fq-h2">{section.title}</h2>
              </div>
              {section.songs.length > 0 && (
                <button
                  className="fq-btn fq-btn-ghost"
                  onClick={() => {
                    const shuffled = shuffle(section.songs);
                    onPlayTrack(shuffled[0], shuffled);
                  }}
                  title={`Shuffle ${section.title}`}
                >
                  <Shuffle size={13} />
                  Shuffle
                </button>
              )}
            </div>

            <div className="fq-rail">
              {section.songs.map((trackObj, iIdx) => (
                <TrackCard
                  key={trackObj.id ? `${trackObj.id}-${iIdx}` : iIdx}
                  track={trackObj}
                  isCurrent={!!currentTrackId && trackObj.id === currentTrackId}
                  isPlaying={isPlaying}
                  onPlayTrack={onPlayTrack}
                  onOpenArtistByName={onOpenArtistByName}
                  onTrackContextMenu={onTrackContextMenu}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
};

export const HomeView = React.memo(HomeViewComponent);

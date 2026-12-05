import React, { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Play, Search, UserRound, Users, X } from 'lucide-react';
import {
  ArtistSummary,
  GlobalArtist,
  rememberGlobalArtist,
  searchGlobalArtists,
} from '../services/artists';
import type { FollowedArtist } from '../services/libraryStore';
import { MediaTrack } from '../types';
import { SquareArt } from '../components/SquareArt';

interface ArtistsViewProps {
  artists: ArtistSummary[];
  followedArtists?: FollowedArtist[];
  onOpenArtist: (key: string, name: string) => void;
  onOpenGlobalArtist: (id: string) => void;
  onPlayTrack: (track: MediaTrack, queue?: MediaTrack[]) => void;
}

interface ArtistSearchState {
  loading: boolean;
  results: GlobalArtist[];
  failed: boolean;
}

// Remember the last search so opening an artist and pressing Back returns to
// the same results instead of an empty search box.
let lastArtistQuery = '';

const ArtistsViewComponent: React.FC<ArtistsViewProps> = ({
  artists,
  followedArtists = [],
  onOpenArtist,
  onOpenGlobalArtist,
  onPlayTrack,
}) => {
  const [query, setQuery] = useState(() => lastArtistQuery);
  const [search, setSearch] = useState<ArtistSearchState>({ loading: false, results: [], failed: false });

  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length >= 2;

  useEffect(() => {
    lastArtistQuery = query;
  }, [query]);

  // Debounced global artist search. Local matches stay available offline.
  useEffect(() => {
    if (!isSearching) {
      setSearch({ loading: false, results: [], failed: false });
      return;
    }

    let alive = true;
    setSearch(prev => ({ ...prev, loading: true, failed: false }));

    const timer = setTimeout(() => {
      searchGlobalArtists(trimmedQuery)
        .then(results => {
          if (alive) setSearch({ loading: false, results, failed: false });
        })
        .catch(() => {
          if (alive) setSearch({ loading: false, results: [], failed: true });
        });
    }, 340);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [isSearching, trimmedQuery]);

  const localMatches = useMemo(() => {
    if (!trimmedQuery) return artists;
    const q = trimmedQuery.toLowerCase();
    return artists.filter(artist => artist.name.toLowerCase().includes(q));
  }, [artists, trimmedQuery]);

  const totalTracks = useMemo(
    () => artists.reduce((sum, artist) => sum + artist.trackCount, 0),
    [artists],
  );

  const openGlobal = (artist: GlobalArtist) => {
    rememberGlobalArtist(artist);
    onOpenGlobalArtist(artist.id);
  };

  const retrySearch = () => {
    if (!isSearching) return;
    setSearch(prev => ({ ...prev, loading: true, failed: false }));
    searchGlobalArtists(trimmedQuery, true)
      .then(results => setSearch({ loading: false, results, failed: false }))
      .catch(() => setSearch({ loading: false, results: [], failed: true }));
  };

  return (
    <div className="fq-view view-enter" style={{ display: 'flex', flexDirection: 'column', gap: '28px', paddingTop: '18px' }}>
      <header className="fq-page-head" style={{ paddingBottom: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span className="fq-kicker">{isSearching ? 'Search the catalog' : 'On this device'}</span>
          <h1 className="fq-h1">Artists</h1>
          <span className="fq-muted" style={{ fontSize: '12.5px' }}>
            {isSearching
              ? 'Find any artist, then open their photo and songs.'
              : 'Every artist in your library, ranked by what you actually play.'}
          </span>
        </div>
        <span className="fq-chip">
          <Users size={12} />
          {isSearching
            ? search.loading
              ? 'Searching…'
              : `${search.results.length} ${search.results.length === 1 ? 'artist' : 'artists'} found`
            : `${artists.length} ${artists.length === 1 ? 'artist' : 'artists'}${
                totalTracks > 0 ? ` · ${totalTracks} tracks` : ''
              }`}
        </span>
      </header>

      <div className="fq-filter fq-artist-search" role="search">
        {search.loading ? (
          <span className="fq-artist-spinner" aria-hidden="true" />
        ) : (
          <Search size={16} color="var(--text-muted)" />
        )}
        <input
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Search any artist — Arijit Singh, The Weeknd, Diljit…"
          aria-label="Search artists"
          spellCheck={false}
        />
        {query && (
          <button
            className="fq-filter-clear"
            onClick={() => setQuery('')}
            title="Clear search"
            type="button"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {isSearching ? (
        <>
          <section className="fq-section">
            <div className="fq-section-head">
              <div className="fq-section-title-wrap">
                <h2 className="fq-h3">Artists</h2>
                <span className="fq-muted" style={{ fontSize: '12px' }}>
                  {search.loading ? `Looking for “${trimmedQuery}”…` : `Matching “${trimmedQuery}”`}
                </span>
              </div>
              {!search.loading && <span className="fq-kicker">{search.results.length}</span>}
            </div>

            {search.loading ? (
              <div className="fq-panel fq-artist-loading">
                <span className="fq-artist-spinner" aria-hidden="true" />
                Searching artists…
              </div>
            ) : search.results.length > 0 ? (
              <div className="fq-pl-grid">
                {search.results.map(artist => (
                  <div
                    key={artist.id}
                    className="fq-card fq-artist-card"
                    style={{ width: '100%' }}
                    role="button"
                    tabIndex={0}
                    onClick={() => openGlobal(artist)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openGlobal(artist);
                      }
                    }}
                    title={`Open ${artist.name}`}
                  >
                    <div className="fq-card-media">
                      {artist.artworkUrl ? (
                        <SquareArt
                          src={artist.artworkUrl}
                          alt={artist.name}
                          style={{ width: '100%', height: '100%', borderRadius: '50%' }}
                        />
                      ) : (
                        <div className="fq-artist-fallback">
                          <UserRound size={40} color="var(--text-muted)" />
                        </div>
                      )}
                    </div>
                    <div className="fq-card-title" style={{ textAlign: 'center' }}>
                      <span className="fq-artist-name">{artist.name}</span>
                      {artist.verified && (
                        <BadgeCheck
                          size={14}
                          className="fq-artist-verified-inline"
                          aria-label="Verified artist"
                        />
                      )}
                    </div>
                    <div className="fq-card-meta" style={{ textAlign: 'center' }}>
                      {artist.handle || (artist.verified ? 'Verified artist' : 'Artist')}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                className="fq-panel"
                style={{
                  padding: '40px 24px',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  fontSize: '12.5px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <span>
                  {search.failed
                    ? 'Artist search is unavailable right now.'
                    : `No artists found for “${trimmedQuery}”.`}
                </span>
                <button className="fq-btn" type="button" onClick={retrySearch}>
                  Try again
                </button>
              </div>
            )}
          </section>

          {localMatches.length > 0 && (
            <section className="fq-section">
              <div className="fq-section-head">
                <div className="fq-section-title-wrap">
                  <h2 className="fq-h3">In your library</h2>
                  <span className="fq-muted" style={{ fontSize: '12px' }}>Saved, played, liked or downloaded</span>
                </div>
                <span className="fq-kicker">{localMatches.length}</span>
              </div>

              <div className="fq-pl-grid">
                {localMatches.slice(0, 8).map(artist => (
                  <div
                    key={artist.key}
                    className="fq-card fq-artist-card"
                    style={{ width: '100%' }}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenArtist(artist.key, artist.name)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onOpenArtist(artist.key, artist.name);
                      }
                    }}
                    title={`Open ${artist.name}`}
                  >
                    <div className="fq-card-media">
                      {artist.artworkUrl ? (
                        <SquareArt
                          src={artist.artworkUrl}
                          alt={artist.name}
                          style={{ width: '100%', height: '100%', borderRadius: '50%' }}
                        />
                      ) : (
                        <div className="fq-artist-fallback">
                          <UserRound size={40} color="var(--text-muted)" />
                        </div>
                      )}
                      {artist.tracks.length > 0 && (
                        <button
                          onClick={event => {
                            event.stopPropagation();
                            onPlayTrack(artist.tracks[0], artist.tracks);
                          }}
                          className="fq-card-play"
                          title={`Play ${artist.name}`}
                        >
                          <Play size={15} fill="currentColor" style={{ marginLeft: '2px' }} />
                        </button>
                      )}
                    </div>
                    <div className="fq-card-title" style={{ textAlign: 'center' }}>{artist.name}</div>
                    <div className="fq-card-meta" style={{ textAlign: 'center' }}>
                      {artist.trackCount} {artist.trackCount === 1 ? 'track' : 'tracks'}
                      {artist.playCount > 0
                        ? ` · ${artist.playCount} ${artist.playCount === 1 ? 'play' : 'plays'}`
                        : ''}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
        {followedArtists.length > 0 && (
          <section className="fq-section">
            <div className="fq-section-head">
              <div className="fq-section-title-wrap">
                <h2 className="fq-h3">Following</h2>
                <span className="fq-muted" style={{ fontSize: '12px' }}>
                  Artists you follow across FreQ
                </span>
              </div>
              <span className="fq-kicker">{followedArtists.length}</span>
            </div>

            <div className="fq-pl-grid">
              {followedArtists.map(artist => (
                <div
                  key={artist.id}
                  className="fq-card fq-artist-card"
                  style={{ width: '100%' }}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    const localKey = artist.name.trim().toLowerCase();
                    const local = artists.find(a => a.key === localKey);
                    if (artist.id === localKey && local) {
                      onOpenArtist(local.key, local.name);
                    } else {
                      rememberGlobalArtist({
                        id: artist.id,
                        name: artist.name,
                        handle: artist.handle ?? null,
                        description: null,
                        artworkUrl: artist.artworkUrl ?? null,
                        verified: !!artist.verified,
                      });
                      onOpenGlobalArtist(artist.id);
                    }
                  }}
                  title={`Open ${artist.name}`}
                >
                  <div className="fq-card-media">
                    {artist.artworkUrl ? (
                      <SquareArt
                        src={artist.artworkUrl}
                        alt={artist.name}
                        style={{ width: '100%', height: '100%', borderRadius: '50%' }}
                      />
                    ) : (
                      <div className="fq-artist-fallback">
                        <UserRound size={40} color="var(--text-muted)" />
                      </div>
                    )}
                  </div>
                  <div className="fq-card-title" style={{ textAlign: 'center' }}>
                    <span className="fq-artist-name">{artist.name}</span>
                    {artist.verified && (
                      <BadgeCheck
                        size={14}
                        className="fq-artist-verified-inline"
                        aria-label="Verified artist"
                      />
                    )}
                  </div>
                  <div className="fq-card-meta" style={{ textAlign: 'center' }}>
                    Following
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="fq-section">
          <div className="fq-section-head">
            <div className="fq-section-title-wrap">
              <h2 className="fq-h3">Your artists</h2>
              <span className="fq-muted" style={{ fontSize: '12px' }}>
                From liked songs, plays, playlists and downloads
              </span>
            </div>
            {trimmedQuery && <span className="fq-kicker">{localMatches.length}</span>}
          </div>

          {artists.length === 0 ? (
            <div
              className="fq-panel"
              style={{ padding: '56px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}
            >
              <UserRound size={28} color="var(--text-muted)" />
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>No artists yet</div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', maxWidth: '380px', lineHeight: 1.6 }}>
                Artists appear here automatically as you like songs, play tracks, build playlists or download music.
                Use the search above to find any artist online.
              </div>
            </div>
          ) : localMatches.length === 0 ? (
            <div
              className="fq-panel"
              style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}
            >
              No artists in your library match “{trimmedQuery}”.
            </div>
          ) : (
            <div className="fq-pl-grid">
              {localMatches.map(artist => (
                <div
                  key={artist.key}
                  className="fq-card fq-artist-card"
                  style={{ width: '100%' }}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenArtist(artist.key, artist.name)}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onOpenArtist(artist.key, artist.name);
                    }
                  }}
                  title={`Open ${artist.name}`}
                >
                  <div className="fq-card-media">
                    {artist.artworkUrl ? (
                      <SquareArt
                        src={artist.artworkUrl}
                        alt={artist.name}
                        style={{ width: '100%', height: '100%', borderRadius: '50%' }}
                      />
                    ) : (
                      <div className="fq-artist-fallback">
                        <UserRound size={40} color="var(--text-muted)" />
                      </div>
                    )}

                    {artist.tracks.length > 0 && (
                      <button
                        onClick={event => {
                          event.stopPropagation();
                          onPlayTrack(artist.tracks[0], artist.tracks);
                        }}
                        className="fq-card-play"
                        title={`Play ${artist.name}`}
                      >
                        <Play size={15} fill="currentColor" style={{ marginLeft: '2px' }} />
                      </button>
                    )}
                  </div>

                  <div className="fq-card-title" style={{ textAlign: 'center' }}>{artist.name}</div>
                  <div className="fq-card-meta" style={{ textAlign: 'center' }}>
                    {artist.trackCount} {artist.trackCount === 1 ? 'track' : 'tracks'}
                    {artist.playCount > 0
                      ? ` · ${artist.playCount} ${artist.playCount === 1 ? 'play' : 'plays'}`
                      : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        </>
      )}
    </div>
  );
};

export const ArtistsView = React.memo(ArtistsViewComponent);

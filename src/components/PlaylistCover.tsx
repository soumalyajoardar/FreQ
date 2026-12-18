import React from 'react';
import { SquareArt } from './SquareArt';
import { MediaTrack } from '../types';

interface PlaylistCoverProps {
  /** Explicit user-uploaded cover. Wins over the auto collage. */
  coverUrl?: string | null;
  /** Stored artwork fallback (older playlists). */
  artworkUrl?: string | null;
  tracks: MediaTrack[];
  title: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
}

const TILE_STYLE: React.CSSProperties = {
  position: 'absolute',
  width: '50%',
  height: '50%',
  overflow: 'hidden',
};
const TILE_IMG_STYLE: React.CSSProperties = { width: '100%', height: '100%' };

// Default playlist artwork, YouTube Music style: a 2x2 grid of the first four
// track thumbnails that have artwork. An uploaded cover (coverUrl) always wins.
const PlaylistCoverInner: React.FC<PlaylistCoverProps> = ({ coverUrl, artworkUrl, tracks, title, style, fallback }) => {
  const custom = (coverUrl && coverUrl.trim()) || null;
  if (custom) {
    return <SquareArt src={custom} alt={title} style={{ width: '100%', height: '100%', ...style }} />;
  }

  const arts = tracks
    .map(t => t.artworkUrl)
    .filter((u): u is string => !!u && u.trim().length > 0)
    .slice(0, 4);

  if (arts.length === 0) {
    if (fallback !== undefined) return <>{fallback}</>;
    return <SquareArt src={artworkUrl || null} alt={title} style={{ width: '100%', height: '100%', ...style }} />;
  }

  if (arts.length === 1) {
    return <SquareArt src={arts[0]} alt={title} style={{ width: '100%', height: '100%', ...style }} />;
  }

  const positions: React.CSSProperties[] = [
    { left: 0, top: 0 },
    { right: 0, top: 0 },
    { left: 0, bottom: 0 },
    { right: 0, bottom: 0 },
  ];

  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#12141f',
        flexShrink: 0,
        width: '100%',
        height: '100%',
        ...style,
      }}
      aria-label={title}
    >
      {arts.map((src, i) => {
        const pos = positions[i];
        const wide = arts.length === 2 && i === 0;
        const tall = arts.length === 3 && i === 0;
        return (
          <div
            key={`${src}_${i}`}
            style={{
              ...TILE_STYLE,
              ...pos,
              ...(wide ? { width: '50%', height: '100%', left: 0, top: 0 } : {}),
              ...(tall ? { width: '50%', height: '100%', left: 0, top: 0 } : {}),
            }}
          >
            <SquareArt src={src} videoId={tracks[i]?.id} alt="" style={TILE_IMG_STYLE} />
          </div>
        );
      })}
    </div>
  );
};

export const PlaylistCover = React.memo(PlaylistCoverInner);

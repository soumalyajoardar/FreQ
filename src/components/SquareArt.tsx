import React from 'react';
import { ArtworkQuality, SafeArtwork } from './SafeArtwork';

interface SquareArtProps {
  src: string | null | undefined;
  videoId?: string;
  alt: string;
  /** Outer box: size, radius, borders, shadows. Position/overflow/bg managed internally. */
  style?: React.CSSProperties;
  /** 'contain' shows the whole image (large art); 'cover' fills the cube edge-to-edge (small thumbs). */
  fit?: 'contain' | 'cover';
  quality?: ArtworkQuality;
}

const COVER_IMG_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
};

const CONTAIN_IMG_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'contain',
};

const BLUR_BACKDROP_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  filter: 'blur(20px) brightness(0.6) saturate(1.3)',
  transform: 'scale(1.2)',
  pointerEvents: 'none',
};

// Every song thumbnail renders through here: 'cover' fills the cube
// edge-to-edge (default); 'contain' shows the whole image with a blurred
// ambience fill behind it (large artwork).
const SquareArtInner: React.FC<SquareArtProps> = ({ src, videoId, alt, style, fit = 'cover', quality }) => {
  const effectiveQuality: ArtworkQuality = quality ?? (fit === 'contain' ? 'high' : 'thumb');
  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#12141f',
        flexShrink: 0,
        ...style,
      }}
    >
      {fit === 'contain' && src ? (
        <SafeArtwork src={src} videoId={videoId} alt="" quality="thumb" style={BLUR_BACKDROP_STYLE} />
      ) : null}
      <SafeArtwork
        src={src}
        videoId={videoId}
        alt={alt}
        quality={effectiveQuality}
        style={fit === 'contain' ? CONTAIN_IMG_STYLE : COVER_IMG_STYLE}
      />
    </div>
  );
};

export const SquareArt = React.memo(SquareArtInner);


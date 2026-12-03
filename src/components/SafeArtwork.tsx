import React, { useMemo, useState } from 'react';
import freqIcon from '../assets/freq-icon.png';

export type ArtworkQuality = 'thumb' | 'high';

interface SafeArtworkProps {
  src: string | null | undefined;
  videoId?: string;
  alt: string;
  style?: React.CSSProperties;
  fallbackIcon?: string | null;
  quality?: ArtworkQuality;
}

const VALID_ID = /^[A-Za-z0-9_-]{11}$/;
const RESOLVED_ART_CACHE_MAX = 400;
const resolvedArtCache = new Map<string, string>();

function rememberResolvedArt(key: string, url: string) {
  if (!key || !url) return;
  if (resolvedArtCache.has(key)) resolvedArtCache.delete(key);
  resolvedArtCache.set(key, url);
  if (resolvedArtCache.size > RESOLVED_ART_CACHE_MAX) {
    const oldest = resolvedArtCache.keys().next().value;
    if (oldest !== undefined) resolvedArtCache.delete(oldest);
  }
}

function buildCandidates(
  src: string | null | undefined,
  videoId: string | undefined,
  fallbackIcon: string | null | undefined,
  quality: ArtworkQuality,
  cacheKey: string,
): string[] {
  const out: string[] = [];
  const push = (u: string | null | undefined) => {
    if (u && !out.includes(u)) out.push(u);
  };

  const cached = resolvedArtCache.get(cacheKey);
  if (cached) push(cached);

  let extractedId = videoId;

  if (src) {
    const m = /https?:\/\/i\.ytimg\.com\/vi\/([^/]+)\//.exec(src);
    if (m) {
      extractedId = m[1];
    } else {
      push(src);
    }
  }

  if (extractedId && VALID_ID.test(extractedId)) {
    if (quality === 'thumb') {
      push('https://i.ytimg.com/vi/' + extractedId + '/mqdefault.jpg');
      push('https://i.ytimg.com/vi/' + extractedId + '/hqdefault.jpg');
    } else {
      push('https://i.ytimg.com/vi/' + extractedId + '/maxresdefault.jpg');
      push('https://i.ytimg.com/vi/' + extractedId + '/hq720.jpg');
      push('https://i.ytimg.com/vi/' + extractedId + '/mqdefault.jpg');
      push('https://i.ytimg.com/vi/' + extractedId + '/hqdefault.jpg');
    }
  }

  if (src) push(src);

  push(fallbackIcon || null);
  return out;
}

const SafeArtworkInner: React.FC<SafeArtworkProps> = ({
  src,
  videoId,
  alt,
  style,
  fallbackIcon = freqIcon,
  quality = 'high',
}) => {
  const cacheKey = `${quality}:${src ?? ''}:${videoId ?? ''}`;
  const [stateKey, setStateKey] = useState(cacheKey);
  const [stage, setStage] = useState(0);

  let effectiveStage = stage;
  if (stateKey !== cacheKey) {
    setStateKey(cacheKey);
    setStage(0);
    effectiveStage = 0;
  }

  const candidates = useMemo(
    () => buildCandidates(src, videoId, fallbackIcon, quality, cacheKey),
    [src, videoId, fallbackIcon, quality, cacheKey],
  );

  if (candidates.length === 0) return null;
  const current = candidates[Math.min(effectiveStage, candidates.length - 1)];

  return (
    <img
      src={current}
      alt={alt}
      style={style}
      loading="lazy"
      decoding="async"
      onLoad={() => {
        if (current && current !== fallbackIcon) {
          rememberResolvedArt(cacheKey, current);
        }
      }}
      onError={() => setStage(s => (s + 1 >= candidates.length ? s : s + 1))}
    />
  );
};

export const SafeArtwork = React.memo(SafeArtworkInner);

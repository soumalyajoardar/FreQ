import { useEffect, useState } from 'react';

/**
 * Lightweight cached dominant-color sampler for album/mood ambient washes.
 * Falls back to a deterministic muted palette whenever CORS blocks pixel reads.
 */

const cache = new Map<string, string>();

const FALLBACK_COLORS = [
  '#5e343c', // warm burgundy
  '#4f627d', // muted slate blue
  '#3e544d', // deep sage
  '#5a4760', // dusty plum
  '#634a39', // roasted umber
  '#3d4f60', // dusk steel
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function fallbackFor(key: string): string {
  return FALLBACK_COLORS[hashString(key || 'freq') % FALLBACK_COLORS.length];
}

function clampChannel(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [clampChannel(r), clampChannel(g), clampChannel(b)]
      .map(c => c.toString(16).padStart(2, '0'))
      .join('')
  );
}

function darkenForWhiteText(r: number, g: number, b: number): string {
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum > 0.36) {
    const k = 0.36 / lum;
    return rgbToHex(r * k, g * k, b * k);
  }
  if (lum < 0.14) {
    return rgbToHex(r + 28, g + 28, b + 28);
  }
  return rgbToHex(r, g, b);
}

export function extractDominantColor(url: string | null | undefined, seedKey = ''): Promise<string> {
  if (!url) return Promise.resolve(fallbackFor(seedKey));
  const hit = cache.get(url);
  if (hit) return Promise.resolve(hit);

  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    let settled = false;
    const finish = (hex: string) => {
      if (settled) return;
      settled = true;
      cache.set(url, hex);
      if (cache.size > 120) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      resolve(hex);
    };

    const timer = window.setTimeout(() => finish(fallbackFor(seedKey || url)), 2500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return finish(fallbackFor(seedKey || url));
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 6, 16, 10).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let w = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const pr = data[i];
          const pg = data[i + 1];
          const pb = data[i + 2];
          const sat = Math.max(pr, pg, pb) - Math.min(pr, pg, pb);
          const weight = 1 + sat / 128;
          r += pr * weight;
          g += pg * weight;
          b += pb * weight;
          w += weight;
        }
        if (w <= 0) return finish(fallbackFor(seedKey || url));
        finish(darkenForWhiteText(r / w, g / w, b / w));
      } catch {
        finish(fallbackFor(seedKey || url));
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(fallbackFor(seedKey || url));
    };

    img.src = url;
  });
}

export function useDominantColor(url: string | null | undefined, seedKey = ''): string {
  const initial = (url && cache.get(url)) || fallbackFor(seedKey || url || '');
  const [color, setColor] = useState(initial);

  useEffect(() => {
    let alive = true;
    const hit = url ? cache.get(url) : null;
    if (hit) {
      setColor(hit);
      return;
    }
    setColor(fallbackFor(seedKey || url || ''));
    if (!url) return;
    void extractDominantColor(url, seedKey).then(hex => {
      if (alive) setColor(hex);
    });
    return () => {
      alive = false;
    };
  }, [url, seedKey]);

  return color;
}

// Rainbow accent themes + Dark/Light/Auto mode + seasonal-effects toggle.
export interface ThemePreset {
  id: string;
  name: string;
  accent: string;
  /** "r, g, b" for rgba() composition. */
  rgb: string;
  /** Readable ink for text/icons placed on top of the accent. */
  ink: string;
}

const STORAGE_KEY = 'freq_accent_theme';

export const DEFAULT_THEME_ID = 'violet';

export const THEME_PRESETS: ThemePreset[] = [
  { id: 'crimson', name: 'Crimson', accent: '#f43f5e', rgb: '244, 63, 94', ink: '#1f030a' },
  { id: 'red', name: 'Red', accent: '#ef4444', rgb: '239, 68, 68', ink: '#1a0505' },
  { id: 'coral', name: 'Coral', accent: '#ff6b4a', rgb: '255, 107, 74', ink: '#1f0803' },
  { id: 'orange', name: 'Orange', accent: '#f97316', rgb: '249, 115, 22', ink: '#1a0b02' },
  { id: 'amber', name: 'Amber', accent: '#f59e0b', rgb: '245, 158, 11', ink: '#1a1002' },
  { id: 'yellow', name: 'Yellow', accent: '#eab308', rgb: '234, 179, 8', ink: '#1a1403' },
  { id: 'lime', name: 'Lime', accent: '#84cc16', rgb: '132, 204, 22', ink: '#0d1803' },
  { id: 'green', name: 'Green', accent: '#22c55e', rgb: '34, 197, 94', ink: '#03210f' },
  { id: 'emerald', name: 'Emerald', accent: '#10b981', rgb: '16, 185, 129', ink: '#021c12' },
  { id: 'mint', name: 'Mint', accent: '#14b8a6', rgb: '20, 184, 166', ink: '#021a18' },
  { id: 'cyan', name: 'Cyan', accent: '#06b6d4', rgb: '6, 182, 212', ink: '#041a1e' },
  { id: 'sky', name: 'Sky', accent: '#0ea5e9', rgb: '14, 165, 233', ink: '#031724' },
  { id: 'blue', name: 'Blue', accent: '#3b82f6', rgb: '59, 130, 246', ink: '#061229' },
  { id: 'indigo', name: 'Indigo', accent: '#6366f1', rgb: '99, 102, 241', ink: '#0a0825' },
  { id: 'violet', name: 'Violet', accent: '#a855f7', rgb: '168, 85, 247', ink: '#12041f' },
  { id: 'magenta', name: 'Magenta', accent: '#d946ef', rgb: '217, 70, 239', ink: '#1e0422' },
  { id: 'pink', name: 'Pink', accent: '#ec4899', rgb: '236, 72, 153', ink: '#1f0413' },
  { id: 'white', name: 'Mono', accent: '#ffffff', rgb: '255, 255, 255', ink: '#0b0b0e' },
];

export const THEME_EVENT = 'freq-accent-theme-change';

export function getThemePreset(id: string): ThemePreset {
  return (
    THEME_PRESETS.find(t => t.id === id) ||
    THEME_PRESETS.find(t => t.id === DEFAULT_THEME_ID) ||
    THEME_PRESETS[0]
  );
}

export function getThemeId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && THEME_PRESETS.some(t => t.id === saved)) return saved;
  } catch {}
  return DEFAULT_THEME_ID;
}

// ---------------------------------------------------------------------------
// Colour mode: dark (default look), light, or auto (follows the OS setting).
// ---------------------------------------------------------------------------
export type ColorMode = 'dark' | 'light' | 'auto';
const MODE_KEY = 'freq_color_mode';
export const MODE_EVENT = 'freq-color-mode-change';

export function getColorMode(): ColorMode {
  try {
    const m = localStorage.getItem(MODE_KEY);
    if (m === 'dark' || m === 'light' || m === 'auto') return m;
  } catch {}
  return 'dark';
}

export function resolveColorMode(mode: ColorMode = getColorMode()): 'dark' | 'light' {
  if (mode !== 'auto') return mode;
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function parseRgb(rgb: string): [number, number, number] {
  const p = rgb.split(',').map(n => parseInt(n.trim(), 10));
  return [p[0] || 0, p[1] || 0, p[2] || 0];
}

function luminance([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function toHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

/**
 * Accent palette on light porcelain surfaces:
 * Uses HSL chroma-preserving lightness scaling so hues stay rich and jewel-bright
 * instead of turning dull, while also emitting a high-chroma pop token for glows,
 * gradients, progress fills, and active controls.
 */
function lightAccent(preset: ThemePreset): {
  accent: string;
  rgb: string;
  vivid: string;
  popRgb: string;
  ink: string;
} {
  if (preset.id === 'white') {
    return {
      accent: '#18181b',
      rgb: '24, 24, 27',
      vivid: '#27272a',
      popRgb: '39, 39, 42',
      ink: '#ffffff',
    };
  }
  const base = parseRgb(preset.rgb);
  const [h, s, l] = rgbToHsl(base[0], base[1], base[2]);
  const sMax = Math.min(1, Math.max(s, 0.92));

  // Vivid fill/glow colour (keeps bright electric punch in light mode).
  const popLightness = Math.min(0.54, Math.max(0.45, l));
  const popC = hslToRgb(h, Math.min(1, Math.max(s, 0.96)), popLightness);

  // Legible jewel-toned text/icon accent (~3.6:1+ contrast against light canvas).
  let lStep = Math.min(l, 0.46);
  let textC = hslToRgb(h, sMax, lStep);
  while (luminance(textC) > 0.25 && lStep > 0.24) {
    lStep -= 0.02;
    textC = hslToRgb(h, sMax, lStep);
  }

  return {
    accent: toHex(textC),
    rgb: textC.join(', '),
    vivid: toHex(popC),
    popRgb: popC.join(', '),
    ink: '#ffffff',
  };
}

/** Apply a preset to the live document. Safe to call before React mounts. */
export function applyTheme(id: string) {
  const preset = getThemePreset(id);
  const root = document.documentElement;
  const colorMode = getColorMode();
  const mode = resolveColorMode(colorMode);
  const look = mode === 'light'
    ? lightAccent(preset)
    : {
        accent: preset.accent,
        rgb: preset.rgb,
        vivid: preset.accent,
        popRgb: preset.rgb,
        ink: preset.ink,
      };
  root.style.setProperty('--accent-cyan', look.accent);
  root.style.setProperty('--accent-teal', look.accent);
  root.style.setProperty('--accent-green', look.accent);
  root.style.setProperty('--accent-rgb', look.rgb);
  root.style.setProperty('--accent-vivid', look.vivid);
  root.style.setProperty('--accent-pop-rgb', look.popRgb);
  root.style.setProperty('--accent-ink', look.ink);
  root.style.setProperty('--accent-glow', `rgba(${look.popRgb}, ${mode === 'light' ? 0.34 : 0.22})`);
  root.style.setProperty('--accent-soft', `rgba(${look.popRgb}, ${mode === 'light' ? 0.2 : 0.12})`);
  root.setAttribute('data-accent', preset.id);
  root.setAttribute('data-mode', mode);
  root.style.colorScheme = mode;
  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'light' ? '#f4f5f8' : '#07070a');
  } catch {}

  try {
    localStorage.setItem(STORAGE_KEY, preset.id);
  } catch {}

  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: preset }));
}

export function setColorMode(mode: ColorMode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {}
  try {
    void (window as any).electronAPI?.setColorMode?.(mode);
  } catch {}
  applyTheme(getThemeId());
  window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: mode }));
}

// ---------------------------------------------------------------------------
// Seasonal effects (snow at Christmas, hearts on Valentine's, ...).
// WHEN an effect shows is decided purely by the calendar (see seasons.ts). The only
// setting is whether the listener wants them at all. It is a plain on/off that never
// forces an effect outside its dates (the old Christmas toggle stored "on" forever,
// so snow could still be falling the following July).
const SEASONAL_KEY = 'freq_seasonal_effects';
const LEGACY_CHRISTMAS_KEY = 'freq_christmas_mode';
export const SEASONAL_EVENT = 'freq-seasonal-effects-change';

export function getSeasonalEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SEASONAL_KEY);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
    // Migrate: anyone who had switched Christmas mode OFF keeps effects off.
    // A legacy "on" carries no information (it only ever meant "on in December").
    const legacy = localStorage.getItem(LEGACY_CHRISTMAS_KEY);
    if (legacy === '0' || legacy === 'false') return false;
  } catch {}
  return true;
}

export function setSeasonalEnabled(enabled: boolean) {
  const next = !!enabled;
  try {
    localStorage.setItem(SEASONAL_KEY, next ? '1' : '0');
  } catch {}
  window.dispatchEvent(new CustomEvent(SEASONAL_EVENT, { detail: next }));
}

/** Restore the saved theme on startup and follow OS changes while in auto. */
export function initTheme() {
  const savedMode = getColorMode();
  try {
    void (window as any).electronAPI?.setColorMode?.(savedMode);
  } catch {}
  applyTheme(getThemeId());
  try {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => {
      if (getColorMode() === 'auto') {
        applyTheme(getThemeId());
        window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: 'auto' }));
      }
    };
    mq.addEventListener('change', onChange);
  } catch {}
  try {
    (window as any).electronAPI?.onSystemThemeChange?.(() => {
      if (getColorMode() === 'auto') {
        applyTheme(getThemeId());
        window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: 'auto' }));
      }
    });
  } catch {}
}

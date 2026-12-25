import {
  normalizeAtmosphereSection,
  normalizeDecorSection,
  normalizeEffectsSection,
  normalizeExtraFonts,
  normalizeIconsSection,
  STARTER_THEME_V2_JSON,
  themeToSource as serializeCustomThemeSource,
} from './themeStudio';

export {
  ACTIVE_PIP_OPTIONS,
  BRAND_BADGE_OPTIONS,
  computeContrastRatio,
  DECOR_TYPE_OPTIONS,
  EFFECT_PRESET_OPTIONS,
  FONT_PRESETS,
  ICON_SHAPE_OPTIONS,
  ICON_STYLE_OPTIONS,
  LIKED_ICON_OPTIONS,
  NAV_PACK_OPTIONS,
  resizeImageToThemeIcon,
  themeToJson,
  themeToSource,
} from './themeStudio';

// Rainbow accent themes + Dark/Light/Auto mode + custom imported themes + seasonal-effects toggle.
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
const CUSTOM_THEMES_KEY = 'freq_custom_themes';
const SEEDED_CUSTOM_THEMES_KEY = 'freq_seeded_custom_themes';
const CUSTOM_THEME_PREFIX = 'custom:';
export const CHERRY_BLOSSOM_THEME_ID = `${CUSTOM_THEME_PREFIX}cherry-blossom`;
export const CHERRY_BLOSSOM_DARK_THEME_ID = `${CUSTOM_THEME_PREFIX}cherry-blossom-dark`;
export const DOOMSDAY_THEME_ID = `${CUSTOM_THEME_PREFIX}doomsday`;
export const MINECRAFT_THEME_ID = `${CUSTOM_THEME_PREFIX}minecraft`;

const BUILTIN_CUSTOM_SOURCES = [
  {
    format: 'freq-theme',
    version: 2,
    id: 'cherry-blossom',
    name: 'Cherry Blossom',
    author: 'FreQ',
    description: 'Soft sakura blush surfaces, deep berry ink, vivid petal-pink accents, and drifting cherry blossoms.',
    appearance: 'light',
    colors: {
      background: '#fdf2f6',
      backgroundDeep: '#f7dce7',
      backgroundElevated: '#fff7fa',
      surface: '#fff8fb',
      surfaceElevated: '#ffffff',
      surfaceFloating: 'rgba(255, 248, 251, 0.95)',
      text: '#311221',
      textStrong: '#1c0712',
      textSecondary: '#5e2b42',
      textMuted: '#78445c',
      accent: '#c01863',
      accentAlt: '#9d174d',
      accentThird: '#e11d74',
      accentInk: '#ffffff',
      line: 'rgba(131, 24, 67, 0.11)',
      lineStrong: 'rgba(131, 24, 67, 0.21)',
      danger: '#be123c',
      warm: '#a14807',
    },
    fonts: {
      sans: '"Inter Variable", "Segoe UI", sans-serif',
      display: '"Instrument Serif", Georgia, serif',
      serif: '"Instrument Serif", Georgia, serif',
    },
    radius: {
      sm: '10px',
      md: '14px',
      lg: '20px',
      xl: '26px',
      card: '22px',
      pill: '9999px',
    },
    effects: {
      preset: 'sakura',
      colors: ['#ff9ec4', '#ffc5dc', '#f472b6', '#ffdeeb'],
      density: 1,
      speed: 1,
    },
    decor: {
      type: 'sakura',
      petalColor: '#f48fb1',
      accentColor: '#fce4ec',
      branchColor: '#6d3b4e',
      opacity: 0.9,
    },
    icons: {
      style: 'soft',
      shape: 'pill',
      navPack: 'floral',
      brandBadge: 'cherry',
      likedIcon: 'heart',
      activePip: 'flower',
    },
    tokens: {
      '--accent-vivid': '#d92672',
      '--accent-pop-rgb': '217, 38, 114',
      '--accent-glow': 'rgba(217, 38, 114, 0.3)',
      '--accent-soft': 'rgba(217, 38, 114, 0.15)',
      '--titlebar-bg': 'rgba(255, 247, 250, 0.9)',
    },
  },
  {
    format: 'freq-theme',
    version: 2,
    id: 'cherry-blossom-dark',
    name: 'Cherry Blossom Night',
    author: 'FreQ',
    description: 'Midnight plum glass, glowing moonlit sakura pink accents, cream-blush text, and drifting cherry blossoms.',
    appearance: 'dark',
    colors: {
      background: '#11080e',
      backgroundDeep: '#090407',
      backgroundElevated: '#190d14',
      surface: '#1c0f17',
      surfaceElevated: '#26151f',
      surfaceFloating: 'rgba(34, 18, 28, 0.9)',
      text: '#faeef4',
      textStrong: '#fff7fb',
      textSecondary: '#dcbdd0',
      textMuted: '#b187a0',
      accent: '#ff6ca8',
      accentAlt: '#ffa3c7',
      accentThird: '#ffc2dc',
      accentInk: '#240412',
      line: 'rgba(255, 214, 232, 0.1)',
      lineStrong: 'rgba(255, 214, 232, 0.19)',
      danger: '#fb7185',
      warm: '#f6bd78',
    },
    fonts: {
      sans: '"Inter Variable", "Segoe UI", sans-serif',
      display: '"Instrument Serif", Georgia, serif',
      serif: '"Instrument Serif", Georgia, serif',
    },
    radius: {
      sm: '10px',
      md: '14px',
      lg: '20px',
      xl: '26px',
      card: '22px',
      pill: '9999px',
    },
    effects: {
      preset: 'sakura',
      colors: ['#ff85b8', '#ffb3d1', '#ffd6e8', '#e879f9'],
      density: 1,
      speed: 0.95,
    },
    decor: {
      type: 'sakura',
      petalColor: '#ff7fb3',
      accentColor: '#ffd6e8',
      branchColor: '#4c263b',
      opacity: 0.88,
    },
    icons: {
      style: 'soft',
      shape: 'pill',
      navPack: 'floral',
      brandBadge: 'cherry',
      likedIcon: 'heart',
      activePip: 'flower',
    },
    tokens: {
      '--accent-vivid': '#ff85b8',
      '--accent-pop-rgb': '255, 133, 184',
      '--accent-glow': 'rgba(255, 108, 168, 0.28)',
      '--accent-soft': 'rgba(255, 108, 168, 0.15)',
      '--titlebar-bg': 'rgba(12, 5, 9, 0.88)',
    },
  },
  {
    format: 'freq-theme',
    version: 2,
    id: 'doomsday',
    name: 'Avengers: Doomsday',
    author: 'FreQ',
    description: 'Doctor Doom Latverian emerald energy, brushed titanium steel panels, sharp armored edges, and silver-mint highlights.',
    appearance: 'dark',
    colors: {
      background: '#070b09',
      backgroundDeep: '#040605',
      backgroundElevated: '#0e1511',
      surface: '#111a15',
      surfaceElevated: '#18241d',
      surfaceFloating: 'rgba(18, 28, 22, 0.94)',
      text: '#e7f3ec',
      textStrong: '#f7fcf9',
      textSecondary: '#b3c9bc',
      textMuted: '#839c8d',
      accent: '#22c55e',
      accentAlt: '#34d399',
      accentThird: '#94a3b8',
      accentInk: '#03170b',
      line: 'rgba(148, 197, 166, 0.13)',
      lineStrong: 'rgba(148, 197, 166, 0.24)',
      danger: '#f87171',
      warm: '#fbbf24',
    },
    fonts: {
      sans: '"Inter Variable", "Segoe UI", sans-serif',
      display: '"Inter Variable", "Segoe UI", sans-serif',
      serif: '"Instrument Serif", Georgia, serif',
      mono: '"Cascadia Mono", Consolas, monospace',
      headingWeight: 850,
      letterSpacing: '-0.03em',
    },
    radius: {
      sm: '4px',
      md: '6px',
      lg: '10px',
      xl: '12px',
      card: '12px',
      pill: '9999px',
    },
    effects: {
      preset: 'stars',
      colors: ['#22c55e', '#4ade80', '#cbd5e1', '#fbbf24'],
      density: 0.55,
      speed: 0.65,
    },
    decor: {
      type: 'stars',
      petalColor: '#22c55e',
      accentColor: '#e2e8f0',
      branchColor: '#166534',
      opacity: 0.62,
    },
    icons: {
      style: 'bold',
      shape: 'sharp',
      navPack: 'armor',
      brandBadge: 'doom',
      likedIcon: 'gem',
      activePip: 'diamond',
      tint: '#34d399',
    },
    atmosphere: {
      glassBlur: '16px',
      ambient: true,
    },
    tokens: {
      '--accent-vivid': '#22c55e',
      '--accent-pop-rgb': '34, 197, 94',
      '--accent-glow': 'rgba(34, 197, 94, 0.28)',
      '--accent-soft': 'rgba(34, 197, 94, 0.14)',
      '--titlebar-bg': 'rgba(5, 9, 7, 0.92)',
    },
  },
  {
    format: 'freq-theme',
    version: 2,
    id: 'minecraft',
    name: 'Minecraft',
    author: 'FreQ',
    description: 'Overworld grass emerald, deepslate stone blocks, crisp Cascadia Mono pixel headings, voxel edges, and a Creeper badge.',
    appearance: 'dark',
    colors: {
      background: '#121512',
      backgroundDeep: '#0b0e0b',
      backgroundElevated: '#1a1f19',
      surface: '#1d231c',
      surfaceElevated: '#272f25',
      surfaceFloating: 'rgba(29, 35, 28, 0.96)',
      text: '#f0f5ea',
      textStrong: '#ffffff',
      textSecondary: '#c6d1bd',
      textMuted: '#92a089',
      accent: '#57d147',
      accentAlt: '#38bdf8',
      accentThird: '#facc15',
      accentInk: '#061a05',
      line: 'rgba(218, 238, 206, 0.14)',
      lineStrong: 'rgba(218, 238, 206, 0.28)',
      danger: '#ef4444',
      warm: '#eab308',
    },
    fonts: {
      sans: '"Trebuchet MS", "Segoe UI", sans-serif',
      display: '"Cascadia Mono", Consolas, "Courier New", monospace',
      serif: '"Cascadia Mono", Consolas, monospace',
      mono: '"Cascadia Mono", Consolas, monospace',
      scale: 0.98,
      headingWeight: 800,
      letterSpacing: '0.01em',
    },
    radius: {
      sm: '2px',
      md: '3px',
      lg: '4px',
      xl: '4px',
      card: '4px',
      pill: '4px',
    },
    effects: {
      preset: 'none',
    },
    decor: {
      type: 'none',
    },
    icons: {
      style: 'bold',
      shape: 'sharp',
      navPack: 'minecraft',
      brandBadge: 'creeper',
      likedIcon: 'gem',
      activePip: 'diamond',
      tint: '#57d147',
    },
    atmosphere: {
      glassBlur: '10px',
      ambient: true,
    },
    tokens: {
      '--accent-vivid': '#57d147',
      '--accent-pop-rgb': '87, 209, 71',
      '--accent-glow': 'rgba(87, 209, 71, 0.28)',
      '--accent-soft': 'rgba(87, 209, 71, 0.15)',
      '--titlebar-bg': 'rgba(13, 16, 13, 0.95)',
    },
  },
] as const;

// Durable native prefs (SharedPreferences, synchronous commit on Android).
// WebView localStorage can lose recent writes when the process is killed
// before Chromium flushes, which made the accent/mode appear to reset.
function persistNativePref(key: string, value: string) {
  try {
    void (window as any).electronAPI?.setNativePref?.(key, value);
  } catch {}
}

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

// ---------------------------------------------------------------------------
// Custom imported themes (.freq-theme.json / format "freq-theme" v1)
// ---------------------------------------------------------------------------
export type CustomThemeAppearance = 'dark' | 'light';

export interface CustomThemeColorsInput {
  background: string;
  surface: string;
  text: string;
  accent: string;
  backgroundDeep?: string;
  backgroundElevated?: string;
  surfaceElevated?: string;
  surfaceFloating?: string;
  textStrong?: string;
  textSecondary?: string;
  textMuted?: string;
  accentInk?: string;
  accentAlt?: string;
  accentThird?: string;
  line?: string;
  lineStrong?: string;
  danger?: string;
  warm?: string;
}

export interface CustomThemeFontsInput {
  sans?: string;
  display?: string;
  serif?: string;
  mono?: string;
  scale?: number;
  headingWeight?: number;
  letterSpacing?: string;
}

export interface CustomThemeRadiusInput {
  sm?: string;
  md?: string;
  lg?: string;
  xl?: string;
  card?: string;
  pill?: string;
}

export type CustomThemeEffectPreset =
  | 'none'
  | 'sakura'
  | 'flowers'
  | 'leaves'
  | 'snow'
  | 'stars'
  | 'hearts'
  | 'confetti'
  | 'doomsday'
  | 'notes';

export type CustomThemeDecorType = 'none' | 'sakura' | 'roses' | 'leaves' | 'stars' | 'embers';
export type CustomIconStyle = 'default' | 'soft' | 'bold' | 'duotone';
export type CustomIconShape = 'rounded' | 'pill' | 'sharp';
export type CustomNavIconPack = 'default' | 'floral' | 'celestial' | 'minimal' | 'hazard' | 'armor' | 'minecraft';
export type CustomBrandBadge =
  | 'freq'
  | 'flower'
  | 'cherry'
  | 'heart'
  | 'star'
  | 'flame'
  | 'sparkles'
  | 'gem'
  | 'doom'
  | 'creeper'
  | 'custom';
export type CustomLikedIcon = 'heart' | 'flower' | 'cherry' | 'star' | 'flame' | 'music' | 'sparkles' | 'gem';
export type CustomActivePip = 'bar' | 'flower' | 'heart' | 'star' | 'spark' | 'diamond';

export interface CustomThemeEffects {
  preset?: CustomThemeEffectPreset;
  colors?: string[];
  density?: number;
  speed?: number;
}

export interface CustomThemeDecor {
  type?: CustomThemeDecorType;
  petalColor?: string;
  accentColor?: string;
  branchColor?: string;
  opacity?: number;
}

export interface CustomThemeIcons {
  style?: CustomIconStyle;
  shape?: CustomIconShape;
  navPack?: CustomNavIconPack;
  brandBadge?: CustomBrandBadge;
  likedIcon?: CustomLikedIcon;
  activePip?: CustomActivePip;
  tint?: string;
  customBrandImage?: string;
}

export interface CustomThemeAtmosphere {
  glassBlur?: string;
  ambient?: boolean;
}

export interface CustomThemeSource {
  format: 'freq-theme';
  version: 1 | 2;
  id?: string;
  name: string;
  author?: string;
  description?: string;
  appearance: CustomThemeAppearance;
  colors: CustomThemeColorsInput;
  fonts?: CustomThemeFontsInput;
  radius?: CustomThemeRadiusInput;
  effects?: CustomThemeEffects;
  decor?: CustomThemeDecor;
  icons?: CustomThemeIcons;
  atmosphere?: CustomThemeAtmosphere;
  tokens?: Record<string, string>;
}

export interface CustomTheme {
  /** Always prefixed with "custom:". */
  id: string;
  /** Slug part of the id, also the raw "id" field in the theme file. */
  slug: string;
  /** Theme format revision (1 or 2). */
  version?: 1 | 2;
  name: string;
  author?: string;
  description?: string;
  appearance: CustomThemeAppearance;
  colors: CustomThemeColorsInput;
  fonts?: CustomThemeFontsInput;
  radius?: CustomThemeRadiusInput;
  effects?: CustomThemeEffects;
  decor?: CustomThemeDecor;
  icons?: CustomThemeIcons;
  atmosphere?: CustomThemeAtmosphere;
  tokens?: Record<string, string>;
}

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };
const BLACK: RGBA = { r: 0, g: 0, b: 0, a: 1 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function fail(message: string): never {
  throw new Error(message);
}

function cssOf(c: RGBA): string {
  const r = Math.round(clamp(c.r, 0, 255));
  const g = Math.round(clamp(c.g, 0, 255));
  const b = Math.round(clamp(c.b, 0, 255));
  const a = clamp(c.a, 0, 1);
  if (a >= 0.999) {
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`;
}

function rgbOf(c: RGBA): string {
  return `${Math.round(clamp(c.r, 0, 255))}, ${Math.round(clamp(c.g, 0, 255))}, ${Math.round(clamp(c.b, 0, 255))}`;
}

function rgbaOf(c: RGBA, alpha: number): string {
  return `rgba(${Math.round(clamp(c.r, 0, 255))}, ${Math.round(clamp(c.g, 0, 255))}, ${Math.round(clamp(c.b, 0, 255))}, ${Math.round(clamp(alpha, 0, 1) * 1000) / 1000})`;
}

function mixRgba(a: RGBA, b: RGBA, t: number): RGBA {
  const k = clamp(t, 0, 1);
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
    a: 1,
  };
}

function parseColor(value: string): RGBA | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > 80) return null;

  const hex = raw.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) {
      return {
        r: parseInt(h[0] + h[0], 16),
        g: parseInt(h[1] + h[1], 16),
        b: parseInt(h[2] + h[2], 16),
        a: h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1,
      };
    }
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }

  const num = '([+-]?(?:\\d+\\.?\\d*|\\.\\d+))';
  const rgbRe = new RegExp(`^rgba?\\(\\s*${num}\\s*,\\s*${num}\\s*,\\s*${num}(?:\\s*,\\s*${num})?\\s*\\)$`, 'i');
  const rgb = raw.match(rgbRe);
  if (rgb) {
    const r = Number(rgb[1]);
    const g = Number(rgb[2]);
    const b = Number(rgb[3]);
    const a = rgb[4] === undefined ? 1 : Number(rgb[4]);
    if (![r, g, b, a].every(Number.isFinite) || r < 0 || r > 255 || g < 0 || g > 255 || b < 0 || b > 255 || a < 0 || a > 1) return null;
    return { r, g, b, a };
  }

  const hslRe = new RegExp(`^hsla?\\(\\s*${num}(?:deg)?\\s*,\\s*${num}%\\s*,\\s*${num}%(?:\\s*,\\s*${num})?\\s*\\)$`, 'i');
  const hsl = raw.match(hslRe);
  if (hsl) {
    let hue = Number(hsl[1]) % 360;
    if (hue < 0) hue += 360;
    const sat = Number(hsl[2]) / 100;
    const light = Number(hsl[3]) / 100;
    const a = hsl[4] === undefined ? 1 : Number(hsl[4]);
    if (![hue, sat, light, a].every(Number.isFinite) || sat < 0 || sat > 1 || light < 0 || light > 1 || a < 0 || a > 1) return null;
    const [r, g, b] = hslToRgb(hue / 360, sat, light);
    return { r, g, b, a };
  }

  return null;
}

function contrastInk(bg: RGBA): RGBA {
  const lum = luminance([clamp(bg.r, 0, 255), clamp(bg.g, 0, 255), clamp(bg.b, 0, 255)]);
  const darkInk: RGBA = { r: 11, g: 11, b: 14, a: 1 };
  const darkLum = luminance([11, 11, 14]);
  const cDark = (Math.max(lum, darkLum) + 0.05) / (Math.min(lum, darkLum) + 0.05);
  const cLight = (Math.max(lum, 1) + 0.05) / (Math.min(lum, 1) + 0.05);
  return cDark >= cLight ? darkInk : WHITE;
}

const REQUIRED_COLOR_KEYS = ['background', 'surface', 'text', 'accent'] as const;
const OPTIONAL_COLOR_KEYS = [
  'backgroundDeep',
  'backgroundElevated',
  'surfaceElevated',
  'surfaceFloating',
  'textStrong',
  'textSecondary',
  'textMuted',
  'accentInk',
  'accentAlt',
  'accentThird',
  'line',
  'lineStrong',
  'danger',
  'warm',
] as const;
const ALL_COLOR_KEYS = new Set<string>([...REQUIRED_COLOR_KEYS, ...OPTIONAL_COLOR_KEYS]);
const TOP_LEVEL_KEYS = new Set([
  'format',
  'version',
  'id',
  'name',
  'author',
  'description',
  'appearance',
  'colors',
  'fonts',
  'radius',
  'effects',
  'decor',
  'icons',
  'atmosphere',
  'tokens',
]);
const RADIUS_KEYS = ['sm', 'md', 'lg', 'xl', 'card', 'pill'] as const;

type TokenKind = 'color' | 'rgb' | 'length' | 'font';

// Strict allowlist of CSS custom properties a theme's optional "tokens"
// block may override. Values are validated by kind, never injected raw.
const TOKEN_ALLOWLIST: Record<string, TokenKind> = {
  '--danger-text': 'color',
  '--warm-text': 'color',
  '--ink-rgb': 'rgb',
  '--canvas-rgb': 'rgb',
  '--accent-rgb': 'rgb',
  '--accent-pop-rgb': 'rgb',
  '--text-strong': 'color',
  '--bg-primary': 'color',
  '--bg-deep': 'color',
  '--bg-elevated': 'color',
  '--surface-primary': 'color',
  '--surface-elevated': 'color',
  '--surface-floating': 'color',
  '--accent-cyan': 'color',
  '--accent-teal': 'color',
  '--accent-green': 'color',
  '--accent-violet': 'color',
  '--accent-pink': 'color',
  '--accent-warm': 'color',
  '--accent-glow': 'color',
  '--accent-soft': 'color',
  '--accent-ink': 'color',
  '--accent-vivid': 'color',
  '--text-primary': 'color',
  '--text-secondary': 'color',
  '--text-muted': 'color',
  '--line': 'color',
  '--line-strong': 'color',
  '--glass-subtle': 'color',
  '--glass-standard': 'color',
  '--glass-strong': 'color',
  '--glass-floating': 'color',
  '--glass-border': 'color',
  '--glass-border-strong': 'color',
  '--glass-highlight': 'color',
  '--hover-overlay': 'color',
  '--active-overlay': 'color',
  '--titlebar-bg': 'color',
  '--menu-bg': 'color',
  '--fq-material': 'color',
  '--fq-material-thick': 'color',
  '--fq-separator': 'color',
  '--fq-fill': 'color',
  '--fq-fill-strong': 'color',
  '--font-sans': 'font',
  '--font-display': 'font',
  '--font-serif': 'font',
  '--font-mono': 'font',
  '--icon-accent': 'color',
  '--icon-btn-radius': 'length',
  '--glass-blur': 'length',
  '--sidebar-width': 'length',
  '--playerbar-height': 'length',
  '--titlebar-height': 'length',
  '--radius-sm': 'length',
  '--radius-md': 'length',
  '--radius-lg': 'length',
  '--radius-xl': 'length',
  '--radius-card': 'length',
  '--radius-pill': 'length',
};

function normalizeColorField(value: unknown, label: string, allowAlpha: boolean): string {
  if (typeof value !== 'string' || !value.trim()) {
    fail(`${label} is required and must be a CSS colour such as "#7c9cff".`);
  }
  const parsed = parseColor(value);
  if (!parsed) {
    fail(`${label} is not a valid colour: "${String(value).slice(0, 40)}". Use #rgb, #rrggbb, rgb() or hsl().`);
  }
  if (!allowAlpha && parsed.a < 0.999) {
    fail(`${label} must be opaque (no alpha transparency).`);
  }
  return cssOf(parsed);
}

function validateFontStack(value: unknown, label: string): string {
  if (typeof value !== 'string') fail(`${label} must be a font stack string.`);
  const s = value.trim();
  if (!s || s.length > 200) fail(`${label} must be 1-200 characters.`);
  if (!/^[A-Za-z0-9 _.,'"+-]+$/.test(s)) {
    fail(`${label} contains unsupported characters. Use font names, quotes, commas, spaces, hyphens and dots only.`);
  }
  return s;
}

function validateLength(value: unknown, label: string): string {
  if (typeof value !== 'string') fail(`${label} must be a CSS length such as "12px".`);
  const s = value.trim();
  if (s.length > 12 || !/^(0|\d{1,4}(?:\.\d{1,3})?(?:px|rem|em|%))$/.test(s)) {
    fail(`${label} must be a simple CSS length such as 0, 10px, 0.75rem or 9999px.`);
  }
  return s;
}

function normalizeTokenValue(kind: TokenKind, value: unknown, key: string): string {
  if (typeof value !== 'string') fail(`tokens.${key} must be a string.`);
  const s = value.trim();
  if (!s) fail(`tokens.${key} must not be empty.`);
  if (s.length > 200) fail(`tokens.${key} is too long (max 200 characters).`);
  if (kind === 'color') {
    if (s.toLowerCase() === 'transparent') return 'transparent';
    const parsed = parseColor(s);
    if (!parsed) fail(`tokens.${key} must be a valid CSS colour.`);
    return cssOf(parsed);
  }
  if (kind === 'rgb') {
    const m = s.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
    if (!m) fail(`tokens.${key} must be an "r, g, b" triplet such as "124, 156, 255".`);
    const values = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (values.some(v => !Number.isFinite(v) || v < 0 || v > 255)) {
      fail(`tokens.${key} channels must be between 0 and 255.`);
    }
    return values.join(', ');
  }
  if (kind === 'length') return validateLength(s, `tokens.${key}`);
  return validateFontStack(s, `tokens.${key}`);
}

function slugifyName(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'theme';
}

function normalizeThemeId(rawId: unknown, name: string): string {
  if (rawId !== undefined && rawId !== null && rawId !== '') {
    if (typeof rawId !== 'string') fail('id must be text.');
    let s = rawId.trim().toLowerCase();
    if (s.startsWith(CUSTOM_THEME_PREFIX)) s = s.slice(CUSTOM_THEME_PREFIX.length);
    if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(s)) {
      fail('id must be 1-48 characters using lowercase letters, numbers, hyphens or underscores (for example "ember-dusk").');
    }
    return s;
  }
  return slugifyName(name);
}

function normalizeThemeSource(raw: unknown): CustomTheme {
  if (!isPlainObject(raw)) fail('Theme file must contain a JSON object.');
  const src = raw as Record<string, unknown>;

  for (const key of Object.keys(src)) {
    if (!TOP_LEVEL_KEYS.has(key)) {
      fail(`Unknown top-level field "${key}". Allowed: format, version, id, name, author, description, appearance, colors, fonts, radius, effects, decor, icons, atmosphere, tokens.`);
    }
  }
  if (src.format !== 'freq-theme') {
    fail('Not a FreQ theme file: "format" must be "freq-theme".');
  }
  if (src.version !== 1 && src.version !== 2) {
    fail(src.version === undefined ? 'Missing "version" (expected 1 or 2).' : `Unsupported theme version ${String(src.version)} (expected 1 or 2).`);
  }
  if (typeof src.name !== 'string' || !src.name.trim()) fail('name is required (1-60 characters).');
  const name = src.name.trim();
  if (name.length > 60) fail('name must be 60 characters or fewer.');

  const optionalText = (value: unknown, label: string, max: number): string | undefined => {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'string') fail(`${label} must be text.`);
    const t = value.trim();
    if (!t) return undefined;
    if (t.length > max) fail(`${label} must be ${max} characters or fewer.`);
    return t;
  };
  const author = optionalText(src.author, 'author', 80);
  const description = optionalText(src.description, 'description', 280);

  if (src.appearance !== undefined && src.appearance !== null && src.appearance !== 'dark' && src.appearance !== 'light') {
    fail('appearance must be "dark" or "light".');
  }
  const appearance: CustomThemeAppearance = src.appearance === 'light' ? 'light' : 'dark';

  if (!isPlainObject(src.colors)) {
    fail('colors is required and must be an object with background, surface, text and accent.');
  }
  const colorsRaw = src.colors as Record<string, unknown>;
  for (const key of Object.keys(colorsRaw)) {
    if (!ALL_COLOR_KEYS.has(key)) {
      fail(`Unknown colours key "${key}". Allowed colours: background, surface, text, accent, backgroundDeep, backgroundElevated, surfaceElevated, surfaceFloating, textStrong, textSecondary, textMuted, accentInk, accentAlt, accentThird, line, lineStrong, danger, warm.`);
    }
  }
  const colors = {
    background: normalizeColorField(colorsRaw.background, 'colors.background', false),
    surface: normalizeColorField(colorsRaw.surface, 'colors.surface', false),
    text: normalizeColorField(colorsRaw.text, 'colors.text', false),
    accent: normalizeColorField(colorsRaw.accent, 'colors.accent', false),
  } as CustomThemeColorsInput;
  for (const key of OPTIONAL_COLOR_KEYS) {
    const value = colorsRaw[key];
    if (value === undefined || value === null || value === '') continue;
    const allowAlpha = key === 'line' || key === 'lineStrong' || key === 'surfaceFloating';
    (colors as unknown as Record<string, string>)[key] = normalizeColorField(value, `colors.${key}`, allowAlpha);
  }

  let fonts: CustomThemeFontsInput | undefined;
  if (src.fonts !== undefined && src.fonts !== null) {
    if (!isPlainObject(src.fonts)) fail('fonts must be an object with font stacks and optional scale, headingWeight or letterSpacing.');
    const fontRaw = src.fonts as Record<string, unknown>;
    const fontsOut: CustomThemeFontsInput = {};
    for (const key of Object.keys(fontRaw)) {
      if (
        key !== 'sans' &&
        key !== 'display' &&
        key !== 'serif' &&
        key !== 'mono' &&
        key !== 'scale' &&
        key !== 'headingWeight' &&
        key !== 'letterSpacing'
      ) {
        fail(`Unknown fonts key "${key}". Use sans, display, serif, mono, scale, headingWeight or letterSpacing.`);
      }
      if (key === 'sans' || key === 'display' || key === 'serif') {
        const value = fontRaw[key];
        if (value === undefined || value === null || value === '') continue;
        fontsOut[key] = validateFontStack(value, `fonts.${key}`);
      }
    }
    const extraFonts = normalizeExtraFonts(fontRaw, validateFontStack);
    if (extraFonts.mono !== undefined) fontsOut.mono = extraFonts.mono;
    if (extraFonts.scale !== undefined) fontsOut.scale = extraFonts.scale;
    if (extraFonts.headingWeight !== undefined) fontsOut.headingWeight = extraFonts.headingWeight;
    if (extraFonts.letterSpacing !== undefined) fontsOut.letterSpacing = extraFonts.letterSpacing;
    if (Object.keys(fontsOut).length) fonts = fontsOut;
  }

  let radius: CustomThemeRadiusInput | undefined;
  if (src.radius !== undefined && src.radius !== null) {
    if (!isPlainObject(src.radius)) fail('radius must be an object with optional sm, md, lg, xl, card and pill lengths.');
    const radiusRaw = src.radius as Record<string, unknown>;
    const radiusOut: CustomThemeRadiusInput = {};
    for (const key of Object.keys(radiusRaw)) {
      if (!(RADIUS_KEYS as readonly string[]).includes(key)) {
        fail(`Unknown radius key "${key}". Use sm, md, lg, xl, card or pill.`);
      }
      const value = radiusRaw[key];
      if (value === undefined || value === null || value === '') continue;
      radiusOut[key as keyof CustomThemeRadiusInput] = validateLength(value, `radius.${key}`);
    }
    if (Object.keys(radiusOut).length) radius = radiusOut;
  }

  let tokens: Record<string, string> | undefined;
  if (src.tokens !== undefined && src.tokens !== null) {
    if (!isPlainObject(src.tokens)) fail('tokens must be an object of allowlisted CSS variable overrides.');
    const tokenRaw = src.tokens as Record<string, unknown>;
    const tokenKeys = Object.keys(tokenRaw);
    if (tokenKeys.length > 80) fail('tokens may contain at most 80 overrides.');
    const tokensOut: Record<string, string> = {};
    for (const key of tokenKeys) {
      const kind = TOKEN_ALLOWLIST[key];
      if (!kind) fail(`tokens.${key} is not an allowed theme token. See docs/CUSTOM-THEMES.md for the supported list.`);
      tokensOut[key] = normalizeTokenValue(kind, tokenRaw[key], key);
    }
    if (Object.keys(tokensOut).length) tokens = tokensOut;
  }

  const effects = normalizeEffectsSection(src.effects === null ? undefined : src.effects, normalizeColorField);
  const decor = normalizeDecorSection(src.decor === null ? undefined : src.decor, normalizeColorField);
  const icons = normalizeIconsSection(src.icons === null ? undefined : src.icons, normalizeColorField);
  const atmosphere = normalizeAtmosphereSection(src.atmosphere === null ? undefined : src.atmosphere);

  const slug = normalizeThemeId(src.id, name);
  const hasV2Sections = !!(
    effects ||
    decor ||
    icons ||
    atmosphere ||
    fonts?.mono ||
    fonts?.scale !== undefined ||
    fonts?.headingWeight !== undefined ||
    fonts?.letterSpacing !== undefined
  );
  const theme: CustomTheme = {
    id: `${CUSTOM_THEME_PREFIX}${slug}`,
    slug,
    version: src.version === 2 || hasV2Sections ? 2 : 1,
    name,
    appearance,
    colors,
  };
  if (author) theme.author = author;
  if (description) theme.description = description;
  if (fonts) theme.fonts = fonts;
  if (radius) theme.radius = radius;
  if (effects) theme.effects = effects;
  if (decor) theme.decor = decor;
  if (icons) theme.icons = icons;
  if (atmosphere) theme.atmosphere = atmosphere;
  if (tokens) theme.tokens = tokens;
  return theme;
}

/** Parse and strictly validate a .freq-theme.json file. Throws a readable Error on failure. */
export function parseCustomThemeFile(text: string): CustomTheme {
  if (typeof text !== 'string' || !text.trim()) fail('The theme file is empty.');
  if (text.length > 260_000) fail('Theme file is too large (max 260 KB).');
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    fail('That file is not valid JSON. Check for missing commas, quotes or braces.');
  }
  return normalizeThemeSource(raw);
}

function readCustomThemes(): CustomTheme[] {
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: CustomTheme[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      try {
        const theme = normalizeThemeSource(item);
        if (!seen.has(theme.id)) {
          seen.add(theme.id);
          out.push(theme);
        }
      } catch {}
    }
    return out;
  } catch {
    return [];
  }
}

function writeCustomThemes(themes: CustomTheme[]) {
  const json = JSON.stringify(themes.map(serializeCustomThemeSource));
  try {
    localStorage.setItem(CUSTOM_THEMES_KEY, json);
  } catch {}
  persistNativePref('customThemes', json);
}

export function listCustomThemes(): CustomTheme[] {
  return readCustomThemes();
}

export function getCustomTheme(id: string): CustomTheme | null {
  return readCustomThemes().find(t => t.id === id) || null;
}

/** Save a parsed custom theme (replacing the same slug if present). */
export function upsertCustomTheme(theme: CustomTheme): { replaced: boolean } {
  const list = readCustomThemes();
  const index = list.findIndex(t => t.id === theme.id);
  const replaced = index >= 0;
  if (replaced) list[index] = theme;
  else list.push(theme);
  writeCustomThemes(list);
  return { replaced };
}

/** Delete a custom theme. If it was active, the saved active theme falls back to the default built-in. */
export function deleteCustomTheme(id: string): boolean {
  const list = readCustomThemes();
  const next = list.filter(t => t.id !== id);
  if (next.length === list.length) return false;
  writeCustomThemes(next);
  try {
    if (localStorage.getItem(STORAGE_KEY) === id) {
      localStorage.setItem(STORAGE_KEY, DEFAULT_THEME_ID);
    }
  } catch {}
  return true;
}

export const STARTER_THEME_JSON = STARTER_THEME_V2_JSON;

interface ResolvedPalette {
  background: RGBA;
  backgroundDeep: RGBA;
  backgroundElevated: RGBA;
  surface: RGBA;
  surfaceElevated: RGBA;
  surfaceFloating: RGBA;
  text: RGBA;
  textStrong: RGBA;
  textSecondary: RGBA;
  textMuted: RGBA;
  accent: RGBA;
  accentAlt: RGBA;
  accentThird: RGBA;
  accentInk: RGBA;
  line: RGBA;
  lineStrong: RGBA;
  danger: RGBA;
  warm: RGBA;
}

function resolveCustomPalette(theme: CustomTheme): ResolvedPalette {
  const c = theme.colors as unknown as Record<string, string | undefined>;
  const pick = (key: string): RGBA | null => {
    const v = c[key];
    return typeof v === 'string' ? parseColor(v) : null;
  };
  const background = pick('background')!;
  const surface = pick('surface')!;
  const text = pick('text')!;
  const accent = pick('accent')!;
  const light = theme.appearance === 'light';

  const backgroundDeep = pick('backgroundDeep') ?? mixRgba(background, BLACK, light ? 0.05 : 0.35);
  const backgroundElevated = pick('backgroundElevated') ?? mixRgba(background, light ? WHITE : text, light ? 0.75 : 0.06);
  const surfaceElevated = pick('surfaceElevated') ?? mixRgba(surface, light ? WHITE : text, light ? 0.6 : 0.06);
  const surfaceFloating = pick('surfaceFloating') ?? { ...surfaceElevated, a: light ? 0.94 : 0.86 };
  const textStrong = pick('textStrong') ?? mixRgba(text, light ? BLACK : WHITE, light ? 0.35 : 0.5);
  const textSecondary = pick('textSecondary') ?? mixRgba(text, background, light ? 0.25 : 0.36);
  const textMuted = pick('textMuted') ?? mixRgba(text, background, light ? 0.42 : 0.6);
  const accentAlt = pick('accentAlt') ?? mixRgba(accent, light ? BLACK : WHITE, light ? 0.18 : 0.2);
  const accentThird = pick('accentThird') ?? mixRgba(accent, light ? BLACK : WHITE, light ? 0.32 : 0.4);
  const accentInk = pick('accentInk') ?? contrastInk(accent);
  const line = pick('line') ?? { ...text, a: light ? 0.1 : 0.07 };
  const lineStrong = pick('lineStrong') ?? { ...text, a: light ? 0.18 : 0.13 };
  const danger = pick('danger') ?? parseColor(light ? '#dc2626' : '#f87171')!;
  const warm = pick('warm') ?? parseColor(light ? '#b45309' : '#e9b872')!;

  return {
    background,
    backgroundDeep,
    backgroundElevated,
    surface,
    surfaceElevated,
    surfaceFloating,
    text,
    textStrong,
    textSecondary,
    textMuted,
    accent,
    accentAlt,
    accentThird,
    accentInk,
    line,
    lineStrong,
    danger,
    warm,
  };
}

function buildCustomCssVars(theme: CustomTheme, p: ResolvedPalette): Record<string, string> {
  const light = theme.appearance === 'light';
  const inkRgb = rgbOf(p.text);
  const surfaceRgb = rgbOf(p.surface);
  const accentRgb = rgbOf(p.accent);

  const vars: Record<string, string> = {
    '--bg-primary': cssOf(p.background),
    '--bg-deep': cssOf(p.backgroundDeep),
    '--bg-elevated': cssOf(p.backgroundElevated),
    '--surface-primary': cssOf(p.surface),
    '--surface-elevated': cssOf(p.surfaceElevated),
    '--surface-floating': cssOf(p.surfaceFloating),
    '--text-primary': cssOf(p.text),
    '--text-strong': cssOf(p.textStrong),
    '--text-secondary': cssOf(p.textSecondary),
    '--text-muted': cssOf(p.textMuted),
    '--ink-rgb': inkRgb,
    '--canvas-rgb': rgbOf(p.background),
    '--accent-cyan': cssOf(p.accent),
    '--accent-teal': cssOf(p.accent),
    '--accent-green': cssOf(p.accent),
    '--accent-violet': cssOf(p.accentAlt),
    '--accent-pink': cssOf(p.accentThird),
    '--accent-warm': cssOf(p.warm),
    '--accent-rgb': accentRgb,
    '--accent-vivid': cssOf(p.accent),
    '--accent-pop-rgb': accentRgb,
    '--accent-ink': cssOf(p.accentInk),
    '--accent-glow': rgbaOf(p.accent, light ? 0.34 : 0.22),
    '--accent-soft': rgbaOf(p.accent, light ? 0.2 : 0.12),
    '--line': cssOf(p.line),
    '--line-strong': cssOf(p.lineStrong),
    '--glass-subtle': light ? 'rgba(255, 255, 255, 0.62)' : rgbaOf(p.text, 0.025),
    '--glass-standard': light ? 'rgba(255, 255, 255, 0.82)' : rgbaOf(p.text, 0.045),
    '--glass-strong': light ? 'rgba(255, 255, 255, 0.93)' : rgbaOf(p.text, 0.08),
    '--glass-floating': cssOf(p.surfaceFloating),
    '--glass-border': cssOf(p.line),
    '--glass-border-strong': cssOf(p.lineStrong),
    '--glass-highlight': light ? 'rgba(255, 255, 255, 0.95)' : rgbaOf(p.text, 0.07),
    '--hover-overlay': rgbaOf(p.text, 0.05),
    '--active-overlay': rgbaOf(p.text, light ? 0.09 : 0.08),
    '--focus-ring': `0 0 0 2px ${rgbaOf(p.accent, 0.45)}`,
    '--danger-text': cssOf(p.danger),
    '--warm-text': cssOf(p.warm),
    '--titlebar-bg': rgbaOf(light ? p.surfaceElevated : p.backgroundDeep, light ? 0.88 : 0.86),
    '--menu-bg': rgbaOf(p.surfaceElevated, light ? 0.96 : 0.97),
    '--shadow-card': light ? '0 8px 24px rgba(0, 0, 0, 0.10)' : '0 10px 30px rgba(0, 0, 0, 0.35)',
    '--shadow-lift': light ? '0 18px 40px rgba(0, 0, 0, 0.18)' : '0 22px 48px rgba(0, 0, 0, 0.55)',

    // Internal helpers consumed by styles/custom-theme.css for the few
    // hard-coded surfaces that cannot read the standard tokens directly.
    '--custom-surface-rgb': surfaceRgb,
    '--custom-surface-elevated-rgb': rgbOf(p.surfaceElevated),
    '--custom-sidebar-bg': `linear-gradient(180deg, rgba(${inkRgb}, 0.025), rgba(${inkRgb}, 0.008)), rgba(${rgbOf(light ? p.surface : p.background)}, ${light ? 0.8 : 0.72})`,
    '--custom-dock-bg': rgbaOf(p.surface, light ? 0.92 : 0.88),
    '--custom-hero-bg': cssOf(p.backgroundElevated),
    '--custom-scrim-rgb': rgbOf(p.backgroundDeep),
    '--custom-placeholder': cssOf(p.surfaceElevated),
    '--custom-option-bg': cssOf(p.surfaceElevated),
    '--custom-offline-bg': rgbaOf(p.surfaceElevated, 0.94),
    '--custom-sheet-bg': `linear-gradient(180deg, ${rgbaOf(p.surfaceElevated, 0.99)} 0%, ${rgbaOf(p.background, 0.99)} 100%)`,
    '--custom-art-bg': cssOf(p.surfaceElevated),

    // Android glass/material hooks (harmless on desktop).
    '--fq-material': rgbaOf(p.surfaceElevated, light ? 0.76 : 0.72),
    '--fq-material-thick': rgbaOf(p.surfaceElevated, light ? 0.92 : 0.88),
    '--fq-separator': cssOf(p.lineStrong),
    '--fq-fill': rgbaOf(p.text, light ? 0.06 : 0.08),
    '--fq-fill-strong': rgbaOf(p.text, light ? 0.11 : 0.14),
  };

  if (theme.fonts?.sans) {
    vars['--font-sans'] = theme.fonts.sans;
    if (!theme.fonts.display) vars['--font-display'] = theme.fonts.sans;
  }
  if (theme.fonts?.display) vars['--font-display'] = theme.fonts.display;
  if (theme.fonts?.serif) vars['--font-serif'] = theme.fonts.serif;
  if (theme.fonts?.mono) vars['--font-mono'] = theme.fonts.mono;
  if (theme.fonts?.scale !== undefined) vars['--font-scale'] = String(theme.fonts.scale);
  if (theme.fonts?.headingWeight !== undefined) vars['--heading-weight'] = String(theme.fonts.headingWeight);
  if (theme.fonts?.letterSpacing) vars['--heading-tracking'] = theme.fonts.letterSpacing;

  if (theme.atmosphere?.glassBlur) vars['--glass-blur'] = theme.atmosphere.glassBlur;

  const iconStyle = theme.icons?.style || 'default';
  const iconShape = theme.icons?.shape || 'rounded';
  vars['--icon-stroke'] = iconStyle === 'soft' ? '1.5' : iconStyle === 'bold' ? '2.35' : '1.9';
  vars['--icon-fill-opacity'] = iconStyle === 'duotone' ? '0.24' : '0';
  vars['--icon-btn-radius'] = iconShape === 'pill' ? '9999px' : iconShape === 'sharp' ? '5px' : '11px';
  if (theme.icons?.tint) vars['--icon-accent'] = theme.icons.tint;

  if (theme.radius) {
    if (theme.radius.sm) vars['--radius-sm'] = theme.radius.sm;
    if (theme.radius.md) vars['--radius-md'] = theme.radius.md;
    if (theme.radius.lg) vars['--radius-lg'] = theme.radius.lg;
    if (theme.radius.xl) vars['--radius-xl'] = theme.radius.xl;
    if (theme.radius.card) vars['--radius-card'] = theme.radius.card;
    if (theme.radius.pill) vars['--radius-pill'] = theme.radius.pill;
  }

  if (theme.tokens) {
    for (const [key, value] of Object.entries(theme.tokens)) {
      const kind = TOKEN_ALLOWLIST[key];
      if (!kind) continue;
      try {
        vars[key] = normalizeTokenValue(kind, value, key);
      } catch {}
    }
  }

  return vars;
}

let appliedCustomProps: string[] = [];

function clearCustomProps(root: HTMLElement) {
  for (const prop of appliedCustomProps) root.style.removeProperty(prop);
  appliedCustomProps = [];
  root.removeAttribute('data-custom-theme');
  root.removeAttribute('data-custom-appearance');
  root.removeAttribute('data-icon-style');
  root.removeAttribute('data-icon-shape');
  root.removeAttribute('data-icon-pack');
  root.removeAttribute('data-active-pip');
  root.removeAttribute('data-ambient');
}

function customToPreset(theme: CustomTheme): ThemePreset {
  const palette = resolveCustomPalette(theme);
  return {
    id: theme.id,
    name: theme.name,
    accent: cssOf(palette.accent),
    rgb: rgbOf(palette.accent),
    ink: cssOf(palette.accentInk),
  };
}

function applyCustomTheme(theme: CustomTheme, root: HTMLElement) {
  const palette = resolveCustomPalette(theme);
  const vars = buildCustomCssVars(theme, palette);
  clearCustomProps(root);
  for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);
  appliedCustomProps = Object.keys(vars);

  root.setAttribute('data-custom-theme', 'true');
  root.setAttribute('data-custom-appearance', theme.appearance);
  root.setAttribute('data-icon-style', theme.icons?.style || 'default');
  root.setAttribute('data-icon-shape', theme.icons?.shape || 'rounded');
  root.setAttribute('data-icon-pack', theme.icons?.navPack || 'default');
  root.setAttribute('data-active-pip', theme.icons?.activePip || 'bar');
  root.setAttribute('data-ambient', theme.atmosphere?.ambient === false ? 'off' : 'on');
  root.setAttribute('data-accent', theme.id);
  root.setAttribute('data-mode', 'custom');
  root.style.colorScheme = theme.appearance;
  root.style.background = cssOf(palette.background);

  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', cssOf(palette.background));
  } catch {}

  try {
    void (window as any).electronAPI?.setColorMode?.(theme.appearance);
  } catch {}
}

export function getActiveCustomTheme(): CustomTheme | null {
  const id = getThemeId();
  return id.startsWith(CUSTOM_THEME_PREFIX) ? getCustomTheme(id) : null;
}

export function getThemePreset(id: string): ThemePreset {
  const builtin = THEME_PRESETS.find(t => t.id === id);
  if (builtin) return builtin;
  if (id.startsWith(CUSTOM_THEME_PREFIX)) {
    const custom = readCustomThemes().find(t => t.id === id);
    if (custom) return customToPreset(custom);
  }
  return (
    THEME_PRESETS.find(t => t.id === DEFAULT_THEME_ID) ||
    THEME_PRESETS[0]
  );
}

export function getThemeId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      if (THEME_PRESETS.some(t => t.id === saved)) return saved;
      if (saved.startsWith(CUSTOM_THEME_PREFIX) && readCustomThemes().some(t => t.id === saved)) return saved;
    }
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

/** Apply a preset (built-in or custom) to the live document. Safe to call before React mounts. */
export function applyTheme(id: string) {
  const root = document.documentElement;
  const custom = id.startsWith(CUSTOM_THEME_PREFIX) ? readCustomThemes().find(t => t.id === id) : undefined;
  if (custom) {
    const preset = customToPreset(custom);
    applyCustomTheme(custom, root);
    try {
      localStorage.setItem(STORAGE_KEY, custom.id);
    } catch {}
    persistNativePref('accentTheme', custom.id);
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: preset }));
    return;
  }

  clearCustomProps(root);
  const preset = getThemePreset(id);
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
  root.style.background = mode === 'light' ? '#f4f5f8' : '';
  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'light' ? '#f4f5f8' : '#07070a');
  } catch {}

  try {
    localStorage.setItem(STORAGE_KEY, preset.id);
  } catch {}
  persistNativePref('accentTheme', preset.id);

  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: preset }));
}

export function setColorMode(mode: ColorMode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {}
  persistNativePref('colorMode', mode);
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

function seedBuiltinCustomThemes() {
  try {
    const raw = localStorage.getItem(SEEDED_CUSTOM_THEMES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const seeded: string[] = Array.isArray(parsed) ? parsed : [];
    const existing = readCustomThemes();
    const merged = [...existing];
    let changed = false;

    for (const src of BUILTIN_CUSTOM_SOURCES) {
      const theme = normalizeThemeSource(src);
      const existingIdx = merged.findIndex(t => t.id === theme.id);
      const alreadySeeded = seeded.includes(src.id);
      if (!alreadySeeded && existingIdx === -1) {
        merged.push(theme);
        seeded.push(src.id);
        changed = true;
      } else if (existingIdx !== -1) {
        // Upgrade untouched built-in seeds when their default definition evolves cleanly.
        const current = merged[existingIdx];
        const isOldDoomsday =
          current.id === DOOMSDAY_THEME_ID &&
          current.author === 'FreQ' &&
          current.colors?.accent === '#ff5e36';
        if (current.author === 'FreQ' && ((!current.effects && !current.decor && !current.icons) || isOldDoomsday)) {
          merged[existingIdx] = theme;
          changed = true;
        }
        if (!alreadySeeded) {
          seeded.push(src.id);
          changed = true;
        }
      } else if (!alreadySeeded) {
        seeded.push(src.id);
        changed = true;
      }
    }
    if (changed) {
      writeCustomThemes(merged);
      localStorage.setItem(SEEDED_CUSTOM_THEMES_KEY, JSON.stringify(seeded));
    }

    if (!localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, CHERRY_BLOSSOM_THEME_ID);
      persistNativePref('accentTheme', CHERRY_BLOSSOM_THEME_ID);
    }
  } catch {}
}

/** Restore the saved theme on startup and follow OS changes while in auto. */
export function initTheme() {
  seedBuiltinCustomThemes();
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

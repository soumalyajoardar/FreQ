import type {
  CustomActivePip,
  CustomBrandBadge,
  CustomIconShape,
  CustomIconStyle,
  CustomLikedIcon,
  CustomNavIconPack,
  CustomTheme,
  CustomThemeAtmosphere,
  CustomThemeDecor,
  CustomThemeDecorType,
  CustomThemeEffectPreset,
  CustomThemeEffects,
  CustomThemeIcons,
  CustomThemeSource,
} from './theme';

export const EFFECT_PRESET_OPTIONS: ReadonlyArray<{
  id: CustomThemeEffectPreset;
  label: string;
  hint: string;
}> = [
  { id: 'none', label: 'None', hint: 'Clean canvas' },
  { id: 'sakura', label: 'Cherry Blossoms', hint: 'Drifting petals & flowers' },
  { id: 'flowers', label: 'Botanical Blooms', hint: 'Multicolor garden blossoms' },
  { id: 'leaves', label: 'Autumn Leaves', hint: 'Drifting woodland foliage' },
  { id: 'snow', label: 'Snowfall', hint: 'Soft crystalline snowflakes' },
  { id: 'stars', label: 'Starfield', hint: 'Twinkling night stars' },
  { id: 'hearts', label: 'Floating Hearts', hint: 'Soft rising hearts' },
  { id: 'confetti', label: 'Confetti', hint: 'Celebration ribbons' },
  { id: 'doomsday', label: 'Doomsday Embers', hint: 'Rising ash & cinders' },
  { id: 'notes', label: 'Music Notes', hint: 'Floating eighth notes' },
];

export const DECOR_TYPE_OPTIONS: ReadonlyArray<{
  id: CustomThemeDecorType;
  label: string;
  hint: string;
}> = [
  { id: 'none', label: 'None', hint: 'No corner artwork' },
  { id: 'sakura', label: 'Sakura Branches', hint: 'Cherry blossom corners' },
  { id: 'roses', label: 'Rose Clusters', hint: 'Lush petal & leaf blooms' },
  { id: 'leaves', label: 'Botanical Vines', hint: 'Corner leaf garlands' },
  { id: 'stars', label: 'Celestial Corners', hint: 'Twinkling constellation stars' },
  { id: 'embers', label: 'Ember Wisps', hint: 'Smouldering hazard glow' },
];

export interface FontPreset {
  id: string;
  label: string;
  sans: string;
  display: string;
  serif: string;
  mono: string;
  sample: string;
}

/**
 * Offline / CSP-safe font presets compatible with `font-src 'self' data:` and standard Windows fonts.
 */
export const FONT_PRESETS: ReadonlyArray<FontPreset> = [
  {
    id: 'modern-editorial',
    label: 'Editorial Serif',
    sans: '"Inter Variable", "Segoe UI", sans-serif',
    display: '"Instrument Serif", Georgia, serif',
    serif: '"Instrument Serif", Georgia, serif',
    mono: '"Cascadia Mono", Consolas, monospace',
    sample: 'Aa Bb  •  Instrument Serif',
  },
  {
    id: 'modern-clean',
    label: 'Modern Clean',
    sans: '"Inter Variable", "Segoe UI", sans-serif',
    display: '"Inter Variable", "Segoe UI", sans-serif',
    serif: '"Instrument Serif", Georgia, serif',
    mono: '"Cascadia Mono", Consolas, monospace',
    sample: 'Aa Bb  •  Inter Variable',
  },
  {
    id: 'handwritten-script',
    label: 'Soft Script',
    sans: '"Segoe UI", "Inter Variable", sans-serif',
    display: '"Segoe Print", "Gabriola", "Instrument Serif", cursive',
    serif: '"Gabriola", "Segoe Print", Georgia, serif',
    mono: '"Cascadia Mono", Consolas, monospace',
    sample: 'Aa Bb  •  Segoe Print',
  },
  {
    id: 'classic-book',
    label: 'Classic Book',
    sans: '"Palatino Linotype", Georgia, serif',
    display: '"Palatino Linotype", "Book Antiqua", Georgia, serif',
    serif: '"Palatino Linotype", Georgia, serif',
    mono: 'Consolas, monospace',
    sample: 'Aa Bb  •  Palatino',
  },
  {
    id: 'rounded-humanist',
    label: 'Humanist Warm',
    sans: '"Trebuchet MS", "Segoe UI", sans-serif',
    display: '"Trebuchet MS", "Segoe UI", sans-serif',
    serif: 'Georgia, serif',
    mono: '"Cascadia Mono", Consolas, monospace',
    sample: 'Aa Bb  •  Trebuchet MS',
  },
  {
    id: 'terminal-mono',
    label: 'Brutalist Mono',
    sans: '"Cascadia Mono", Consolas, monospace',
    display: '"Cascadia Mono", Consolas, monospace',
    serif: 'Consolas, monospace',
    mono: '"Cascadia Mono", Consolas, monospace',
    sample: 'Aa Bb  •  Cascadia Mono',
  },
];

export const ICON_STYLE_OPTIONS: ReadonlyArray<{
  id: CustomIconStyle;
  label: string;
}> = [
  { id: 'default', label: 'Balanced' },
  { id: 'soft', label: 'Fine Stroke' },
  { id: 'bold', label: 'Bold Stroke' },
  { id: 'duotone', label: 'Duotone Fill' },
];

export const ICON_SHAPE_OPTIONS: ReadonlyArray<{
  id: CustomIconShape;
  label: string;
}> = [
  { id: 'rounded', label: 'Rounded' },
  { id: 'pill', label: 'Pill / Circle' },
  { id: 'sharp', label: 'Sharp' },
];

export const NAV_PACK_OPTIONS: ReadonlyArray<{
  id: CustomNavIconPack;
  label: string;
  hint: string;
}> = [
  { id: 'default', label: 'Classic', hint: 'Standard FreQ icons' },
  { id: 'floral', label: 'Floral Garden', hint: 'Petals, stars & sparkles' },
  { id: 'celestial', label: 'Celestial', hint: 'Moons, compasses & stars' },
  { id: 'minimal', label: 'Editorial Minimal', hint: 'Circles, bookmarks & frames' },
  { id: 'hazard', label: 'Hazard / Flame', hint: 'Flames, bolts & telemetry' },
  { id: 'armor', label: 'Doom Armor', hint: 'Shields, hexagons & reactor' },
  { id: 'minecraft', label: 'Voxel Craft', hint: 'Blocks, pickaxe & music disc' },
];

export const BRAND_BADGE_OPTIONS: ReadonlyArray<{
  id: CustomBrandBadge;
  label: string;
}> = [
  { id: 'freq', label: 'FreQ Mark' },
  { id: 'flower', label: 'Blossom' },
  { id: 'cherry', label: 'Cherry' },
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
  { id: 'flame', label: 'Flame' },
  { id: 'sparkles', label: 'Sparkles' },
  { id: 'gem', label: 'Gem' },
  { id: 'doom', label: 'Doom Mask' },
  { id: 'creeper', label: 'Creeper Pixel' },
  { id: 'custom', label: 'Uploaded Icon' },
];

export const LIKED_ICON_OPTIONS: ReadonlyArray<{
  id: CustomLikedIcon;
  label: string;
}> = [
  { id: 'heart', label: 'Heart' },
  { id: 'flower', label: 'Flower' },
  { id: 'cherry', label: 'Cherry' },
  { id: 'star', label: 'Star' },
  { id: 'flame', label: 'Flame' },
  { id: 'music', label: 'Music' },
  { id: 'sparkles', label: 'Sparkles' },
  { id: 'gem', label: 'Gem' },
];

export const ACTIVE_PIP_OPTIONS: ReadonlyArray<{
  id: CustomActivePip;
  label: string;
}> = [
  { id: 'bar', label: 'Glow Bar' },
  { id: 'flower', label: 'Blossom' },
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
  { id: 'spark', label: 'Spark' },
  { id: 'diamond', label: 'Diamond' },
];

const EFFECT_PRESET_SET = new Set<string>(EFFECT_PRESET_OPTIONS.map((o) => o.id));
const DECOR_TYPE_SET = new Set<string>(DECOR_TYPE_OPTIONS.map((o) => o.id));
const ICON_STYLE_SET = new Set<string>(ICON_STYLE_OPTIONS.map((o) => o.id));
const ICON_SHAPE_SET = new Set<string>(ICON_SHAPE_OPTIONS.map((o) => o.id));
const NAV_PACK_SET = new Set<string>(NAV_PACK_OPTIONS.map((o) => o.id));
const BRAND_BADGE_SET = new Set<string>(BRAND_BADGE_OPTIONS.map((o) => o.id));
const LIKED_ICON_SET = new Set<string>(LIKED_ICON_OPTIONS.map((o) => o.id));
const ACTIVE_PIP_SET = new Set<string>(ACTIVE_PIP_OPTIONS.map((o) => o.id));

const RASTER_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_RASTER_DATA_URL_LEN = 96_000;
const TRACKING_RE = /^-?\d+(?:\.\d+)?(px|em|rem)$/i;
const BLUR_LENGTH_RE = /^\d+(?:\.\d+)?px$/i;

function assertRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object`);
  }
  return value as Record<string, unknown>;
}

function clampNum(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`);
  }
  return Math.min(max, Math.max(min, Math.round(value * 1000) / 1000));
}

function pickEnum<T extends string>(value: unknown, allowed: Set<string>, label: string): T {
  if (typeof value !== 'string' || !allowed.has(value)) {
    throw new Error(`${label} must be one of: ${Array.from(allowed).join(', ')}`);
  }
  return value as T;
}

export function validateSafeRasterDataUrl(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${label} must be a data URL string`);
  }
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_RASTER_DATA_URL_LEN) {
    throw new Error(`${label} exceeds ${MAX_RASTER_DATA_URL_LEN} characters; resize image before embedding`);
  }
  if (!RASTER_DATA_URL_RE.test(trimmed)) {
    throw new Error(`${label} must be a safe base64 png, jpg, webp, or gif data URL (SVG and URLs are not allowed)`);
  }
  return trimmed;
}

export function normalizeEffectsSection(
  raw: unknown,
  normalizeColor: (value: unknown, label: string, allowAlpha: boolean) => string
): CustomThemeEffects | undefined {
  if (raw === undefined) return undefined;
  const obj = assertRecord(raw, '"effects"');
  const out: CustomThemeEffects = {};
  if (obj.preset !== undefined) {
    out.preset = pickEnum<CustomThemeEffectPreset>(obj.preset, EFFECT_PRESET_SET, '"effects.preset"');
  }
  if (obj.colors !== undefined) {
    if (!Array.isArray(obj.colors)) {
      throw new Error('"effects.colors" must be an array of color strings');
    }
    if (obj.colors.length > 6) {
      throw new Error('"effects.colors" may contain at most 6 colors');
    }
    const cleaned: string[] = [];
    for (let i = 0; i < obj.colors.length; i++) {
      cleaned.push(normalizeColor(obj.colors[i], `"effects.colors[${i}]"`, true));
    }
    out.colors = cleaned;
  }
  if (obj.density !== undefined) {
    out.density = clampNum(obj.density, 0.25, 2.0, '"effects.density"');
  }
  if (obj.speed !== undefined) {
    out.speed = clampNum(obj.speed, 0.3, 2.0, '"effects.speed"');
  }
  return Object.keys(out).length ? out : undefined;
}

export function normalizeDecorSection(
  raw: unknown,
  normalizeColor: (value: unknown, label: string, allowAlpha: boolean) => string
): CustomThemeDecor | undefined {
  if (raw === undefined) return undefined;
  const obj = assertRecord(raw, '"decor"');
  const out: CustomThemeDecor = {};
  if (obj.type !== undefined) {
    out.type = pickEnum<CustomThemeDecorType>(obj.type, DECOR_TYPE_SET, '"decor.type"');
  }
  if (obj.petalColor !== undefined) {
    out.petalColor = normalizeColor(obj.petalColor, '"decor.petalColor"', true);
  }
  if (obj.accentColor !== undefined) {
    out.accentColor = normalizeColor(obj.accentColor, '"decor.accentColor"', true);
  }
  if (obj.branchColor !== undefined) {
    out.branchColor = normalizeColor(obj.branchColor, '"decor.branchColor"', true);
  }
  if (obj.opacity !== undefined) {
    out.opacity = clampNum(obj.opacity, 0.15, 1.0, '"decor.opacity"');
  }
  return Object.keys(out).length ? out : undefined;
}

export function normalizeIconsSection(
  raw: unknown,
  normalizeColor: (value: unknown, label: string, allowAlpha: boolean) => string
): CustomThemeIcons | undefined {
  if (raw === undefined) return undefined;
  const obj = assertRecord(raw, '"icons"');
  const out: CustomThemeIcons = {};
  if (obj.style !== undefined) {
    out.style = pickEnum<CustomIconStyle>(obj.style, ICON_STYLE_SET, '"icons.style"');
  }
  if (obj.shape !== undefined) {
    out.shape = pickEnum<CustomIconShape>(obj.shape, ICON_SHAPE_SET, '"icons.shape"');
  }
  if (obj.navPack !== undefined) {
    out.navPack = pickEnum<CustomNavIconPack>(obj.navPack, NAV_PACK_SET, '"icons.navPack"');
  }
  if (obj.brandBadge !== undefined) {
    out.brandBadge = pickEnum<CustomBrandBadge>(obj.brandBadge, BRAND_BADGE_SET, '"icons.brandBadge"');
  }
  if (obj.likedIcon !== undefined) {
    out.likedIcon = pickEnum<CustomLikedIcon>(obj.likedIcon, LIKED_ICON_SET, '"icons.likedIcon"');
  }
  if (obj.activePip !== undefined) {
    out.activePip = pickEnum<CustomActivePip>(obj.activePip, ACTIVE_PIP_SET, '"icons.activePip"');
  }
  if (obj.tint !== undefined) {
    out.tint = normalizeColor(obj.tint, '"icons.tint"', true);
  }
  if (obj.customBrandImage !== undefined) {
    const img = validateSafeRasterDataUrl(obj.customBrandImage, '"icons.customBrandImage"');
    if (img) out.customBrandImage = img;
  }
  return Object.keys(out).length ? out : undefined;
}

export function normalizeAtmosphereSection(raw: unknown): CustomThemeAtmosphere | undefined {
  if (raw === undefined) return undefined;
  const obj = assertRecord(raw, '"atmosphere"');
  const out: CustomThemeAtmosphere = {};
  if (obj.glassBlur !== undefined) {
    if (typeof obj.glassBlur !== 'string') {
      throw new Error('"atmosphere.glassBlur" must be a px length like "22px"');
    }
    const trimmed = obj.glassBlur.trim();
    if (!BLUR_LENGTH_RE.test(trimmed)) {
      throw new Error('"atmosphere.glassBlur" must be a valid px length like "22px"');
    }
    const numeric = parseFloat(trimmed);
    if (numeric < 0 || numeric > 44) {
      throw new Error('"atmosphere.glassBlur" must be between 0px and 44px');
    }
    out.glassBlur = `${numeric}px`;
  }
  if (obj.ambient !== undefined) {
    if (typeof obj.ambient !== 'boolean') {
      throw new Error('"atmosphere.ambient" must be true or false');
    }
    out.ambient = obj.ambient;
  }
  return Object.keys(out).length ? out : undefined;
}

export function normalizeExtraFonts(
  obj: Record<string, unknown>,
  normalizeFontStack: (value: unknown, label: string) => string
): {
  mono?: string;
  scale?: number;
  headingWeight?: number;
  letterSpacing?: string;
} {
  const out: {
    mono?: string;
    scale?: number;
    headingWeight?: number;
    letterSpacing?: string;
  } = {};
  if (obj.mono !== undefined) {
    out.mono = normalizeFontStack(obj.mono, '"fonts.mono"');
  }
  if (obj.scale !== undefined) {
    out.scale = clampNum(obj.scale, 0.88, 1.16, '"fonts.scale"');
  }
  if (obj.headingWeight !== undefined) {
    out.headingWeight = Math.round(clampNum(obj.headingWeight, 400, 900, '"fonts.headingWeight"') / 50) * 50;
  }
  if (obj.letterSpacing !== undefined) {
    if (typeof obj.letterSpacing !== 'string' || !TRACKING_RE.test(obj.letterSpacing.trim())) {
      throw new Error('"fonts.letterSpacing" must be a CSS length like "-0.02em" or "0.02em"');
    }
    out.letterSpacing = obj.letterSpacing.trim();
  }
  return out;
}

/** Parses #rgb / #rrggbb / rgb(...) / rgba(...) into [r, g, b] for contrast checking. */
export function parseCssRgb(color: string): [number, number, number] | null {
  const s = color.trim();
  if (s.startsWith('#')) {
    let hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex.slice(0, 3).split('').map((c) => c + c).join('');
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r, g, b];
      }
    }
    return null;
  }
  const m = s.match(/^rgba?\(\s*([0-9.]+)[,\s]+([0-9.]+)[,\s]+([0-9.]+)/i);
  if (!m) return null;
  return [
    Math.min(255, Math.max(0, Math.round(Number(m[1])))),
    Math.min(255, Math.max(0, Math.round(Number(m[2])))),
    Math.min(255, Math.max(0, Math.round(Number(m[3])))),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const lin = rgb.map((v) => {
    const srgb = v / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function computeContrastRatio(fg: string, bg: string): number | null {
  const a = parseCssRgb(fg);
  const b = parseCssRgb(bg);
  if (!a || !b) return null;
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export function themeToSource(theme: CustomTheme): CustomThemeSource {
  const hasV2 =
    theme.version === 2 ||
    !!theme.effects ||
    !!theme.decor ||
    !!theme.icons ||
    !!theme.atmosphere ||
    theme.fonts?.mono !== undefined ||
    theme.fonts?.scale !== undefined ||
    theme.fonts?.headingWeight !== undefined ||
    theme.fonts?.letterSpacing !== undefined;

  const src: CustomThemeSource = {
    format: 'freq-theme',
    version: hasV2 ? 2 : 1,
    id: theme.slug,
    name: theme.name,
    ...(theme.author ? { author: theme.author } : {}),
    ...(theme.description ? { description: theme.description } : {}),
    appearance: theme.appearance,
    colors: { ...theme.colors },
  };
  if (theme.fonts && Object.keys(theme.fonts).length) src.fonts = { ...theme.fonts };
  if (theme.radius && Object.keys(theme.radius).length) src.radius = { ...theme.radius };
  if (theme.effects && Object.keys(theme.effects).length) src.effects = { ...theme.effects };
  if (theme.decor && Object.keys(theme.decor).length) src.decor = { ...theme.decor };
  if (theme.icons && Object.keys(theme.icons).length) src.icons = { ...theme.icons };
  if (theme.atmosphere && Object.keys(theme.atmosphere).length) src.atmosphere = { ...theme.atmosphere };
  if (theme.tokens && Object.keys(theme.tokens).length) src.tokens = { ...theme.tokens };
  return src;
}

export function themeToJson(theme: CustomTheme): string {
  return JSON.stringify(themeToSource(theme), null, 2);
}

/** Resize & encode a user-chosen raster image (PNG/JPG/WebP) to a crisp CSP-safe PNG/WebP data URL. */
export async function resizeImageToThemeIcon(file: File, maxDim = 96): Promise<string> {
  if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
    throw new Error('Choose a PNG, JPG, WebP, or GIF icon image');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image'));
      el.src = objectUrl;
    });
    const ratio = Math.min(maxDim / Math.max(1, img.width), maxDim / Math.max(1, img.height), 1);
    const w = Math.max(16, Math.round(img.width * ratio));
    const h = Math.max(16, Math.round(img.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    let dataUrl = canvas.toDataURL('image/webp', 0.88);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > MAX_RASTER_DATA_URL_LEN) {
      dataUrl = canvas.toDataURL('image/png');
    }
    return validateSafeRasterDataUrl(dataUrl, 'Uploaded icon');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const STARTER_THEME_V2_JSON = JSON.stringify(
  {
    format: 'freq-theme',
    version: 2,
    id: 'meadow-bloom',
    name: 'Meadow Bloom',
    author: 'You',
    description: 'Custom FreQ v2 theme with botanical flowers, bespoke typography, and floral icons.',
    appearance: 'light',
    colors: {
      background: '#fbf7f4',
      backgroundDeep: '#f2e7df',
      backgroundElevated: '#fffaf7',
      surface: '#fffcfb',
      surfaceElevated: '#ffffff',
      surfaceFloating: 'rgba(255, 250, 247, 0.94)',
      text: '#24191b',
      textStrong: '#140c0e',
      textSecondary: '#594246',
      textMuted: '#785e63',
      accent: '#b43e6c',
      accentAlt: '#8b2f55',
      accentThird: '#db5c8d',
      accentInk: '#ffffff',
      line: 'rgba(92, 42, 58, 0.11)',
      lineStrong: 'rgba(92, 42, 58, 0.2)',
      danger: '#be123c',
      warm: '#a14807',
    },
    fonts: {
      sans: '"Inter Variable", "Segoe UI", sans-serif',
      display: '"Instrument Serif", Georgia, serif',
      serif: '"Instrument Serif", Georgia, serif',
      scale: 1,
      headingWeight: 700,
      letterSpacing: '-0.025em',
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
      preset: 'flowers',
      colors: ['#f472b6', '#fb7185', '#facc15', '#c084fc'],
      density: 1,
      speed: 0.95,
    },
    decor: {
      type: 'roses',
      petalColor: '#f43f5e',
      accentColor: '#fde047',
      branchColor: '#15803d',
      opacity: 0.9,
    },
    icons: {
      style: 'duotone',
      shape: 'pill',
      navPack: 'floral',
      brandBadge: 'flower',
      likedIcon: 'flower',
      activePip: 'flower',
    },
    atmosphere: {
      glassBlur: '20px',
      ambient: true,
    },
  },
  null,
  2
);

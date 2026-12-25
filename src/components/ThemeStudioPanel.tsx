import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Flower2,
  ImagePlus,
  Palette,
  RotateCcw,
  Sparkles,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import {
  ACTIVE_PIP_OPTIONS,
  BRAND_BADGE_OPTIONS,
  CustomBrandBadge,
  CustomIconShape,
  CustomIconStyle,
  CustomLikedIcon,
  CustomNavIconPack,
  CustomTheme,
  CustomThemeAppearance,
  CustomThemeDecorType,
  CustomThemeEffectPreset,
  CustomThemeSource,
  DECOR_TYPE_OPTIONS,
  EFFECT_PRESET_OPTIONS,
  FONT_PRESETS,
  ICON_SHAPE_OPTIONS,
  ICON_STYLE_OPTIONS,
  LIKED_ICON_OPTIONS,
  NAV_PACK_OPTIONS,
  computeContrastRatio,
  parseCustomThemeFile,
  resizeImageToThemeIcon,
  themeToSource,
} from '../services/theme';

type StudioTab = 'colors' | 'flowers' | 'fonts' | 'icons';

interface ThemeStudioPanelProps {
  initialTheme?: CustomTheme | null;
  onSave: (theme: CustomTheme) => void;
  onClose: () => void;
}

const RADIUS_PRESETS = [
  { id: 'sharp', label: 'Sharp', sm: '6px', md: '8px', lg: '12px', xl: '14px', card: '14px' },
  { id: 'classic', label: 'Classic', sm: '8px', md: '12px', lg: '16px', xl: '20px', card: '18px' },
  { id: 'soft', label: 'Soft Pill', sm: '10px', md: '14px', lg: '20px', xl: '26px', card: '22px' },
  { id: 'bubble', label: 'Bubble', sm: '14px', md: '18px', lg: '24px', xl: '30px', card: '26px' },
] as const;

const TRACKING_OPTIONS = [
  { label: 'Tight', value: '-0.04em' },
  { label: 'Balanced', value: '-0.015em' },
  { label: 'Airy', value: '0.02em' },
] as const;

function createBlankDraft(appearance: CustomThemeAppearance = 'dark'): CustomThemeSource {
  const light = appearance === 'light';
  return {
    format: 'freq-theme',
    version: 2,
    id: `custom-${Math.random().toString(36).slice(2, 7)}`,
    name: 'My Custom Theme',
    author: 'You',
    description: 'Custom FreQ v2 theme created in Theme Studio.',
    appearance,
    colors: light
      ? {
          background: '#fbf5f8',
          surface: '#ffffff',
          text: '#24141d',
          accent: '#c01863',
          accentInk: '#ffffff',
        }
      : {
          background: '#100c14',
          surface: '#191420',
          text: '#f5effa',
          accent: '#c084fc',
          accentInk: '#160726',
        },
    fonts: {
      sans: '"Inter Variable", "Segoe UI", sans-serif',
      display: '"Instrument Serif", Georgia, serif',
      serif: '"Instrument Serif", Georgia, serif',
      scale: 1,
      headingWeight: 750,
      letterSpacing: '-0.02em',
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
      colors: ['#ff85b8', '#ffb3d1', '#c084fc'],
      density: 1,
      speed: 1,
    },
    decor: {
      type: 'sakura',
      petalColor: '#f48fb1',
      accentColor: '#fde047',
      branchColor: light ? '#6d3b4e' : '#a85d7b',
      opacity: 0.9,
    },
    icons: {
      style: 'default',
      shape: 'rounded',
      navPack: 'default',
      brandBadge: 'freq',
      likedIcon: 'heart',
      activePip: 'bar',
    },
    atmosphere: {
      glassBlur: '18px',
      ambient: true,
    },
  };
}

function toPickerHex(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const s = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return fallback;
}

export function triggerThemeDownload(themeOrSource: CustomThemeSource | CustomTheme, slug: string) {
  const obj = 'colors' in themeOrSource && 'id' in themeOrSource && String(themeOrSource.id).startsWith('custom:')
    ? themeToSource(themeOrSource as CustomTheme)
    : themeOrSource;
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug || 'freq-theme'}.freq-theme.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ThemeStudioPanel: React.FC<ThemeStudioPanelProps> = ({
  initialTheme,
  onSave,
  onClose,
}) => {
  const [tab, setTab] = useState<StudioTab>('colors');
  const [draft, setDraft] = useState<CustomThemeSource>(() =>
    initialTheme ? themeToSource(initialTheme) : createBlankDraft('dark')
  );
  const [error, setError] = useState<string | null>(null);
  const iconUploadRef = useRef<HTMLInputElement | null>(null);

  const patchColors = (patch: Partial<CustomThemeSource['colors']>) =>
    setDraft((prev) => ({
      ...prev,
      version: 2,
      colors: { ...prev.colors, ...patch },
    }));

  const patchFonts = (patch: Partial<NonNullable<CustomThemeSource['fonts']>>) =>
    setDraft((prev) => ({
      ...prev,
      version: 2,
      fonts: { ...prev.fonts, ...patch },
    }));

  const patchEffects = (patch: Partial<NonNullable<CustomThemeSource['effects']>>) =>
    setDraft((prev) => ({
      ...prev,
      version: 2,
      effects: { ...prev.effects, ...patch },
    }));

  const patchDecor = (patch: Partial<NonNullable<CustomThemeSource['decor']>>) =>
    setDraft((prev) => ({
      ...prev,
      version: 2,
      decor: { ...prev.decor, ...patch },
    }));

  const patchIcons = (patch: Partial<NonNullable<CustomThemeSource['icons']>>) =>
    setDraft((prev) => ({
      ...prev,
      version: 2,
      icons: { ...prev.icons, ...patch },
    }));

  const patchAtmosphere = (patch: Partial<NonNullable<CustomThemeSource['atmosphere']>>) =>
    setDraft((prev) => ({
      ...prev,
      version: 2,
      atmosphere: { ...prev.atmosphere, ...patch },
    }));

  const textContrast = computeContrastRatio(draft.colors.text, draft.colors.surface);
  const accentInkContrast = computeContrastRatio(
    draft.colors.accentInk || (draft.appearance === 'light' ? '#ffffff' : '#120816'),
    draft.colors.accent
  );

  const effectColors = draft.effects?.colors?.length
    ? draft.effects.colors
    : ['#ff85b8', '#fb7185', '#facc15'];

  const setEffectColorAt = (idx: number, hex: string) => {
    const next = [...effectColors];
    while (next.length <= idx) next.push('#ff85b8');
    next[idx] = hex;
    patchEffects({ colors: next.slice(0, 4) });
  };

  const handleIconFileUpload = async (file: File | null | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageToThemeIcon(file, 96);
      patchIcons({ brandBadge: 'custom', customBrandImage: dataUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load icon image.');
    } finally {
      if (iconUploadRef.current) iconUploadRef.current.value = '';
    }
  };

  const validateDraft = (): CustomTheme | null => {
    setError(null);
    try {
      return parseCustomThemeFile(JSON.stringify({ ...draft, format: 'freq-theme', version: 2 }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Theme settings have an invalid field.');
      return null;
    }
  };

  const handleSave = () => {
    const parsed = validateDraft();
    if (parsed) onSave(parsed);
  };

  const handleExportDraft = () => {
    const parsed = validateDraft();
    if (parsed) triggerThemeDownload(parsed, parsed.slug);
  };

  const blurPx = parseFloat(draft.atmosphere?.glassBlur || '18px') || 18;
  const activeRadiusCard = draft.radius?.card || '22px';

  return (
    <div className="fq-studio" role="region" aria-label="Theme Studio">
      <div className="fq-studio-head">
        <div className="fq-studio-title-wrap">
          <span className="fq-h3" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
            <Wand2 size={15} color="var(--accent-cyan)" />
            {initialTheme ? `Customize “${initialTheme.name}”` : 'Create Custom Theme'}
          </span>
          <span className="fq-custom-theme-hint">
            Tailor colors, flowers, particles, fonts, icons, and save or export as <code>.freq-theme.json</code>.
          </span>
        </div>
        <button
          type="button"
          className="fq-custom-theme-icon-btn"
          onClick={onClose}
          title="Close Theme Studio"
          aria-label="Close Theme Studio"
        >
          <X size={15} />
        </button>
      </div>

      {/* Metadata strip */}
      <div className="fq-studio-grid">
        <label className="fq-studio-field">
          <span className="fq-studio-label">Theme Name</span>
          <input
            type="text"
            className="fq-studio-input"
            maxLength={60}
            value={draft.name}
            onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="Midnight Sakura"
          />
        </label>
        <label className="fq-studio-field">
          <span className="fq-studio-label">Author</span>
          <input
            type="text"
            className="fq-studio-input"
            maxLength={80}
            value={draft.author || ''}
            onChange={(e) => setDraft((prev) => ({ ...prev, author: e.target.value }))}
            placeholder="You"
          />
        </label>
        <div className="fq-studio-field">
          <span className="fq-studio-label">Base Mode</span>
          <div className="fq-studio-pills">
            {(['dark', 'light'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`fq-studio-pill${draft.appearance === mode ? ' is-active' : ''}`}
                onClick={() => setDraft((prev) => ({ ...prev, appearance: mode }))}
              >
                {mode === 'dark' ? 'Dark canvas' : 'Light canvas'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="fq-studio-tabs" role="tablist">
        {(
          [
            { id: 'colors', label: 'Colors & Glass', icon: Palette },
            { id: 'flowers', label: 'Flowers & FX', icon: Flower2 },
            { id: 'fonts', label: 'Fonts', icon: Type },
            { id: 'icons', label: 'Icons & Badges', icon: Sparkles },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`fq-studio-tab${active ? ' is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={13} />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'colors' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="fq-studio-grid">
            {(
              [
                { key: 'background', label: 'Canvas Background', fb: '#100c14' },
                { key: 'surface', label: 'Card Surface', fb: '#191420' },
                { key: 'text', label: 'Primary Text', fb: '#f5effa' },
                { key: 'accent', label: 'Accent Color', fb: '#c084fc' },
                { key: 'accentInk', label: 'Text on Accent', fb: '#ffffff' },
              ] as const
            ).map((field) => {
              const current = draft.colors[field.key] || '';
              return (
                <div key={field.key} className="fq-studio-field">
                  <span className="fq-studio-label">{field.label}</span>
                  <div className="fq-studio-color-row">
                    <input
                      type="color"
                      className="fq-studio-color-swatch"
                      value={toPickerHex(current, field.fb)}
                      onChange={(e) => patchColors({ [field.key]: e.target.value })}
                    />
                    <input
                      type="text"
                      className="fq-studio-input"
                      style={{ flex: 1 }}
                      value={current}
                      placeholder={field.fb}
                      onChange={(e) => patchColors({ [field.key]: e.target.value })}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="fq-studio-contrast">
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Readability check:</span>
            <span className={`fq-studio-contrast-badge ${textContrast && textContrast >= 4.5 ? 'is-pass' : 'is-warn'}`}>
              Text vs Card: {textContrast ? `${textContrast}:1` : 'n/a'} {textContrast && textContrast >= 4.5 ? 'Pass' : '< 4.5'}
            </span>
            <span
              className={`fq-studio-contrast-badge ${accentInkContrast && accentInkContrast >= 4.5 ? 'is-pass' : 'is-warn'}`}
            >
              Accent Ink: {accentInkContrast ? `${accentInkContrast}:1` : 'n/a'}{' '}
              {accentInkContrast && accentInkContrast >= 4.5 ? 'Pass' : '< 4.5'}
            </span>
          </div>

          <div className="fq-studio-grid">
            <div className="fq-studio-field">
              <span className="fq-studio-label">Corner Roundness</span>
              <div className="fq-studio-pills">
                {RADIUS_PRESETS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`fq-studio-pill${activeRadiusCard === r.card ? ' is-active' : ''}`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        version: 2,
                        radius: { sm: r.sm, md: r.md, lg: r.lg, xl: r.xl, card: r.card, pill: '9999px' },
                      }))
                    }
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="fq-studio-field">
              <span className="fq-studio-label">Glass Blur ({Math.round(blurPx)}px) & Glow</span>
              <div className="fq-studio-color-row">
                <input
                  type="range"
                  min={0}
                  max={36}
                  step={2}
                  value={blurPx}
                  onChange={(e) => patchAtmosphere({ glassBlur: `${e.target.value}px` })}
                  style={{ flex: 1, accentColor: 'var(--accent-cyan)' }}
                />
                <button
                  type="button"
                  className={`fq-studio-pill${draft.atmosphere?.ambient !== false ? ' is-active' : ''}`}
                  onClick={() => patchAtmosphere({ ambient: draft.atmosphere?.ambient === false })}
                >
                  {draft.atmosphere?.ambient === false ? 'Glow Off' : 'Glow On'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'flowers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="fq-studio-field">
            <span className="fq-studio-label">Falling / Rising Particles</span>
            <div className="fq-studio-pills">
              {EFFECT_PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`fq-studio-pill${(draft.effects?.preset || 'none') === opt.id ? ' is-active' : ''}`}
                  title={opt.hint}
                  onClick={() => patchEffects({ preset: opt.id as CustomThemeEffectPreset })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {draft.effects?.preset && draft.effects.preset !== 'none' && (
            <div className="fq-studio-grid">
              <div className="fq-studio-field">
                <span className="fq-studio-label">Particle Tints</span>
                <div className="fq-studio-color-row">
                  {[0, 1, 2].map((idx) => (
                    <input
                      key={idx}
                      type="color"
                      className="fq-studio-color-swatch"
                      value={toPickerHex(effectColors[idx], '#ff85b8')}
                      onChange={(e) => setEffectColorAt(idx, e.target.value)}
                      title={`Particle tint ${idx + 1}`}
                    />
                  ))}
                </div>
              </div>
              <div className="fq-studio-field">
                <span className="fq-studio-label">Density ({(draft.effects?.density ?? 1).toFixed(2)}x)</span>
                <input
                  type="range"
                  min={0.3}
                  max={2}
                  step={0.05}
                  value={draft.effects?.density ?? 1}
                  onChange={(e) => patchEffects({ density: Number(e.target.value) })}
                  style={{ accentColor: 'var(--accent-cyan)' }}
                />
              </div>
              <div className="fq-studio-field">
                <span className="fq-studio-label">Drift Speed ({(draft.effects?.speed ?? 1).toFixed(2)}x)</span>
                <input
                  type="range"
                  min={0.4}
                  max={2}
                  step={0.05}
                  value={draft.effects?.speed ?? 1}
                  onChange={(e) => patchEffects({ speed: Number(e.target.value) })}
                  style={{ accentColor: 'var(--accent-cyan)' }}
                />
              </div>
            </div>
          )}

          <div className="fq-studio-field">
            <span className="fq-studio-label">Corner Flowers & Botanical Artwork</span>
            <div className="fq-studio-pills">
              {DECOR_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`fq-studio-pill${(draft.decor?.type || 'none') === opt.id ? ' is-active' : ''}`}
                  title={opt.hint}
                  onClick={() => patchDecor({ type: opt.id as CustomThemeDecorType })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {draft.decor?.type && draft.decor.type !== 'none' && (
            <div className="fq-studio-grid">
              <div className="fq-studio-field">
                <span className="fq-studio-label">Flower / Bloom Color</span>
                <div className="fq-studio-color-row">
                  <input
                    type="color"
                    className="fq-studio-color-swatch"
                    value={toPickerHex(draft.decor?.petalColor, '#f48fb1')}
                    onChange={(e) => patchDecor({ petalColor: e.target.value })}
                  />
                  <input
                    type="text"
                    className="fq-studio-input"
                    style={{ flex: 1 }}
                    value={draft.decor?.petalColor || '#f48fb1'}
                    onChange={(e) => patchDecor({ petalColor: e.target.value })}
                  />
                </div>
              </div>
              <div className="fq-studio-field">
                <span className="fq-studio-label">Center / Spark Accent</span>
                <div className="fq-studio-color-row">
                  <input
                    type="color"
                    className="fq-studio-color-swatch"
                    value={toPickerHex(draft.decor?.accentColor, '#fde047')}
                    onChange={(e) => patchDecor({ accentColor: e.target.value })}
                  />
                  <input
                    type="text"
                    className="fq-studio-input"
                    style={{ flex: 1 }}
                    value={draft.decor?.accentColor || '#fde047'}
                    onChange={(e) => patchDecor({ accentColor: e.target.value })}
                  />
                </div>
              </div>
              <div className="fq-studio-field">
                <span className="fq-studio-label">Branch / Stem Color</span>
                <div className="fq-studio-color-row">
                  <input
                    type="color"
                    className="fq-studio-color-swatch"
                    value={toPickerHex(draft.decor?.branchColor, '#6d3b4e')}
                    onChange={(e) => patchDecor({ branchColor: e.target.value })}
                  />
                  <input
                    type="text"
                    className="fq-studio-input"
                    style={{ flex: 1 }}
                    value={draft.decor?.branchColor || '#6d3b4e'}
                    onChange={(e) => patchDecor({ branchColor: e.target.value })}
                  />
                </div>
              </div>
              <div className="fq-studio-field">
                <span className="fq-studio-label">Artwork Opacity ({Math.round((draft.decor?.opacity ?? 0.9) * 100)}%)</span>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={draft.decor?.opacity ?? 0.9}
                  onChange={(e) => patchDecor({ opacity: Number(e.target.value) })}
                  style={{ accentColor: 'var(--accent-cyan)' }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'fonts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="fq-studio-field">
            <span className="fq-studio-label">Offline-Safe Font Pairings</span>
            <div className="fq-studio-pills">
              {FONT_PRESETS.map((preset) => {
                const selected = draft.fonts?.display === preset.display && draft.fonts?.sans === preset.sans;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`fq-studio-pill${selected ? ' is-active' : ''}`}
                    style={{ fontFamily: preset.display }}
                    onClick={() =>
                      patchFonts({
                        sans: preset.sans,
                        display: preset.display,
                        serif: preset.serif,
                        mono: preset.mono,
                      })
                    }
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="fq-studio-grid">
            <label className="fq-studio-field">
              <span className="fq-studio-label">Body Font Stack</span>
              <input
                type="text"
                className="fq-studio-input"
                value={draft.fonts?.sans || ''}
                onChange={(e) => patchFonts({ sans: e.target.value })}
                placeholder='"Inter Variable", "Segoe UI", sans-serif'
              />
            </label>
            <label className="fq-studio-field">
              <span className="fq-studio-label">Heading Display Stack</span>
              <input
                type="text"
                className="fq-studio-input"
                value={draft.fonts?.display || ''}
                onChange={(e) => patchFonts({ display: e.target.value })}
                placeholder='"Instrument Serif", Georgia, serif'
              />
            </label>
            <div className="fq-studio-field">
              <span className="fq-studio-label">UI Scale ({((draft.fonts?.scale ?? 1) * 100).toFixed(0)}%)</span>
              <input
                type="range"
                min={0.9}
                max={1.14}
                step={0.02}
                value={draft.fonts?.scale ?? 1}
                onChange={(e) => patchFonts({ scale: Number(e.target.value) })}
                style={{ accentColor: 'var(--accent-cyan)' }}
              />
            </div>
          </div>

          <div className="fq-studio-grid">
            <div className="fq-studio-field">
              <span className="fq-studio-label">Heading Weight</span>
              <div className="fq-studio-pills">
                {[500, 650, 750, 850].map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={`fq-studio-pill${(draft.fonts?.headingWeight ?? 750) === w ? ' is-active' : ''}`}
                    onClick={() => patchFonts({ headingWeight: w })}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
            <div className="fq-studio-field">
              <span className="fq-studio-label">Heading Tracking</span>
              <div className="fq-studio-pills">
                {TRACKING_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`fq-studio-pill${(draft.fonts?.letterSpacing || '-0.015em') === opt.value ? ' is-active' : ''}`}
                    onClick={() => patchFonts({ letterSpacing: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'icons' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="fq-studio-grid">
            <div className="fq-studio-field">
              <span className="fq-studio-label">Stroke & Fill Style</span>
              <div className="fq-studio-pills">
                {ICON_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`fq-studio-pill${(draft.icons?.style || 'default') === opt.id ? ' is-active' : ''}`}
                    onClick={() => patchIcons({ style: opt.id as CustomIconStyle })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="fq-studio-field">
              <span className="fq-studio-label">Icon Button Shape</span>
              <div className="fq-studio-pills">
                {ICON_SHAPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`fq-studio-pill${(draft.icons?.shape || 'rounded') === opt.id ? ' is-active' : ''}`}
                    onClick={() => patchIcons({ shape: opt.id as CustomIconShape })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="fq-studio-field">
            <span className="fq-studio-label">Sidebar Navigation Icon Pack</span>
            <div className="fq-studio-pills">
              {NAV_PACK_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`fq-studio-pill${(draft.icons?.navPack || 'default') === opt.id ? ' is-active' : ''}`}
                  title={opt.hint}
                  onClick={() => patchIcons({ navPack: opt.id as CustomNavIconPack })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="fq-studio-grid">
            <label className="fq-studio-field">
              <span className="fq-studio-label">Liked Songs Emblem</span>
              <select
                className="fq-studio-select"
                value={draft.icons?.likedIcon || 'heart'}
                onChange={(e) => patchIcons({ likedIcon: e.target.value as CustomLikedIcon })}
              >
                {LIKED_ICON_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="fq-studio-field">
              <span className="fq-studio-label">Active Nav Indicator</span>
              <select
                className="fq-studio-select"
                value={draft.icons?.activePip || 'bar'}
                onChange={(e) => patchIcons({ activePip: e.target.value as any })}
              >
                {ACTIVE_PIP_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="fq-studio-field">
              <span className="fq-studio-label">Brand Corner Badge</span>
              <select
                className="fq-studio-select"
                value={draft.icons?.brandBadge || 'freq'}
                onChange={(e) => patchIcons({ brandBadge: e.target.value as CustomBrandBadge })}
              >
                {BRAND_BADGE_OPTIONS.filter((b) => b.id !== 'custom' || !!draft.icons?.customBrandImage).map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="fq-studio-grid">
            <div className="fq-studio-field">
              <span className="fq-studio-label">Active Icon Accent Tint (optional)</span>
              <div className="fq-studio-color-row">
                <input
                  type="color"
                  className="fq-studio-color-swatch"
                  value={toPickerHex(draft.icons?.tint, toPickerHex(draft.colors.accent, '#c084fc'))}
                  onChange={(e) => patchIcons({ tint: e.target.value })}
                />
                <input
                  type="text"
                  className="fq-studio-input"
                  style={{ flex: 1 }}
                  value={draft.icons?.tint || ''}
                  placeholder="Matches theme accent"
                  onChange={(e) => patchIcons({ tint: e.target.value || undefined })}
                />
                {draft.icons?.tint && (
                  <button
                    type="button"
                    className="fq-custom-theme-icon-btn"
                    onClick={() => patchIcons({ tint: undefined })}
                    title="Reset icon tint"
                  >
                    <RotateCcw size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="fq-studio-field">
              <span className="fq-studio-label">Custom Brand Icon Image (PNG / WebP / JPG)</span>
              <div className="fq-studio-color-row">
                <input
                  ref={iconUploadRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={(e) => void handleIconFileUpload(e.target.files?.[0])}
                />
                <button
                  type="button"
                  className="fq-btn fq-btn-ghost"
                  style={{ height: '34px', fontSize: '12px' }}
                  onClick={() => iconUploadRef.current?.click()}
                >
                  <ImagePlus size={14} /> Upload Icon
                </button>
                {draft.icons?.customBrandImage && (
                  <>
                    <img
                      src={draft.icons.customBrandImage}
                      alt=""
                      style={{ width: '28px', height: '28px', borderRadius: '7px', objectFit: 'cover' }}
                    />
                    <button
                      type="button"
                      className="fq-custom-theme-icon-btn"
                      onClick={() => patchIcons({ customBrandImage: undefined, brandBadge: 'freq' })}
                      title="Remove uploaded icon"
                    >
                      <X size={13} />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="fq-custom-theme-notice is-error" role="alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>{error}</span>
        </div>
      )}

      <div className="fq-studio-footer">
        <button type="button" className="fq-btn fq-btn-ghost" onClick={handleExportDraft}>
          <Download size={14} /> Export .freq-theme.json
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button type="button" className="fq-btn fq-btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="fq-btn fq-btn-primary" onClick={handleSave}>
            <Check size={14} /> Save & Apply Theme
          </button>
        </div>
      </div>
    </div>
  );
};

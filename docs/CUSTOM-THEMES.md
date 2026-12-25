# FreQ Custom Themes (v2)

Anyone can customise **FreQ** with a single `.freq-theme.json` file **or** directly inside **Settings -> Appearance -> Custom themes -> Customize / Create theme**.

Themes support full customisation across **colours**, **falling/rising particles**, **corner flowers & artwork**, **typography & scale**, **icon packs & custom brand badges**, **glass blur**, and **corner radii**, while staying 100% compatible with original `version: 1` theme files.

---

## Import, customise, or export in FreQ

1. Open **Settings -> Appearance -> Custom themes**.
2. Click **Create theme** (or click the **Customize** icon on any imported theme) to interactively edit colours, flowers/particles, fonts, icons, or upload a small custom PNG/WebP icon badge, with a live WCAG contrast meter.
3. Click **Import theme file** to load any `.freq-theme.json` file.
4. Click **Export** on any custom theme card to save a shareable `.freq-theme.json` file.

---

## File format

```jsonc
{
  "format": "freq-theme",
  "version": 2,
  "id": "meadow-bloom",
  "name": "Meadow Bloom",
  "author": "You",
  "description": "Soft botanical theme with blossoms, serif headings, and floral icons.",
  "appearance": "light",

  "colors": {
    "background": "#fbf7f4",
    "surface": "#fffcfb",
    "text": "#24191b",
    "accent": "#b43e6c",
    "backgroundDeep": "#f2e7df",
    "backgroundElevated": "#fffaf7",
    "surfaceElevated": "#ffffff",
    "surfaceFloating": "rgba(255, 250, 247, 0.94)",
    "textStrong": "#140c0e",
    "textSecondary": "#594246",
    "textMuted": "#785e63",
    "accentInk": "#ffffff",
    "accentAlt": "#8b2f55",
    "accentThird": "#db5c8d",
    "line": "rgba(92, 42, 58, 0.11)",
    "lineStrong": "rgba(92, 42, 58, 0.20)",
    "danger": "#be123c",
    "warm": "#a14807"
  },

  "fonts": {
    "sans": "\"Inter Variable\", \"Segoe UI\", sans-serif",
    "display": "\"Instrument Serif\", Georgia, serif",
    "serif": "\"Instrument Serif\", Georgia, serif",
    "mono": "\"Cascadia Mono\", Consolas, monospace",
    "scale": 1,
    "headingWeight": 700,
    "letterSpacing": "-0.025em"
  },

  "radius": {
    "sm": "10px",
    "md": "14px",
    "lg": "20px",
    "xl": "26px",
    "card": "22px",
    "pill": "9999px"
  },

  "effects": {
    "preset": "flowers",
    "colors": ["#f472b6", "#fb7185", "#facc15", "#c084fc"],
    "density": 1.0,
    "speed": 0.95
  },

  "decor": {
    "type": "roses",
    "petalColor": "#f43f5e",
    "accentColor": "#fde047",
    "branchColor": "#15803d",
    "opacity": 0.9
  },

  "icons": {
    "style": "duotone",
    "shape": "pill",
    "navPack": "floral",
    "brandBadge": "flower",
    "likedIcon": "flower",
    "activePip": "flower",
    "tint": "#b43e6c"
  },

  "atmosphere": {
    "glassBlur": "20px",
    "ambient": true
  },

  "tokens": {
    "--accent-glow": "rgba(180, 62, 108, 0.28)"
  }
}
```

### Top-level fields

| Field | Required | Notes |
| --- | --- | --- |
| `format` | **yes** | Must be `"freq-theme"`. |
| `version` | **yes** | `1` or `2`. |
| `name` | **yes** | 1-60 characters. |
| `appearance` | no | `"dark"` (default) or `"light"`. Controls surface highlights, glass opacity, and titlebar chrome. |
| `id` | no | Lowercase slug `[a-z0-9-]`, max 48 chars. Derived from `name` if omitted. |
| `author` | no | Max 80 chars. |
| `description` | no | Max 280 chars. |
| `colors` | **yes** | Colour palette (`background`, `surface`, `text`, `accent` required). |
| `fonts` | no | Bundled/local font stacks plus `scale`, `headingWeight`, and `letterSpacing`. |
| `radius` | no | Corner radii (`sm`, `md`, `lg`, `xl`, `card`, `pill`). |
| `effects` | no | Falling/rising canvas particles (`preset`, `colors`, `density`, `speed`). |
| `decor` | no | Corner botanical / celestial / ember artwork (`type`, `petalColor`, `accentColor`, `branchColor`, `opacity`). |
| `icons` | no | App-wide icon packs, stroke weight, button shape, active nav marker, and brand badge / uploaded raster icon. |
| `atmosphere` | no | `glassBlur` (`0px`–`44px`) and `ambient` glow toggle (`true`/`false`). |
| `tokens` | no | Up to 80 allowlisted CSS custom properties. |

---

## Colours & contrast

Required keys: `background`, `surface`, `text`, `accent`.

Optional keys (auto-derived if omitted): `backgroundDeep`, `backgroundElevated`, `surfaceElevated`, `surfaceFloating`, `textStrong`, `textSecondary`, `textMuted`, `accentInk`, `accentAlt`, `accentThird`, `line`, `lineStrong`, `danger`, `warm`.

Accepted formats: `#rgb`, `#rrggbb`, `#rgba`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()`. Only `line`, `lineStrong`, and `surfaceFloating` accept translucency inside `colors`.

Aim for at least **4.5:1** contrast on `text` vs `surface` and `accentInk` vs `accent` (checked live in the Theme Studio).

---

## Flowers & ambient effects (`effects` & `decor`)

### `effects`

| Key | Accepted values | Notes |
| --- | --- | --- |
| `preset` | `"none"`, `"sakura"`, `"flowers"`, `"leaves"`, `"snow"`, `"stars"`, `"hearts"`, `"confetti"`, `"doomsday"`, `"notes"` | Controls overlay particle physics and sprite shapes. |
| `colors` | Array of 1–6 CSS colours | Overrides default particle tint palette. |
| `density` | Number `0.25` – `2.0` | Multiplies particle count (default `1`). |
| `speed` | Number `0.3` – `2.0` | Multiplies drift/fall speed (default `1`). |

### `decor`

| Key | Accepted values | Notes |
| --- | --- | --- |
| `type` | `"none"`, `"sakura"`, `"roses"`, `"leaves"`, `"stars"`, `"embers"` | Renders subtle non-interactive artwork along the top-right and bottom-left corners. |
| `petalColor` | CSS colour | Primary bloom / petal / wisp tint. |
| `accentColor` | CSS colour | Blossom centre / spark highlight tint. |
| `branchColor` | CSS colour | Stem / branch / stroke tint. |
| `opacity` | Number `0.15` – `1.0` | Overall corner decor opacity (default `0.92`). |

---

## Typography (`fonts`)

Because FreQ runs offline under a strict Content-Security-Policy (`font-src 'self' data:`), use the bundled `"Inter Variable"` / `"Instrument Serif"` families or installed Windows fonts (`"Segoe UI"`, `"Segoe Print"`, `"Gabriola"`, `"Trebuchet MS"`, `"Georgia"`, `"Palatino Linotype"`, `"Cascadia Mono"`, `Consolas`).

| Key | Notes |
| --- | --- |
| `sans`, `display`, `serif`, `mono` | Quoted font stacks, max 200 chars; `;`, `{`, `}`, `url()` rejected. |
| `scale` | Number `0.88` – `1.16`. Adjusts heading and editorial scale cleanly without breaking fixed toolbars. |
| `headingWeight` | Number `400` – `900` (rounded to 50). Controls `.fq-h1` / `.fq-h2` / `.fq-h3` weight. |
| `letterSpacing` | Length like `"-0.025em"` or `"0.02em"` (`--heading-tracking`). |

---

## Custom icons & brand badge (`icons`)

| Key | Accepted values |
| --- | --- |
| `style` | `"default"` (`1.9` stroke), `"soft"` (`1.5`), `"bold"` (`2.35`), `"duotone"` (`1.9` + subtle accent fill) |
| `shape` | `"rounded"` (`11px`), `"pill"` (`9999px`), `"sharp"` (`5px`) button radius |
| `navPack` | `"default"`, `"floral"`, `"celestial"`, `"minimal"`, `"hazard"`, `"armor"`, `"minecraft"` (switches sidebar navigation glyphs) |
| `brandBadge` | `"freq"`, `"flower"`, `"cherry"`, `"heart"`, `"star"`, `"flame"`, `"sparkles"`, `"gem"`, `"doom"`, `"creeper"`, `"custom"` |
| `likedIcon` | `"heart"`, `"flower"`, `"cherry"`, `"star"`, `"flame"`, `"music"`, `"sparkles"`, `"gem"` |
| `activePip` | `"bar"`, `"flower"`, `"heart"`, `"star"`, `"spark"`, `"diamond"` |
| `tint` | Optional CSS colour (`--icon-accent`) overriding active icon accents |
| `customBrandImage` | Base64 raster data URL (`data:image/png|jpeg|jpg|webp|gif;base64,...`, max `96000` chars). SVG and remote URLs are rejected for CSP & XSS safety. |

---

## Token overrides (`tokens`)

Allowlisted overrides: `--bg-primary`, `--bg-deep`, `--bg-elevated`, `--surface-primary`, `--surface-elevated`, `--surface-floating`, `--text-primary`, `--text-strong`, `--text-secondary`, `--text-muted`, `--danger-text`, `--warm-text`, `--ink-rgb`, `--canvas-rgb`, `--accent-rgb`, `--accent-pop-rgb`, `--accent-cyan`, `--accent-teal`, `--accent-green`, `--accent-violet`, `--accent-pink`, `--accent-warm`, `--accent-glow`, `--accent-soft`, `--accent-ink`, `--accent-vivid`, `--icon-accent`, `--icon-btn-radius`, `--line`, `--line-strong`, `--glass-subtle`, `--glass-standard`, `--glass-strong`, `--glass-floating`, `--glass-border`, `--glass-border-strong`, `--glass-highlight`, `--hover-overlay`, `--active-overlay`, `--titlebar-bg`, `--menu-bg`, `--fq-material`, `--fq-material-thick`, `--fq-separator`, `--fq-fill`, `--fq-fill-strong`, `--font-sans`, `--font-display`, `--font-serif`, `--font-mono`, `--glass-blur`, `--sidebar-width`, `--playerbar-height`, `--titlebar-height`, `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`, `--radius-card`, `--radius-pill`.

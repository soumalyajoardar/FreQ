# FreQ Custom Themes

FreQ can import a single JSON theme file and restyle the **whole app** — canvas, surfaces, text, accent colour, typography, corner radii and fine-grained theme tokens. Imported themes work in **FreQ Desktop on Windows**.

The importer is strict on purpose: every field is validated before anything is applied, and unknown keys are rejected so typos are caught immediately. No arbitrary CSS is ever accepted.

## Import a theme in FreQ

1. Open **Settings → Custom themes**.
2. Click **Copy starter JSON** (optional) and give it to Claude with a description of the look you want.
3. Save Claude's reply as a `.json` file (for example `ember-dusk.freq-theme.json`).
4. Click **Import theme file** and choose the file. The theme is validated, saved and applied immediately.
5. Pick between imported themes by clicking their preview card. Delete with the trash button (there is an inline confirmation).

Notes:

- Importing a theme with the same `id` replaces the existing theme.
- Imported themes are stored on this device in app storage, so they persist across restarts.
- While a custom theme is active it controls its own `dark` or `light` appearance, so the **Dark / Light / Auto** buttons are locked. Pick any built-in accent colour to leave the custom theme and unlock those buttons.
- Deleting the active custom theme falls back to the default built-in **Violet** accent.
- A **built-in** accent theme remains an accent-only theme (it does not override surfaces, fonts or radii). Only custom themes restyle everything.

## Claude prompt

Paste this into Claude together with a description of the mood, palette or brand you want:

```text
You are designing a FreQ custom theme file (format "freq-theme", version 1).
Return ONLY a single valid JSON object — no markdown fences, no commentary.

Follow this exact schema:
{
  "format": "freq-theme",
  "version": 1,
  "id": "kebab-case-slug",
  "name": "Theme Name",
  "author": "Optional",
  "description": "One short sentence about the mood",
  "appearance": "dark",
  "colors": {
    "background": "#0b0d12",
    "surface": "#151923",
    "text": "#eef1f7",
    "accent": "#7c9cff"
  },
  "fonts": { "sans": "\"Inter Variable\", \"Segoe UI\", sans-serif" },
  "radius": { "card": "20px" },
  "tokens": {}
}

Rules:
- Required: format="freq-theme", version=1, id, name, colors.background, colors.surface, colors.text, colors.accent.
- appearance is "dark" or "light" (default "dark"). For dark, use dark canvas/surface and light text. For light, use light canvas/surface and dark text. Keep body text contrast >= 4.5:1 and accent legible on both background and surface.
- Colours must be hex (#rgb, #rrggbb, or #rrggbbaa where alpha is allowed), rgb()/rgba(), or hsl()/hsla(). Named colours, var() and currentColor are not accepted. background, surface, text and accent must be opaque.
- Optional colours: backgroundDeep, backgroundElevated, surfaceElevated, surfaceFloating, textStrong, textSecondary, textMuted, accentInk, accentAlt, accentThird, line, lineStrong, danger, warm. Only line, lineStrong and surfaceFloating may be translucent.
- Optional fonts: sans, display, serif (font stacks only — letters, numbers, spaces, quotes, commas, dots, underscores, plus, hyphens; no URLs or CSS functions).
- Optional radius: sm, md, lg, xl, card, pill (simple lengths like "0", "10px", "0.75rem", "9999px").
- Optional tokens may only use the allowlisted FreQ CSS variables from docs/CUSTOM-THEMES.md, with valid values for each token type. Omit tokens if not needed.
- No extra keys anywhere.

Design a cohesive theme and output the JSON now.
```

You can also give Claude this document directly; it contains the complete spec, derivation rules and allowlist.

## File format

```json
{
  "format": "freq-theme",
  "version": 1,
  "id": "ember-dusk",
  "name": "Ember Dusk",
  "author": "FreQ",
  "description": "Smouldering embers over a warm midnight canvas.",
  "appearance": "dark",
  "colors": {
    "background": "#120d0d",
    "surface": "#1b1413",
    "text": "#f3e9e2",
    "accent": "#ff7a45"
  },
  "fonts": {
    "sans": "\"Inter Variable\", \"Segoe UI\", sans-serif",
    "display": "\"Instrument Serif\", Georgia, serif"
  },
  "radius": {
    "card": "20px"
  },
  "tokens": {}
}
```

See [`examples/themes/ember-dusk.freq-theme.json`](../examples/themes/ember-dusk.freq-theme.json) for a fuller example.

### Top-level fields

Allowed keys only: `format`, `version`, `id`, `name`, `author`, `description`, `appearance`, `colors`, `fonts`, `radius`, `tokens`.

| Field | Required | Rules |
| --- | --- | --- |
| `format` | yes | Must be exactly `"freq-theme"`. |
| `version` | yes | Must be exactly `1`. |
| `id` | yes* | Lowercase slug: 1–48 characters from `a–z`, `0–9`, `-`, `_`; must start with a letter or number. If omitted (or empty), a slug is derived from `name`. Stored internally as `custom:<id>`. |
| `name` | yes | Non-empty string, 1–60 characters. |
| `author` | no | String, up to 80 characters. |
| `description` | no | String, up to 280 characters. |
| `appearance` | no | `"dark"` or `"light"`; defaults to `"dark"`. |
| `colors` | yes | Object; see below. |
| `fonts` | no | Object with `sans`, `display`, `serif`; see below. |
| `radius` | no | Object with `sm`, `md`, `lg`, `xl`, `card`, `pill`; see below. |
| `tokens` | no | Object of allowlisted CSS-variable overrides (max 80 entries); see below. |

\* Omit `id` to auto-derive it from `name`.

The whole file is capped at **200,000 characters** (about 200 KB). JSON may include a UTF-8 BOM.

## Colours

`colors` accepts only these keys.

**Required (all four must be opaque):**

| Key | What it controls |
| --- | --- |
| `background` | Main app canvas. |
| `surface` | Panels, cards, dock and default raised surfaces. |
| `text` | Primary text and icons. |
| `accent` | Signal colour for active controls, highlights, lyrics, progress, glows. |

**Optional:**

| Key | Alpha allowed? | What it controls |
| --- | --- | --- |
| `backgroundDeep` | no | Deepest recessed background (full-screen player, gaps). |
| `backgroundElevated` | no | Slightly lifted canvas (hero panel, elevated background areas). |
| `surfaceElevated` | no | Raised cards, popovers, menus, option rows. |
| `surfaceFloating` | **yes** | Floating glass/queue surfaces. |
| `textStrong` | no | Headings and high-emphasis labels. |
| `textSecondary` | no | Secondary labels, descriptions, inactive controls. |
| `textMuted` | no | Meta text, hints, placeholders. |
| `accentInk` | no | Text/icon colour placed **on top of** the accent fill. |
| `accentAlt` | no | Alternate accent pairing (used for some accent variations). |
| `accentThird` | no | Third accent pairing. |
| `line` | **yes** | Hairline borders and dividers. |
| `lineStrong` | **yes** | Stronger borders and separators. |
| `danger` | no | Destructive/error foreground colour. |
| `warm` | no | Warm highlight (some seasonal/editorial details). |

### Accepted colour syntax

- Hex: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`
- RGB: `rgb(124, 156, 255)`, `rgba(124, 156, 255, 0.5)`
- HSL: `hsl(224, 100%, 74%)`, `hsl(224deg, 100%, 74%)`, `hsla(224, 100%, 74%, 0.5)`

Hex and `rgb()`/`hsl()` values are normalised before storing. Not accepted: colour names (`red`, `white`), `transparent` (except in a colour-typed `tokens` entry), `var(...)`, `color-mix(...)`, space-separated modern syntax like `rgb(124 156 255)`, or alpha on fields that require opaque colours.

### Automatic derivation of omitted colours

Any omitted optional colour is derived from the four required colours. You only need to provide `background`, `surface`, `text` and `accent` for a complete theme. Blends mix in sRGB.

Let `light = appearance === "light"`.

| Optional colour | Derived default |
| --- | --- |
| `backgroundDeep` | `background` mixed toward black: 5% (light) / 35% (dark). |
| `backgroundElevated` | `background` mixed toward white (light, 75%) or `text` (dark, 6%). |
| `surfaceElevated` | `surface` mixed toward white (light, 60%) or `text` (dark, 6%). |
| `surfaceFloating` | `surfaceElevated` with alpha 0.94 (light) / 0.86 (dark). |
| `textStrong` | `text` mixed toward black (light, 35%) or white (dark, 50%). |
| `textSecondary` | `text` mixed toward `background`: 25% (light) / 36% (dark). |
| `textMuted` | `text` mixed toward `background`: 42% (light) / 60% (dark). |
| `accentAlt` | `accent` mixed toward black (light, 18%) or white (dark, 20%). |
| `accentThird` | `accent` mixed toward black (light, 32%) or white (dark, 40%). |
| `accentInk` | `#0b0b0e` or `#ffffff`, whichever has higher WCAG contrast against `accent`. |
| `line` | `text` at alpha 0.10 (light) / 0.07 (dark). |
| `lineStrong` | `text` at alpha 0.18 (light) / 0.13 (dark). |
| `danger` | `#dc2626` (light) / `#f87171` (dark). |
| `warm` | `#b45309` (light) / `#e9b872` (dark). |

Derived accent helpers: `--accent-glow` and `--accent-soft` use the accent colour at low alpha (0.34 / 0.20 on light, 0.22 / 0.12 dark). On light themes, translucent glass tokens are based on white; on dark themes they are based on `text`.

## Typography

```json
"fonts": {
  "sans": "\"Inter Variable\", \"Segoe UI\", sans-serif",
  "display": "\"Instrument Serif\", Georgia, serif",
  "serif": "\"Instrument Serif\", Georgia, serif"
}
```

- `sans` sets the main UI font. If `display` is omitted, `display` also follows `sans`.
- `display` overrides headings/display text; `serif` overrides serif text.
- Each value must be 1–200 characters and may contain only letters, numbers, spaces, `_`, `.`, `,`, `'`, `"`, `+` and `-`.
- Values are ordinary CSS font-family stacks. No `url(...)`, `@import`, `var(...)` or other CSS functions.
- FreQ bundles **Inter Variable** and **Instrument Serif**. Other font names work only if installed on the device; always include sensible fallbacks such as `"Segoe UI", sans-serif` or `Georgia, serif`.

## Corner radii

```json
"radius": {
  "sm": "8px",
  "md": "12px",
  "lg": "16px",
  "xl": "22px",
  "card": "20px",
  "pill": "9999px"
}
```

Every radius is optional. Each value is a simple CSS length matching exactly:

- `0`, or
- a non-negative number of up to 4 integer digits and up to 3 decimals, followed by `px`, `rem`, `em` or `%`.

Examples: `0`, `10px`, `0.75rem`, `1.25em`, `50%`, `9999px`. Not accepted: negatives, `calc(...)`, `clamp(...)`, `vw`, `vh`, or multiple values.

## Token overrides

`tokens` lets a theme override specific FreQ CSS variables after the palette, fonts and radii have been resolved. This is optional and intended for fine-tuning. Only the exact keys below are allowed; any other key is rejected. Values are validated according to their kind and are never injected raw.

- **`color`** — same colour syntax as above, plus `transparent`; alpha is allowed here.
- **`rgb`** — an `"r, g, b"` triplet with channels 0–255, e.g. `"124, 156, 255"`.
- **`length`** — same simple lengths accepted by `radius`.
- **`font`** — same font-stack rules as `fonts`.

| Kind | Allowed token keys |
| --- | --- |
| `color` | `--danger-text`, `--warm-text`, `--text-strong`, `--bg-primary`, `--bg-deep`, `--bg-elevated`, `--surface-primary`, `--surface-elevated`, `--surface-floating`, `--accent-cyan`, `--accent-teal`, `--accent-green`, `--accent-violet`, `--accent-pink`, `--accent-warm`, `--accent-glow`, `--accent-soft`, `--accent-ink`, `--accent-vivid`, `--text-primary`, `--text-secondary`, `--text-muted`, `--line`, `--line-strong`, `--glass-subtle`, `--glass-standard`, `--glass-strong`, `--glass-floating`, `--glass-border`, `--glass-border-strong`, `--glass-highlight`, `--hover-overlay`, `--active-overlay`, `--titlebar-bg`, `--menu-bg`, `--fq-material`, `--fq-material-thick`, `--fq-separator`, `--fq-fill`, `--fq-fill-strong` |
| `rgb` | `--ink-rgb`, `--canvas-rgb`, `--accent-rgb`, `--accent-pop-rgb` |
| `length` | `--glass-blur`, `--sidebar-width`, `--playerbar-height`, `--titlebar-height`, `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`, `--radius-card`, `--radius-pill` |
| `font` | `--font-sans`, `--font-display`, `--font-serif` |

At most 80 token entries are allowed per file. Focus rings, shadows, animations and any other CSS variables are **not** token-overridable.

Example:

```json
"tokens": {
  "--accent-glow": "rgba(255, 122, 69, 0.28)",
  "--titlebar-bg": "rgba(10, 7, 7, 0.88)",
  "--sidebar-width": "248px"
}
```

Prefer the structured `colors`, `fonts` and `radius` blocks; use `tokens` only when you need an exact value that derivation would not produce.

## How a custom theme is applied

When applied, FreQ sets validated inline CSS variables on `<html>` for the full palette and derived helpers, marks the document as a custom theme, switches `color-scheme` to the theme's appearance, updates the theme colour and calls the desktop `setColorMode` bridge so native window chrome follows the theme appearance. A dedicated stylesheet loaded after the standard themes covers the few surfaces that are hard-coded outside the base token system (sidebar, dock, hero, artwork placeholders, sheets and full-screen player).

Custom themes use `data-mode="custom"` together with `data-custom-theme="true"` and `data-custom-appearance="dark" | "light"`. This deliberately bypasses the built-in light-mode stylesheets and applies custom dark/light variants instead. Switching to a built-in accent removes every injected custom variable and attribute and restores normal Dark / Light / Auto behaviour.

## Design checklist

- Start with a clear mood (for example warm ember, cold glacier, paper editorial, neon arcade) and keep the palette cohesive.
- `appearance` must match the luminance of your palette: dark canvas + light text for `"dark"`, light canvas + dark text for `"light"`.
- Check contrast: body text against `background` and `surface` at 4.5:1 or better; `accent` should stay legible both as a fill and as text/icons on dark or light surfaces.
- `accent` is used for text highlights as well as fills, so avoid accents too close in luminance to `background` or `surface`. If in doubt, choose a more saturated or brighter/darker accent and let `accentInk` (auto or explicit) handle text on top of it.
- `surface` should be distinguishable from `background` but close in luminance; let the derivation produce deeper/elevated shades unless you want precise control.
- Provide `line` / `lineStrong` only if the derived text-tinted hairlines do not suit the palette.
- Use fonts that exist on the target device, and always provide generic fallbacks.
- Keep radii consistent: `card` and `xl` usually lead, with smaller values for controls.
- Avoid overriding `--*` tokens that conflict with your `colors` block unless you intentionally want a one-off exception.

## Validation errors

Import errors are shown inline in Settings and explain what to fix, for example:

- `Not a FreQ theme file: "format" must be "freq-theme".`
- `Missing "version" (expected 1).`
- `Unknown colours key "accentColor". Allowed colours: ...`
- `colors.background must be opaque (no alpha transparency).`
- `colors.accent is not a valid colour: "...". Use #rgb, #rrggbb, rgb() or hsl().`
- `tokens.--focus-ring is not an allowed theme token. See docs/CUSTOM-THEMES.md for the supported list.`
- `That file is not valid JSON. Check for missing commas, quotes or braces.`

Nothing is saved or applied when validation fails.

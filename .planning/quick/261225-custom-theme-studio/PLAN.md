# Quick Plan: Custom Theme Studio & Extensible Theme Schema (freq-theme v2)

## Goal
Allow users to upload and interactively customize `.freq-theme.json` themes beyond base colors: custom colors, falling/rising floral & ambient particles, corner floral/seasonal/celestial/ember decorations, offline/CSP-safe typography (`sans`, `display`, `serif`, `mono`, UI scale, heading weight, letter spacing), icon packs, stroke weight/duotone styling, button shapes, active nav markers, brand badges (including sanitized raster image uploads), and atmospheric blur/glow — plus live WCAG contrast checking and 1-click JSON export in **Settings -> Custom themes**.

## Tasks
1. **Schema & Runtime (`src/services/theme.ts`)**:
   - Extend `CustomTheme` / `CustomThemeSource` to support `version: 1 | 2` while keeping v1 files (`ember-dusk.freq-theme.json`) 100% backwards-compatible.
   - Add validated optional blocks: `effects` (`preset`, `colors`, `density`, `speed`), `decor` (`type`, `petalColor`, `accentColor`, `branchColor`, `opacity`), `icons` (`style`, `shape`, `navPack`, `brandBadge`, `likedIcon`, `activePip`, `tint`, `customBrandImage`), and `atmosphere` (`glassBlur`, `ambient`), plus expanded `fonts` (`mono`, `scale`, `headingWeight`, `letterSpacing`).
   - Enforce strict CSP-safe raster validation on `customBrandImage` (`data:image/(png|jpeg|jpg|webp|gif);base64,...`, `<= 96000` chars; reject SVGs/URLs/scripts).
   - Map all v2 properties to CSS variables & `data-icon-*` / `data-active-pip` attributes in `applyCustomTheme()` and clean them up in `clearCustomProps()`.
   - Export preset catalogs, `STARTER_THEME_V2_JSON`, `themeToJson()`, `computeContrastRatio()`, `useCustomThemeConfig()`, and upgrade built-in `cherry-blossom`, `cherry-blossom-dark`, and `doomsday` seeds automatically.
2. **Built-in Themes & Docs**:
   - Update `examples/themes/cherry-blossom.freq-theme.json`, `cherry-blossom-dark.freq-theme.json`, `doomsday.freq-theme.json` to showcase v2 declarative `effects`, `decor`, and `icons`.
   - Document v2 schema, font presets, icon packs, particle presets, decor presets, and raster badge constraints in `docs/CUSTOM-THEMES.md`.
3. **Parameterized Flowers & Particle Engine**:
   - Add `'blossom'` & `'daisy'` canvas sprites in `src/services/seasonSprites.ts` and `'flowers'` preset in `src/components/seasonEffects.ts`.
   - Generalize `src/components/SakuraDecor.tsx` into a parameterized corner decor renderer (`sakura`, `roses`, `leaves`, `stars`, `embers`) with customizable colors and opacity.
   - Refactor `src/components/SeasonalOverlay.tsx` so any custom theme drives particle `effects` and corner `decor` from schema metadata instead of hardcoded IDs, while preserving Dev Mode simulator override precedence.
4. **Custom Icon System & Styling (`src/components/ThemeIconSet.tsx`, `Sidebar.tsx`, `TitleBar.tsx`, `src/styles/custom-theme.css`)**:
   - Implement unified icon resolvers (`SidebarNavIcon`, `LikedBadgeIcon`, `BrandBadgeIcon`, etc.) driven by `useCustomThemeConfig()`.
   - Style icon stroke width, duotone fill opacity, button radii, active nav pips, custom font families/scale/weights/tracking, glass blur, ambient stops, and the inline Theme Studio panel in `src/styles/custom-theme.css`.
5. **Settings Theme Studio (`src/views/SettingsView.tsx`)**:
   - Add inline **Theme Studio** editor inside **Settings -> Custom themes** (Create theme / Customize pencil button on any custom theme) with live tabs/sections for Colors (+ live WCAG contrast badge), Flowers & Effects, Fonts, and Icons (including custom PNG/WebP badge uploader), plus 1-click `.freq-theme.json` Export button on theme cards.
6. **Verification**:
   - Run Node schema/validation smoke tests covering v1 backwards-compat (`ember-dusk`), all v2 built-in JSON files, XSS/SVG rejection, contrast calculations, and font/icon/decor normalization.
   - Run `npx tsc --noEmit && npm run build`.

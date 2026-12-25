# Summary: Custom Theme Studio & Extensible Theme Schema (freq-theme v2)

## Implemented
- **Schema & Validation (`src/services/theme.ts`, `src/services/themeStudio.ts`)**:
  - Upgraded `freq-theme` validator (`normalizeThemeSource`, `parseCustomThemeFile`) to support `version: 1 | 2` while staying 100% backwards-compatible with v1 files (`examples/themes/ember-dusk.freq-theme.json`).
  - Added validated v2 blocks: `effects` (`preset`, `colors`, `density`, `speed`), `decor` (`type`, `petalColor`, `accentColor`, `branchColor`, `opacity`), `icons` (`style`, `shape`, `navPack`, `brandBadge`, `likedIcon`, `activePip`, `tint`, raster `customBrandImage`), `atmosphere` (`glassBlur`, `ambient`), plus expanded `fonts` (`mono`, `scale`, `headingWeight`, `letterSpacing`).
  - Enforced strict security checks rejecting non-raster image URLs (SVG/remote URLs), oversized raster payloads (`> 96 KB`), unknown top-level keys, and CSS injection vectors.
  - Upgraded built-in seeds (`cherry-blossom`, `cherry-blossom-dark`, `doomsday`) to declarative v2 metadata and updated their example `.freq-theme.json` files and `docs/CUSTOM-THEMES.md`.
- **Flowers, Corner Artwork & Particles (`src/services/seasonSprites.ts`, `src/components/seasonEffects.ts`, `src/components/SakuraDecor.tsx`, `src/components/SeasonalOverlay.tsx`)**:
  - Added generic 6-petal `bloom` sprite and `flowers` particle preset alongside `sakura`, `leaves`, `snow`, `stars`, `hearts`, `confetti`, `doomsday`, and `notes`.
  - Parameterized `SakuraDecor` to render `sakura`, `roses`, `leaves`, `stars`, and `embers` with configurable colors and opacity.
  - Refactored `SeasonalOverlay` to read `effects` and `decor` dynamically from the active custom theme while keeping Dev Mode simulator precedence.
- **Custom Icon Packs, Badges & Theme Studio UI (`src/components/ThemeIconSet.tsx`, `src/components/Sidebar.tsx`, `src/components/TitleBar.tsx`, `src/components/ThemeStudioPanel.tsx`, `src/views/SettingsView.tsx`, `src/styles/custom-theme.css`)**:
  - Added 5 sidebar nav icon packs (`default`, `floral`, `celestial`, `minimal`, `hazard`), stroke weights/duotone fill styles, icon button radii, active nav pip markers, liked-songs emblems, and brand badges (including resized client-side PNG/WebP/JPG upload).
  - Built inline **Theme Studio** inside **Settings -> Custom themes** with live WCAG AA contrast badges, color pickers, flower/effect controls, offline-safe font pairings, icon/badge pickers, and `.freq-theme.json` export.

## Verification
- `npx tsc --noEmit`: passed with zero errors.
- `npm run build` (`vite build` + `build:electron`): passed with zero errors.
- Standalone Node schema, DOM/CSS runtime, WCAG contrast, and security negative tests (`verify-themes-v2.mjs`): all assertions passed.

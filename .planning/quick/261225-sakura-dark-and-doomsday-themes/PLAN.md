# Quick Task 261225-sakura-dark-and-doomsday-themes: Plan

**Goal:** Add a Dark variant of Cherry Blossom (`cherry-blossom-dark`) with moonlit sakura blossoms/petals, and a Doomsday custom theme (`doomsday`) with scorched crimson-ember visuals and ash/ember particles, exporting standalone `.freq-theme.json` files and seeding both into Custom Themes.

## Changes
1. **`examples/themes/cherry-blossom-dark.freq-theme.json` & `examples/themes/doomsday.freq-theme.json`**:
   - Contrast-verified `freq-theme` v1 JSON files (`>= 5.14:1` to `17.47:1` across all surfaces/text/accents/inks).
2. **`src/services/theme.ts`**:
   - Export `CHERRY_BLOSSOM_DARK_THEME_ID` and `DOOMSDAY_THEME_ID`, and update `seedBuiltinCustomThemes()` to seed any missing theme from `[cherry-blossom, cherry-blossom-dark, doomsday]` once via `freq_seeded_custom_themes`.
3. **`src/components/seasonEffects.ts`, `src/components/SakuraDecor.tsx`, `src/components/SeasonalOverlay.tsx`, `src/styles/custom-theme.css`**:
   - Add `'doomsday'` ember/ash particle preset in `seasonEffects.ts`.
   - Adapt `SakuraDecor.tsx` for dark midnight contrast (`isLight={isLight}`).
   - Trigger `'sakura'` overlay for both Cherry Blossom light and dark, and `'doomsday'` embers for Doomsday.
   - Add scoped theme flair for `custom:cherry-blossom-dark` and `custom:doomsday` plus Hyper Mode `accent-ink` safeguard in `custom-theme.css`.
4. **Verification**:
   - Validate all 3 JSON files via `parseCustomThemeFile` and run `npx tsc --noEmit && npm run build`.

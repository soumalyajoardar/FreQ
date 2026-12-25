# Quick Task 261225-sakura-dark-and-doomsday-themes: Summary

**Status:** Complete  
**Date:** 2026-12-25

## Changes Made
- [examples/themes/cherry-blossom-dark.freq-theme.json](file:///s:/PROJECTS/WAVE/Windows/examples/themes/cherry-blossom-dark.freq-theme.json): Added dark-mode **Cherry Blossom Night** theme (`id: "cherry-blossom-dark"`, `appearance: "dark"`, `#11080e` midnight canvas, `#1c0f17` glass cards, `#faeef4` cream-blush text at `17.47:1`, `#ff6ca8` pink accent at `7.48:1`, `#240412` button ink at `7.23:1`).
- [examples/themes/doomsday.freq-theme.json](file:///s:/PROJECTS/WAVE/Windows/examples/themes/doomsday.freq-theme.json): Added **Doomsday** theme (`id: "doomsday"`, `appearance: "dark"`, `#0b0909` scorched basalt canvas, `#171211` ash surface, `#f2eae6` bone-ash text at `16.73:1`, `#ff5e36` hazard ember accent at `6.53:1`, `#1c0602` button ink at `6.42:1`, angular `6px`/`14px` radii).
- [src/services/theme.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/theme.ts): Exported `CHERRY_BLOSSOM_DARK_THEME_ID` and `DOOMSDAY_THEME_ID` and updated `seedBuiltinCustomThemes()` to seed any unseeded entry in `BUILTIN_CUSTOM_SOURCES` into Custom themes cleanly without overwriting active selections or explicit deletions.
- [src/components/seasonEffects.ts](file:///s:/PROJECTS/WAVE/Windows/src/components/seasonEffects.ts), [src/components/SakuraDecor.tsx](file:///s:/PROJECTS/WAVE/Windows/src/components/SakuraDecor.tsx), & [src/components/SeasonalOverlay.tsx](file:///s:/PROJECTS/WAVE/Windows/src/components/SeasonalOverlay.tsx): Enabled luminous falling sakura petals and adapted corner branches (`isLight`) for `cherry-blossom-dark`, and added rising embers with drifting ash (`doomsday` particle preset) for `doomsday`.
- [src/styles/custom-theme.css](file:///s:/PROJECTS/WAVE/Windows/src/styles/custom-theme.css): Added scoped washes and active sidebar pips for `custom:cherry-blossom-dark` and `custom:doomsday`, plus dark Hyper Mode button `accent-ink` contrast protection.

## Verification
- Verified all 3 `.freq-theme.json` files validate via `parseCustomThemeFile` and seed cleanly (`ALL 3 THEMES PASSED: ["custom:cherry-blossom","custom:cherry-blossom-dark","custom:doomsday"]`).
- Passed `npx tsc --noEmit && npm run build` (`vite v6.4.3`, `1990` modules transformed, `dist-electron/main.js`, `dist-electron/preload.js`).

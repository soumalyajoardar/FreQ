# Quick Task 261210-devmode-simulators: Summary

**Status:** Complete  
**Date:** 2026-12-10

## Changes Made
- [src/services/seasons.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/seasons.ts) & [src/components/SeasonalOverlay.tsx](file:///s:/PROJECTS/WAVE/Windows/src/components/SeasonalOverlay.tsx):
  - Added reactive festival simulation helpers (`SEASON_EVENTS`, `SEASON_PREVIEW_EVENT`, `SEASON_GREET_EVENT`, `getSeasonPreview`, `setSeasonPreview`, `previewSeasonGreeting`, `getSeasonStatusLine`), supporting `Auto (real date)`, `Force off` (`'off'`), and all 10 festival IDs stored cleanly in sessionStorage (keeping manual `localStorage` fallback intact).
  - Updated `SeasonalOverlay` to react immediately to `SEASON_PREVIEW_EVENT` and `SEASON_GREET_EVENT`, keep active festival simulations visible when testing, and leave annual greeting history untouched during dev simulations.
- [src/services/sourceHealth.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/sourceHealth.ts), [src/services/ytmusic.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/ytmusic.ts), [src/services/jiosaavn.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/jiosaavn.ts), [src/services/remotePlaybackProvider.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/remotePlaybackProvider.ts), [electron/main.ts](file:///s:/PROJECTS/WAVE/Windows/electron/main.ts), & [electron/preload.ts](file:///s:/PROJECTS/WAVE/Windows/electron/preload.ts):
  - Added session-scoped outage simulator controls (`SOURCE_DEFS`, `SOURCE_SIM_MODES`, `getSourceSimulations`, `setSourceSimulation`, `resetSourceSimulations`, `isSourceSimulatedDown`, `waitIfSourceDegraded`, `SOURCE_SIM_EVENT`) for `cloud`, `saavn`, and `ytdlp`.
  - Wired `checkSourceHealth` and live search/discovery/playback fallback pipelines (including `{ skipCloud?: boolean }` in `getStreamUrl`) to obey `degraded` (1.2s simulated latency) and `down` (short-circuit failover) overrides.
- [src/views/SettingsView.tsx](file:///s:/PROJECTS/WAVE/Windows/src/views/SettingsView.tsx):
  - Removed the standalone top-level `Source health` card from regular Settings.
  - Added **Sources health & outage simulator** (live health rows, `Refresh`, `Update yt-dlp`, `Reset all`, and per-source `Live | Degraded | Down` toggles) and **Festival decorations simulator** (`Auto (real date)`, `Force off`, all 10 festival buttons, `Toast on switch` toggle, and `Preview greeting` trigger) inside unlocked Developer mode.
  - Automatically resets source simulations and festival preview overrides on `Lock`, and includes active simulation state in `Dump Diagnostics`.

## Verification
- Verified `npx tsc --noEmit && npm run build` exited with code `0` (`vite v6.4.3`, `1984` modules transformed, plus `dist-electron/main.js` and `dist-electron/preload.js`).
- Verified seasonal preview (`Auto`, `'off'`, `'diwali'`) and source simulator (`down`, `checkSourceHealth`, `resetSourceSimulations`) transitions via compiled Node smoke test (`SIMULATOR CHECKS PASSED: { events: 10, dispatched: 6 }`).

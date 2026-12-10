# Quick Task 261210-devmode-simulators: Plan

**Goal:** Move Sources health out of general Settings into Developer mode, and add live Sources health outage simulators plus a Festival decorations simulator inside the unlocked Developer mode panel.

## Changes
1. **`src/services/seasons.ts` & `src/components/SeasonalOverlay.tsx`**:
   - Export `SEASON_EVENTS`, `SEASON_PREVIEW_EVENT`, `SEASON_GREET_EVENT`, `getSeasonPreview()`, `setSeasonPreview()`, `previewSeasonGreeting()`, and `getSeasonStatusLine()`.
   - Support `'off'` override (simulate non-festival day even during Dec 3 to Dec 30), `null` (Auto / real date), and any of the 10 festival IDs.
   - Update `SeasonalOverlay` `useActiveSeason` to listen to `SEASON_PREVIEW_EVENT` and `storage` for immediate live switching, avoid writing `freq_season_greeted` while previewing, render active festival previews even if the general Seasonal toggle is muted, and listen to `SEASON_GREET_EVENT` for optional greeting toast previews.
2. **`src/services/sourceHealth.ts`, `src/services/ytmusic.ts`, `src/services/jiosaavn.ts`, `src/services/remotePlaybackProvider.ts`, `electron/main.ts`, `electron/preload.ts`**:
   - Add session-scoped per-source simulator overrides (`'real' | 'degraded' | 'down'`) for `cloud`, `saavn`, and `ytdlp` in `sourceHealth.ts` (`SOURCE_DEFS`, `getSourceSimulations`, `setSourceSimulation`, `resetSourceSimulations`, `isSourceDown`, `waitIfSourceDegraded`, `SOURCE_SIM_EVENT`).
   - Honor simulated `down` and `degraded` states in `checkSourceHealth()` and across `ytmusic.ts` (Cloud API endpoints + local `yt-dlp` search), `jiosaavn.ts` (search/stream/title resolution), and `remotePlaybackProvider.ts` + `electron/main.ts` (`getStreamUrl` optional `{ skipCloud, skipLocal }` bypasses stream cache only while simulating outage so fallback chains can be tested live).
3. **`src/views/SettingsView.tsx`**:
   - Remove top-level public `Source health` section from regular Settings.
   - Keep `seasonLine` in Appearance synced via `SEASON_PREVIEW_EVENT` / `getSeasonStatusLine()`.
   - Inside unlocked Developer mode, add two dedicated sub-panels:
     - **Sources health & simulator**: Live health rows (`Cloud API`, `JioSaavn mirrors`, `YouTube extraction (yt-dlp)`), `Refresh`, `Update yt-dlp`, `Reset all`, and uniform `Live | Degraded | Down` toggles per source. Load checks automatically on unlock.
     - **Festival decorations simulator**: `Auto (real date)`, `Force off`, all 10 festival buttons with effect labels, `Show greeting on switch` toggle, and `Preview greeting` trigger.
   - Reset active source simulations and festival preview on `Lock`, and include simulation state in `Dump Diagnostics`.
4. **Verification**:
   - Run `npx tsc --noEmit` and `npm run build`, fix any issues, update `.planning/STATE.md` and `SUMMARY.md`, and commit cleanly.

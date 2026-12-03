# Quick Task 261203-startup-runtime-perf: Summary

**Status:** Complete  
**Date:** 2026-12-03

## Changes Implemented

1. **Eliminated Startup `yt-dlp.exe` Subprocess Storm & Added Persistent SWR Cache** ([`src/services/ytmusic.ts`](s:/PROJECTS/WAVE/Windows/src/services/ytmusic.ts), [`src/views/HomeView.tsx`](s:/PROJECTS/WAVE/Windows/src/views/HomeView.tsx))
   - Added `YtMusicService.searchDiscovery(query)` which uses cloud catalog first (`searchCatalog`), falls back to JioSaavn (`jioSaavnService.search`), and only invokes `yt-dlp.exe` (`searchYouTube`) if both cloud sources return nothing.
   - Bounded `getRegionalHome()` rail concurrency to 3 workers and deduplicated concurrent requests with `inflightRegionalHome`.
   - Added `localStorage` stale-while-revalidate caching (`freq_home_cache_v1` via `readCachedRegionalHome` / `getCachedMoodTracks` / `searchMoodTracks`) so cold launches render Home rails and mood artwork synchronously at 0 ms and refresh quietly in the background.
   - Split daypart Hero background JPEGs (`app_background_*.jpg`) into dynamic `import(...)` chunks (`0.10 kB` wrappers), added subtle first-launch skeleton rails, wrapped `TrackCard` in `React.memo` with stable callbacks, and memoized `preparedSections`, `albumSource`, `albumGroups`, `collage`, `heroSongs`, and `recentSlice`.

2. **Artwork Pipeline & GPU Layer Optimization** ([`src/components/SafeArtwork.tsx`](s:/PROJECTS/WAVE/Windows/src/components/SafeArtwork.tsx), [`src/components/SquareArt.tsx`](s:/PROJECTS/WAVE/Windows/src/components/SquareArt.tsx))
   - Added `quality?: 'thumb' | 'high'`, `decoding="async"`, bounded LRU `resolvedArtCache` (`Map`, max 400 entries), and `stateKey` reset on source change.
   - `'thumb'` mode (used for `SquareArt` `fit="cover"` cards) loads `mqdefault.jpg` -> `hqdefault.jpg` directly instead of hitting 404s on `maxresdefault.jpg`/`hq720.jpg` per card.
   - `SquareArt` now renders the rear blurred backdrop (`filter: blur(20px)`) only when `fit="contain"`, eliminating ~120 hidden blurred `<img />` layers across card grids, and wraps both components in `React.memo`.

3. **Library Store O(1) Lookups & Coalesced Persistence** ([`src/services/libraryStore.ts`](s:/PROJECTS/WAVE/Windows/src/services/libraryStore.ts))
   - Added `Set<string>` indexes (`likedIdSet`, `downloadedIdSet`) for O(1) `isLiked` / `isDownloaded` checks.
   - Debounced `persist()` (`250ms`) via `writePersistNow()` with `flushPersist()` wired to `pagehide`, `beforeunload`, and `visibilitychange` (`hidden`).
   - Added early-return equality guards on DSP setters to avoid redundant persistence writes and subscriber cascades.

4. **Audio Graph Lazy Impulse & Setter Short-Circuiting** ([`src/services/audioEngine.ts`](s:/PROJECTS/WAVE/Windows/src/services/audioEngine.ts))
   - Deferred `createReverbImpulse` (240k-sample convolver buffer generation) via `ensureReverbImpulse()` until `audioMode === 'SNR'` with `snrReverb > 0`.
   - Added equality guards on audio DSP setters (`setAudioMode`, `setSnrRate`, `setSnrReverb`, `setNightcoreRate`, `setBassBoost`, `setStereoWidth`, `setHdClarity`, `setSpatial`, `setEqGains`, `setBalance`, `setAutoLevel`, `setTrackTrims`).

5. **Shell Memoization, Electron Main I/O & CSS Compositing** ([`src/App.tsx`](s:/PROJECTS/WAVE/Windows/src/App.tsx), [`src/components/TitleBar.tsx`](s:/PROJECTS/WAVE/Windows/src/components/TitleBar.tsx), [`src/components/PlayerBar.tsx`](s:/PROJECTS/WAVE/Windows/src/components/PlayerBar.tsx), [`src/components/GlobalSearch.tsx`](s:/PROJECTS/WAVE/Windows/src/components/GlobalSearch.tsx), [`electron/main.ts`](s:/PROJECTS/WAVE/Windows/electron/main.ts), [`src/styles/index.css`](s:/PROJECTS/WAVE/Windows/src/styles/index.css))
   - Deferred startup `checkForUpdates()` (+4.5 s) and `updateJumpList()` (+1.5 s) off first paint; scoped `smartPlaylists` (`library`) and `duplicateGroups` (`settings`) computations to active views; skipped allocating `paletteCommands` when `isPaletteOpen === false`; wrapped `TitleBar`, `PlayerBar`, and `GlobalSearch` in `React.memo`.
   - Replaced synchronous `fs.appendFileSync`/`fs.statSync` logging in `electron/main.ts` with buffered async batching (`flushLogAsync`) and synchronous shutdown/crash flush (`flushLogSync`), opened window with `show: false` -> reveal on `ready-to-show` (with a 1500 ms safety timeout), and deferred startup `refreshJumpList()` by 2 s.
   - Removed full-viewport `mix-blend-mode: overlay` on `.fq-grain`, removed nested `backdrop-filter` on `.fq-scrubber-track` and `.fq-scrubber-thumb`, and added `content-visibility: auto; contain-intrinsic-size: auto 295px;` on `.fq-view > .fq-section` plus `overscroll-behavior` containment on `.fq-scroll` / `.fq-rail`.

## Verification
- `cmd.exe /c "npx tsc --noEmit && npm run build"`: Passed (0 TS errors; `dist/` UI build and `dist-electron/main.js` + `dist-electron/preload.js` completed cleanly).

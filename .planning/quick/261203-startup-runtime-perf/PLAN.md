# Quick Task 261203-startup-runtime-perf: Startup & Runtime Performance Optimizations

**Goal:** Eliminate cold-start CPU/process storms, synchronous disk/IPC stalls, redundant artwork 404/blur passes, and unnecessary React/CSS re-renders so FreQ Windows launches and runs smoothly like Spotify / YouTube Music without breaking any existing feature.

## Plan

### Task 1: Home Discovery Pipeline & Persistent SWR Cache
- **Files:** `src/services/ytmusic.ts`, `src/views/HomeView.tsx`
- **Changes:**
  - Add `searchDiscovery(query)` in `ytmusic.ts`: catalog-first (`searchCatalog`), falling back to `jioSaavnService.search`, and only falling back to `searchYouTube` (`yt-dlp.exe`) if both return nothing — never spawning parallel `yt-dlp.exe` processes on cold-start Home rails when catalog results exist.
  - Add `localStorage` stale-while-revalidate cache (`freq_home_cache_v1`) with `readCachedRegionalHome(region)` and `getCachedMoodTracks(query)` helpers plus bounded concurrency (3 concurrent rail fetches) inside `getRegionalHome`.
  - Initialize `HomeView` `sections` and `moodTracks` synchronously from cache for instant 0ms cold-start Home rendering, dynamically `import(...)` only the active daypart background JPEG instead of eagerly loading all 4 (~4.8 MB), add subtle skeleton placeholder cards for first-ever cold launch, wrap `TrackCard` in `React.memo`, and memoize `albumGroups`, `collage`, `heroSongs`, and section `songs` with stable callbacks.

### Task 2: Artwork Pipeline & GPU Layer Reduction
- **Files:** `src/components/SafeArtwork.tsx`, `src/components/SquareArt.tsx`
- **Changes:**
  - Add `quality?: 'thumb' | 'high'` prop (default `'high'` on `SafeArtwork`; `'thumb'` from `SquareArt` when `fit === 'cover'`), `decoding="async"`, bounded `resolvedArtCache` (`Map`, max 400 entries), stage reset when `src`/`videoId` changes, and skip `maxresdefault`/`hq720` 404 waterfalls on `'thumb'` cards.
  - In `SquareArt`, only mount the blurred rear `<SafeArtwork>` (`filter: blur(20px)`) when `fit === 'contain'` (when `fit === 'cover'`, the foreground covers 100% anyway). Wrap both `SafeArtwork` and `SquareArt` in `React.memo`.

### Task 3: Library Persistence, Lookup & Audio Graph Lazy-Init
- **Files:** `src/services/libraryStore.ts`, `src/services/audioEngine.ts`
- **Changes:**
  - In `libraryStore.ts`, maintain O(1) `likedIdSet` and `downloadedIdSet` `Set<string>` indexes synced with `likedTracks`/`downloaded`, debounce `persist()` (`250ms` coalesced writes + `flushPersist()` on `pagehide`/`beforeunload`/`visibilitychange` hidden), and skip `persist()`/`notify()` on unchanged DSP setter calls.
  - In `audioEngine.ts`, lazy-create `convolverNode.buffer` (`createReverbImpulse`) only when `audioMode === 'SNR'` with `snrReverb > 0` instead of generating 240k samples synchronously on first play in Normal/Nightcore mode; add early-return equality guards on DSP setters.

### Task 4: App Shell Memoization, Main Process I/O & CSS Compositing
- **Files:** `src/App.tsx`, `src/components/TitleBar.tsx`, `src/components/PlayerBar.tsx`, `src/components/GlobalSearch.tsx`, `electron/main.ts`, `src/styles/index.css`
- **Changes:**
  - Defer `checkForUpdates()` (~4.5s) and `updateJumpList` (~1.5s) off initial paint; guard `smartPlaylists` (`currentView === 'library'`) and `duplicateGroups` (`currentView === 'settings'`); memoize `paletteCommands` (empty when `!isPaletteOpen`); wrap `TitleBar`, `PlayerBar`, and `GlobalSearch` in `React.memo`.
  - In `electron/main.ts`, replace synchronous `fs.appendFileSync`/`fs.statSync` in `log()` with buffered async writes + sync flush on `will-quit`, defer `refreshJumpList()` by 2s on startup, and open window with `show: false` -> `maximize(); show();` on `ready-to-show` (with 1500ms safety show timeout) while preserving Hyper Mode recovery.
  - In `src/styles/index.css`, remove `mix-blend-mode: overlay` from `.fq-grain`, remove nested `backdrop-filter` from `.fq-scrubber-track` and `.fq-scrubber-thumb`, add `content-visibility: auto; contain-intrinsic-size: auto 295px;` on `.fq-view > .fq-section`, and `overscroll-behavior: contain;` on `.fq-scroll` and `.fq-rail`.

## Verification
- `cmd.exe /c npx tsc --noEmit` passes with zero errors.
- `cmd.exe /c npm run build` succeeds cleanly.
- Pre-existing untracked workspace files remain untouched.

# Quick Task 261205-themes-artists-colors-xmas: Plan

**Goal:** Confirm integrity of Claude's `freq-reviewed.zip` changes in the current build, and deliver:
1. Theme selector (`Dark`, `Light`, `Auto (device)`) synced smoothly with Windows OS appearance and `Ctrl+K` Command Palette.
2. Expanded 18-preset accent palette with vivid HSL chromatic tuning so colors genuinely pop in Light theme.
3. Spotify-style Artist pages (`ArtistDetailView`, `ArtistLocalView`, `ArtistsView`) with full-bleed blurred hero banner, verified badge, Follow persistence, Top 5 "See more" Popular table with hover play & inline heart, Discography tabs, About card, and clickable artist names app-wide.
4. Toggleable Christmas Special snowfall + animated Snowman & Buddy overlay (`ChristmasOverlay.tsx`) respecting Hyper Mode, Low-Power Mode, and Light/Dark contrast.

## Steps
1. Audit & verify all `freq-reviewed.zip` changes in workspace (atomic library save, `.bak` recovery, permissions allow-list, nav guard, stdout/stderr download progress, offline `@fontsource` fonts, `player_skip`, `playbackManager.warmTracks`, `window-state.json`, `refresh.css`).
2. Upgrade `src/services/theme.ts`, `src/styles/light.css`, `electron/main.ts`, `electron/preload.ts`, and light-mode contrast details across chrome (`TitleBar`, `PlayerBar`, `HomeLyricsRail`, `SearchView`, `SettingsView`): 18 accent presets, HSL vivid light-theme transform + `--accent-pop-rgb`, Electron `nativeTheme` system sync, and vibrant Light UI accents.
3. Add persisted `followedArtists` to `src/services/libraryStore.ts`, upgrade `ArtistDetailView.tsx`, `ArtistLocalView.tsx`, `ArtistsView.tsx`, `Sidebar.tsx`, and `src/styles/index.css` into a Spotify-grade Artist experience, and wire clickable artist links across `HomeView`, `SearchView`, `PlaylistDetailView`, `AlbumDetailView`, `PlayerBar`, `NowPlayingModal`, and `App.tsx`.
4. Build `src/components/ChristmasOverlay.tsx` (mode-adaptive 60 FPS canvas snow + animated SVG snowman & buddy + corner snowbanks/twinkle) wired in `App.tsx`, Settings → Appearance, and Command Palette.
5. Run `cmd.exe /c "npx tsc --noEmit && npm run build"`, inspect git status/diff cleanly, and report verified integrity & feature checks.

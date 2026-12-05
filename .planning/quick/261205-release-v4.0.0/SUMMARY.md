# Quick Task 261205-release-v4.0.0: Summary

**Status:** Complete  
**Date:** 2026-12-05  
**Version:** `4.0.0`

## Release Highlights
- Theme mode selector: Dark, Light, and Auto (system appearance sync) in Settings > Appearance, synced with native titlebar and window backdrop.
- 18 accent themes with Light-mode HSL calibration (`Electric Blue`, `Crimson Red`, `Tangerine`, `Mint Green`, `Lavender`, `Hot Pink`, `Cobalt Indigo`, `Sunburst Gold`, `Hot Fuchsia` added alongside existing accents).
- Spotify-style Artist pages (`ArtistDetailView`, `ArtistLocalView`, `ArtistsView`) with blurred hero banner, monthly listeners, Follow toggle, Popular tracks, Discography filter pills, related artists, About section, Sidebar `Artists` tab, and clickable artist links.
- Christmas Special snow overlay toggle (6-point snowflakes, warm corner holiday lights, interactive wobbling snowmen) in Settings > Appearance.
- Edge-to-edge flush layout and Light-theme visual fixes removing dark tints on buttons, chips, pills, scrubbers/timelines, dock glow, PartyView cards, Hyper Mode controls, and the full-screen Player Screen blur while preserving hero/canvas/lyrics dark readability.

## Verification
- Verified `CHANGELOG[0].version === package.json version === '4.0.0'` and `getPendingReleaseNotes('4.0.0')` gating (`3.3.8 -> 4.0.0`).
- Ran `npx tsc --noEmit` and `npm run dist`, generating `release/FreQ.Setup.4.0.0.exe`, `release/FreQ-Portable-4.0.0.exe`, `release/FreQ.Setup.4.0.0.exe.blockmap`, and `release/latest.yml`.
- Copied all four assets to `s:\PROJECTS\WAVE\freq release\`, pushed `master` and tag `v4.0.0`, created GitHub Release `v4.0.0`, and verified uploaded release assets.

# Quick Task 261211-release-v4.1.4: Summary

**Status:** Complete  
**Date:** 2026-12-11  
**Version:** `4.1.4` (`e910680`)  
**Release URL:** https://github.com/soumalyajoardar/FreQ/releases/tag/v4.1.4

## Release Highlights
- **Fixed broken playback & skip loops across songs**: Priority-aware `MAX_YTDLP_STREAM_CONCURRENCY = 2` stream extraction queue (`electron/main.ts`), progressive non-H.264/non-HLS audio format filtering, clean fallbacks (`music.youtube.com`, `--force-ipv4`, bundled `yt-dlp`), and serialized `<audio>` error & alternate-upload recovery (`src/App.tsx`).
- **Improved JioSaavn fallback reliability**: HTTPS normalization, `320kbps` availability guard, `artistMap.primary_artists` matching, and 120s mirror cooldowns (`electron/main.ts`, `src/services/jiosaavn.ts`).
- **Cleaner Discord Rich Presence in parties**: Comma-separated party names only without `Host:` / `Listeners:` prefixes (`electron/discordRpc.ts`), live listener rename sync (`src/services/partyService.ts`), and prominent **Make host** controls (`src/views/PartyView.tsx`, `src/components/PartyModal.tsx`).
- **Appearance settings polish**: Removed verbose description text under **Settings > Appearance > Seasonal effects** (`src/views/SettingsView.tsx`).

## Verification
- Verified `CHANGELOG[0].version === package.json.version === VERSION === '4.1.4'` and `getPendingReleaseNotes('4.1.4')` gating (`4.1.3 -> 4.1.4` surfacing, same-build suppression, and `setJustUpdatedFlag`).
- Verified `tsc --noEmit` (renderer & Electron TS files), `npm.cmd run build`, `verify-party-fixes.mjs`, and headless Electron 45.7.0 playback harness (`verify-playback-fixes.cjs`).
- Built `npm.cmd run dist` producing `FreQ.Setup.4.1.4.exe` (`137,041,921` bytes), `FreQ-Portable-4.1.4.exe` (`136,720,075` bytes), `FreQ.Setup.4.1.4.exe.blockmap` (`143,935` bytes), and `latest.yml` (`337` bytes).
- Copied all 4 assets to `S:\PROJECTS\WAVE\freq release\`, pushed `master` (`e910680`) + `v4.1.4`, and published + verified GitHub Release `v4.1.4`.

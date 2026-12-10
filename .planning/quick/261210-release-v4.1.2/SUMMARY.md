# Quick Task 261210-release-v4.1.2: Summary

**Status:** Complete  
**Date:** 2026-12-10  
**Version:** `4.1.2` (`1159785`)

## Release Highlights
- Fixed many songs failing as "Song unavailable" after `yt-dlp` auto-updated to `2026.12.06`: replaced the crashing `player_skip=webpage,configs` fast attempt with default multi-client extraction, progressive non-HLS stream filtering (`protocol!=m3u8`), and fail-fast handling for removed videos so alternate lookup starts immediately.
- Fixed alternate-upload searches and multi-platform playlist imports cancelling their own parallel queries, added title/artist verification on JioSaavn fallback lookups, and automatically healed or cleared previously flagged playlist tracks once working uploads resolve.
- Includes the Windows taskbar and Alt-Tab logo identity fix (`4.1.2`).

## Verification
- Verified `CHANGELOG[0].version === package.json version === '4.1.2'` and `getPendingReleaseNotes('4.1.2')` gating (`4.1.1 -> 4.1.2` and `4.1.2+d790360 -> 4.1.2+newsha`).
- Ran `npx tsc --noEmit` and `npm run dist`, producing `release/FreQ.Setup.4.1.2.exe`, `release/FreQ-Portable-4.1.2.exe`, `release/FreQ.Setup.4.1.2.exe.blockmap`, and `release/latest.yml`.
- Copied all four assets to `s:\PROJECTS\WAVE\freq release\`, updated `master` and tag `v4.1.2`, and updated GitHub Release `v4.1.2` with matching release highlights and verified assets.

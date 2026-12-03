# Quick Task 261203-release-v3.3.6: Summary

**Status:** Complete  
**Date:** 2026-12-03  
**Version:** `3.3.6`

## Release Highlights
- Eliminated cold-launch `yt-dlp.exe` subprocess storms via cloud-first `searchDiscovery`, bounded 3-worker Home rail concurrency, and `localStorage` SWR caching (`freq_home_cache_v1`).
- Loaded only the active daypart Home hero background dynamically, added first-launch skeleton rails, and memoized Home rail cards/sections and album groups.
- Sped up grid artwork with `mqdefault`/`hqdefault` fast path for compact cards, bounded resolved-URL caching, single-image cover cards without hidden blurs, and `decoding="async"`.
- Added O(1) liked/downloaded `Set` lookups, 250 ms debounced disk persistence with lifecycle flush, lazy SnR reverb impulse generation, and no-op guards across DSP setters.
- Buffered async main-process logging, window reveal on `ready-to-show`, deferred updater/Jump List startup calls, view-scoped heavy memos, memoized chrome components, offscreen `content-visibility: auto`, and flattened nested scrubber blurs.

## Verification
- Verified `CHANGELOG[0].version === package.json version === '3.3.6'`, descending `CHANGELOG` ordering, and `getPendingReleaseNotes('3.3.6')` gating for upgrading installs.
- Ran `npx tsc --noEmit` and `npm run dist`, generating `release/FreQ.Setup.3.3.6.exe`, `release/FreQ-Portable-3.3.6.exe`, `release/FreQ.Setup.3.3.6.exe.blockmap`, and `release/latest.yml`.
- Copied release artifacts to `s:\PROJECTS\WAVE\freq release\`, pushed commit + tag `v3.3.6` to `origin`, and published GitHub Release `v3.3.6` with matching highlights and verified uploaded assets.

# Quick Task 261204-release-v3.3.7: Summary

**Status:** Complete  
**Date:** 2026-12-04  
**Version:** `3.3.7`

## Release Highlights
- Retuned `bassNode` (`58 Hz lowshelf`, up to `+20 dB`) and `bassPunchNode` (`95 Hz peaking`, `Q = 0.85`, up to `+14 dB`) for deeper sub-bass and stronger kick impact.
- Replaced linear `0.55x` broadband headroom attenuation with a `4 dB` knee (`-Math.min(10, Math.max(0, totalBoost - 4) * 0.42)`), preserving full low-end body under default and QHD 4D presets.
- Retuned `limiterNode` (`threshold: -1.5`, `knee: 8`, `ratio: 12`, `attack: 0.010`, `release: 0.12`, `finalGain: 0.96`) so kick-drum transients hit cleanly without clipping or pumping.
- Ensured `initAudioGraph()` invokes `applyAudioFlavor(this.audioMode)` immediately.

## Verification
- Verified `CHANGELOG[0].version === package.json version === '3.3.7'` and `getPendingReleaseNotes('3.3.7')` gating (`3.3.6 -> 3.3.7`).
- Ran `npx tsc --noEmit` and `npm run dist`, generating `release/FreQ.Setup.3.3.7.exe`, `release/FreQ-Portable-3.3.7.exe`, `release/FreQ.Setup.3.3.7.exe.blockmap`, and `release/latest.yml`.
- Copied all four artifacts to `s:\PROJECTS\WAVE\freq release\`, pushed commit + tag `v3.3.7`, and published/verified GitHub Release `v3.3.7`.

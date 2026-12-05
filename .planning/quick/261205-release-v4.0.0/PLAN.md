# Quick Task 261205-release-v4.0.0: Plan

**Goal:** Release FreQ Desktop `v4.0.0` with Light/Dark/Auto theme selector, 18 vivid accent themes, Spotify-style Artist pages, Christmas overlay, edge-to-edge flush layout, and Light theme visual fixes.

## Steps
1. Bump `package.json` and `package-lock.json` to `4.0.0`, and prepend `4.0.0` (`2026-12-05`) notes to `src/data/changelog.ts`.
2. Verify `CHANGELOG[0].version === package.json version === '4.0.0'`, `getPendingReleaseNotes` gating (`3.3.8 -> 4.0.0`), and `npx tsc --noEmit`.
3. Commit release metadata on `master`, run `npm run dist`, and verify `release/` assets (`FreQ.Setup.4.0.0.exe`, `FreQ-Portable-4.0.0.exe`, `FreQ.Setup.4.0.0.exe.blockmap`, `latest.yml`).
4. Copy artifacts to `s:\PROJECTS\WAVE\freq release\`, tag `v4.0.0`, push `master` + tag `v4.0.0`, create GitHub Release `v4.0.0` with matching release highlights, and verify uploaded release assets.

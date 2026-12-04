# Quick Task 261204-release-v3.3.7: Plan

**Goal:** Release FreQ Desktop `v3.3.7` with the restored punchy bass, headroom knee, and limiter transient tuning.

## Steps
1. Bump `package.json` to `3.3.7` and prepend `3.3.7` (`2026-12-04`) notes to `src/data/changelog.ts`.
2. Verify `getPendingReleaseNotes` gating (`3.3.6 -> 3.3.7`) and run `npx tsc --noEmit`.
3. Commit release metadata on `master`, run `npm run dist`, verify `release/` assets, and copy them to `s:\PROJECTS\WAVE\freq release\`.
4. Push `master` + tag `v3.3.7`, create GitHub Release `v3.3.7` with matching highlights, and verify uploaded assets.

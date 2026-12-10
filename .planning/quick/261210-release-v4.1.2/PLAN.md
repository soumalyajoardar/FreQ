# Quick Task 261210-release-v4.1.2: Plan

**Goal:** Build and publish the updated `v4.1.2` GitHub release of FreQ Desktop incorporating the unavailable songs and extraction fixes alongside the `4.1.2` taskbar icon fix.

## Steps
1. Update the top `4.1.2` (`2026-12-10`) entry in `src/data/changelog.ts` to cover both the unavailable-track/extraction/recovery fixes and the taskbar icon fix.
2. Verify `CHANGELOG[0].version === package.json version === '4.1.2'`, `getPendingReleaseNotes` gating (`4.1.1 -> 4.1.2` and `4.1.2` build respin), and `npx tsc --noEmit`.
3. Commit release metadata on `master`, run `npm run dist`, and verify `release/` assets (`FreQ.Setup.4.1.2.exe`, `FreQ-Portable-4.1.2.exe`, `FreQ.Setup.4.1.2.exe.blockmap`, `latest.yml`).
4. Copy artifacts to `s:\PROJECTS\WAVE\freq release\`, force-update tag `v4.1.2`, push `master` + `v4.1.2`, update GitHub Release `v4.1.2` notes and assets (`--clobber`), and verify via `gh release view v4.1.2`.

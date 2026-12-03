# Quick Task 261203-release-v3.3.6: Plan

**Goal:** Release FreQ Desktop `v3.3.6` with the startup and runtime performance optimizations cleanly packaged, copied to `freq release`, and published to GitHub Releases.

## Steps
1. Bump `package.json` version to `3.3.6` and prepend `3.3.6` (`2026-12-03`) release notes to `src/data/changelog.ts` (`CHANGELOG`).
2. Verify `getPendingReleaseNotes` (`src/data/changelog.ts`) gating and `CHANGELOG` ordering, plus run `npx tsc --noEmit`.
3. Commit release metadata on `master` before building so Vite `__BUILD_ID__` captures the release commit SHA.
4. Run `npm run dist`, verify `release/` assets (`FreQ.Setup.3.3.6.exe`, `FreQ-Portable-3.3.6.exe`, `FreQ.Setup.3.3.6.exe.blockmap`, `latest.yml`), copy them into `s:\PROJECTS\WAVE\freq release\`, push `master` + tag `v3.3.6`, and publish the GitHub Release via `gh release create v3.3.6` with matching release highlights.

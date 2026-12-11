---
slug: 261211-release-v4.1.3
date: 2026-12-11
status: in_progress
---

# Quick Plan: Release FreQ Desktop v4.1.3

1. Bump `package.json`, `package-lock.json`, and `VERSION` to `4.1.3`, and prepend the `4.1.3` entry to `src/data/changelog.ts`.
2. Verify `getPendingReleaseNotes('4.1.3')` gating and `tsc --noEmit`.
3. Commit release prep changes cleanly before packaging so `__BUILD_ID__` captures the `v4.1.3` commit SHA.
4. Run `npm run dist`, copy `FreQ.Setup.4.1.3.exe`, `FreQ-Portable-4.1.3.exe`, `.blockmap`, and `latest.yml` to `S:\PROJECTS\WAVE\freq release\`.
5. Push commit + `v4.1.3` tag and publish GitHub Release `v4.1.3` with matching highlights and verified assets.

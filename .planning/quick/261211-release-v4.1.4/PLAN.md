---
slug: 261211-release-v4.1.4
date: 2026-12-11
status: in_progress
---

# Quick Plan: Release FreQ Desktop v4.1.4

1. Update Discord RPC party formatting (`electron/discordRpc.ts`) to list comma-separated names only without `Host:` / `Listeners:` labels, and remove the seasonal effects description in `src/views/SettingsView.tsx`.
2. Bump `VERSION`, `package.json`, `package-lock.json` to `4.1.4`, prepend the `4.1.4` changelog entry covering playback, Discord RPC/Pass host, and Settings changes, and verify `getPendingReleaseNotes('4.1.4')`.
3. Run TypeScript checks, `npm run build`, party/Discord verification, and headless Electron playback tests cleanly.
4. Commit tracked changes before packaging so `__BUILD_ID__` reflects the `v4.1.4` commit SHA, run `npm run dist`, copy installers + blockmap + `latest.yml` to `S:\PROJECTS\WAVE\freq release\`, push `master` + `v4.1.4` tag, and publish + verify GitHub Release `v4.1.4`.

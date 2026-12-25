# STATE.md — Current Project State

> **Active Phase**: `Phase 1: Project Scaffolding & Desktop Shell`
> **Milestone**: `v1.0.0 Desktop MVP`
> **Last Status Update**: 2026-12-25

## Current Context
- `S:\PROJECTS\WAVE\Android` analyzed thoroughly (FreQ Android architecture, UI design system, audio flavors, LRCLIB synced lyrics, AutoplayEngine, and YTMusic backend).
- User selected Electron + Vite + React with Liquid-Glass design and local yt-dlp audio stream extraction.
- Workspace initialized with git repo, `.gsd/SPEC.md`, `.gsd/ARCHITECTURE.md`, `.gsd/ROADMAP.md`.
- Next immediate action: Scaffold the Electron + Vite + React desktop application in `S:\PROJECTS\WAVE\Windows` (done).

## Quick Metrics
- Total Phases: 6
- Completed Phases: 0
- Active Phase: Phase 1
- Blockers: None

## Quick Tasks Completed
| Slug | Date | Status | Description |
|------|------|--------|-------------|
| 261114-pne-listen-together-party | 2026-11-14 | complete | Listen Together (Party System) |
| 261121-win-fixes-vtsl-devmode | 2026-11-21 | complete | Audio device dedup, post-update changelog fix, enhanced stereo widener, Developer Mode, VTSL simulation |
| 261128-web-publish-freq-site | 2026-11-28 | complete | Publish FreQ website landing page to GitHub Pages |
| 261203-fix-hyper-alt-tab-blackout | 2026-12-03 | complete | Fix Hyper Mode Alt+Tab black-screen bug on Windows |
| 261203-startup-runtime-perf | 2026-12-03 | complete | Startup & runtime performance optimizations (discovery SWR cache, artwork, DSP/store, Electron I/O, CSS compositing) |
| 261203-release-v3.3.6 | 2026-12-03 | complete | Release FreQ Desktop v3.3.6 (build installers, copy to freq release, push tag & publish GitHub Release) |
| 261204-restore-punchy-bass | 2026-12-04 | complete | Retune sub/kick punch shelves, headroom curve, and limiter attack in audioEngine.ts |
| 261204-release-v3.3.7 | 2026-12-04 | complete | Release FreQ Desktop v3.3.7 (build installers, copy to freq release, push tag & publish GitHub Release) |
| 261205-themes-artists-colors-xmas | 2026-12-05 | complete | Verify reviewed build + Dark/Light/Auto theme, 18 pop colors, Spotify-style artist pages, and Christmas snow/snowmen |
| 261205-flush-shell-light-dock | 2026-12-05 | complete | Remove outer shell padding/island borders and bottom dark tint in light theme |
| 261205-fix-light-tints | 2026-12-05 | complete | Fix light-theme dark tints on buttons, timelines, PartyView, Hyper mode, and Player screen blur |
| 261205-release-v4.0.0 | 2026-12-05 | complete | Release FreQ Desktop v4.0.0 (changelog, dist installers, freq release sync, tag & GitHub Release) |
| 261210-fix-unavailable-songs | 2026-12-10 | complete | Fix yt-dlp 2026.12.06 player_skip extraction failures, search self-abort, Saavn mismatch, and auto-heal recovery |
| 261210-release-v4.1.2 | 2026-12-10 | complete | Release FreQ Desktop v4.1.2 on GitHub (changelog, dist installers, freq release sync, tag & GitHub Release) |
| 261210-devmode-simulators | 2026-12-10 | complete | Move Source health into Developer mode and add live Sources health & Festival decorations simulators |
| 261210-tob-party-discord-rpc-layout-and-host-handof | 2026-12-10 | complete | Party Discord RPC layout (song, artist, host & listeners) and host handoff |
| 261211-import-hyper-mode-animation | 2026-12-11 | complete | Import new WAAPI Hyper Mode animation from zip without overwriting existing files |
| 261211-release-v4.1.3 | 2026-12-11 | complete | Release FreQ Desktop v4.1.3 (changelog, dist installers, freq release sync, tag & GitHub Release) |
| 261211-fix-discord-line3-and-pass-host | 2026-12-11 | complete | Make Discord RPC party roster visible on card and add prominent Pass host UI + name sync |
| 261211-fix-broken-playback-recovery | 2026-12-11 | complete | Fix yt-dlp queue saturation, format selector, JioSaavn cooldowns, and audio recovery race |
| 261211-release-v4.1.4 | 2026-12-11 | complete | Release FreQ Desktop v4.1.4 (changelog, dist installers, freq release sync, tag & GitHub Release) |
| 261225-revert-bpm-player-bg | 2026-12-25 | complete | Undo beat-reactive Now Playing background and restore blurred album-artwork backdrop |
| 261225-cherry-blossom-theme | 2026-12-25 | complete | Cherry Blossom pink custom theme with falling petals, sakura flowers, branches, and light-theme contrast fixes |
| 261225-sakura-dark-and-doomsday-themes | 2026-12-25 | complete | Add Cherry Blossom Night (dark) and Doomsday custom themes with JSON files, embers/petals, and WCAG contrast verification |
| 261225-discord-rpc-toggle | 2026-12-25 | complete | Add persistent Discord Rich Presence toggle in Settings -> Desktop integration |
| 261225-custom-theme-studio | 2026-12-25 | complete | Upgrade custom themes to freq-theme v2 (colors, flowers, effects, fonts, icons, Theme Studio UI) |
| 261225-avengers-doomsday-and-minecraft-themes | 2026-12-25 | complete | Rebuild Avengers: Doomsday (emerald/steel) and add Minecraft v2 built-in themes + JSON files |

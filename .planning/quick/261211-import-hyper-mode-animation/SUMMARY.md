---
slug: 261211-import-hyper-mode-animation
date: 2026-12-11
status: complete
---

# Summary: Import Hyper Mode Animation from Zip

Imported only the new Hyper Mode activation/deactivation animation from `freq-hyper mode animation.zip` into `S:\PROJECTS\WAVE\Windows`, leaving all unrelated/stale repository files in the zip unapplied.

## Modified Files
- `src/components/HyperModeOverlay.tsx` — Replaced `.fq-hyper-surge` full-screen DOM/CSS animation with the Web Animations API `HyperFx` shockwave ring + button pulse + confirmation HUD (`.fq-hx*`) that originates from `.fq-hyper-btn`.
- `src/services/powerMode.ts` — Added shared `HYPER_TIMING` (`entering: { flip: 480, total: 1300 }`, `exiting: { flip: 260, total: 960 }`), `hyperTimeScale()` (`localStorage.freq_hyper_timescale`), and updated `applyHyper` / `triggerHyperMode` while preserving `forceCompositorRepaint`, battery saver, and focus/visibility handling.
- `src/styles/index.css` — Replaced legacy `.fq-hyper-surge` / `@keyframes fqSurge*` CSS rules with static `.fq-hx*` styles (including `html[data-mode='light']` vignette/flash variants and `.fq-hyper-btn.is-transitioning`).

## Verification
- Diff check against `freq-4.1.0.zip` confirmed only the Hyper Mode transition files (and release metadata) changed in `freq-hyper mode animation.zip`; stale copies of `App.tsx`, `partyService.ts`, `discordRpc.ts`, `Sidebar.tsx`, `changelog.ts`, etc. were excluded.
- Grep across `src/` confirmed zero leftover `fq-hyper-surge`, `fq-surge`, `fqSurge`, `HYPER_ENTER_MS`, or `HYPER_EXIT_MS` references.
- CSS selector parity check confirmed all 19 `.fq-hx*` class tokens used by `HyperModeOverlay.tsx` exist in `src/styles/index.css`.
- `node .\node_modules\typescript\bin\tsc --noEmit`: passed (exit code `0`).
- `npm.cmd run build` (`vite build` + `esbuild` Electron main/preload): passed (exit code `0`, `1984` modules built).

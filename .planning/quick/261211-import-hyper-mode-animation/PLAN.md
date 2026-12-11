---
slug: 261211-import-hyper-mode-animation
date: 2026-12-11
status: complete
---

# Quick Plan: Import Hyper Mode Animation from Zip

## Objective
Isolate and import only the new Web Animations API Hyper Mode enter/exit transition from `freq-hyper mode animation.zip` into `S:\PROJECTS\WAVE\Windows` while discarding stale copies of existing repository files bundled inside the archive.

## Changes
1. Diff `freq-hyper mode animation.zip` against `freq-4.1.0.zip` and `S:\PROJECTS\WAVE\Windows` to isolate animation-only changes.
2. Replace `src/components/HyperModeOverlay.tsx` with the WAAPI shockwave + confirmation HUD (`HyperFx`, `.fq-hx*`).
3. Update `src/services/powerMode.ts` with `HYPER_TIMING`, `hyperTimeScale()`, `prefersReducedMotion()`, and `applyHyper()`/`triggerHyperMode()` while retaining existing Windows power/compositor repaint logic.
4. Replace legacy `.fq-hyper-surge` / `@keyframes fqSurge*` rules in `src/styles/index.css` with static `.fq-hx*` styles (retaining `.fq-hyper-btn.is-transitioning`).
5. Run `tsc --noEmit` and `npm run build`, and verify zero stale `fq-hyper-surge` references and full `.fq-hx*` class coverage.

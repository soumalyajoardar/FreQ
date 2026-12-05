# Quick Task 261205-fix-light-tints

## Goal
Eliminate dark/black tints in Light theme across buttons/chips/pills, timeline & slider scrubbers (normal and Hyper Mode), bottom dock glow, Party controls, and the full-screen Player screen blurred-artwork backdrop.

## Tasks
1. Remove inline dark tint overlay on `PlayerBar` quality chip and update `PartyView` dark translucent blocks to `--ink-rgb` subtle tints.
2. Move `NowPlayingModal` inline black backdrop/vignette/scrim/button/popover/drawer colors to semantic CSS classes (`is-canvas-mode`, `.np-*`) so Dark mode and Video Canvas keep their look while Light mode uses a bright frosted blurred-artwork player screen without black tint.
3. Update `src/styles/index.css` (`.np-*` dark defaults matching previous inline styles) and `src/styles/light.css` (frosted white buttons/chips/pills/back/card-play/atmos-pad, borderless/shadowless light scrubbers + white scrubber thumb + hover states, luminous dock glow, light Player screen, and `fq-hyper` Light mode overrides).
4. Verify with `npx tsc --noEmit && npm run build` and commit cleanly.

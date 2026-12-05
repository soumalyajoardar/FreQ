# Quick Task Summary: 261205-fix-light-tints

## Outcome
Fixed Light-theme dark/black tint bugs across buttons/chips/pills, timeline & slider scrubbers (normal and Hyper Mode), dock glow, PartyView cards/toggles, and the full-screen Player Screen blurred-artwork backdrop.

## Files Changed
- [src/components/PlayerBar.tsx](file:///s:/PROJECTS/WAVE/Windows/src/components/PlayerBar.tsx): Removed inline `rgba(var(--ink-rgb), 0.035)` dark tint background overlay on the `QHD 4D` / `HD 3D` quality chip so CSS Light mode rules apply cleanly.
- [src/components/NowPlayingModal.tsx](file:///s:/PROJECTS/WAVE/Windows/src/components/NowPlayingModal.tsx): Replaced hardcoded dark `#07070a` backdrop, dimmed `brightness(0.58)` filter, `rgba(0,0,0,0.42)` vignette, `rgba(7,7,10,0.28)` scrim, inline dark icon/play/sleep/flavor/queue/badge/title styles with semantic CSS classes (`.fq-np-root`, `.is-canvas-mode`, `.is-lyrics-mode`, `.np-*`).
- [src/views/PartyView.tsx](file:///s:/PROJECTS/WAVE/Windows/src/views/PartyView.tsx): Replaced hardcoded `rgba(0, 0, 0, ...)` containers on the privacy pill switch, current-track banner, and create-room banner row with subtle `rgba(var(--ink-rgb), ...)` surfaces.
- [src/styles/index.css](file:///s:/PROJECTS/WAVE/Windows/src/styles/index.css): Added `.fq-np-root` / `.np-*` Dark-mode and Hyper-mode default rules matching prior visuals without regression.
- [src/styles/light.css](file:///s:/PROJECTS/WAVE/Windows/src/styles/light.css):
  - Overrode `.fq-btn`, `.fq-btn-ghost`, `.fq-icon-btn`, `.fq-mini-btn`, `.fq-chip`, `.fq-topbar-party`, `.fq-back`, `.fq-discog-pill`, `.fq-card-play`, `.fq-mini-play`, `.fq-flavor`, `.fq-sidebar-collapse`, `.fq-search input`, `.fq-filter`, `.fq-set-row`, `.fq-set-icon`, and `.fq-atmos-pad` with luminous frosted-white Light surfaces and soft slate shadows (ordered before `.fq-btn-primary` / `.fq-btn-accent` / `.fq-play-btn`).
  - Removed dark borders, dark groove inset shadows, dark hover top lines, and dark radial thumb rings on `.fq-scrubber-track`, `.fq-scrubber-fill`, `.fq-scrubber-thumb`, and `.fq-scrubber.is-active` states.
  - Softened `.fq-dock-glow` (`brightness(1.42)`, `opacity: 0.10`) so dark album covers do not grey out the white dock.
  - Styled non-canvas, non-lyrics `.fq-np-root` with a bright porcelain base, vibrant softened blurred artwork (`brightness(1.12) saturate(1.42); opacity: 0.62`), luminous white vignette and frosted scrim (`rgba(255, 255, 255, 0.34)`), dark ink title/icons, and light Up Next / Sleep / Flavor surfaces while keeping Video Canvas and LyricalStage on dark overlay tokens.
  - Expanded `html[data-mode='light'].fq-hyper` selectors (including `:hover`, `.fq-icon-btn`, `.fq-chip`, `.fq-mini-btn`, `.fq-back`, `.fq-discog-pill`, `.fq-btn-primary:hover`, and scrubbers) so Hyper Mode stays bright in Light theme.
  - Restored translucent white-on-dark glass buttons, ghost buttons, icon buttons, chips, and Hyper Mode dark glass controls inside dark-scrimmed hero banners and overlay containers (`.fq-hero`, `.fq-artist-hero`, `.fq-np-root.is-canvas-mode`, `.fq-np-root.is-lyrics-mode`), fixing white-on-white invisible `Shuffle something` / `Shuffle` buttons on Light theme heroes.

## Verification
- Ran `npx tsc --noEmit && npm run build` (`vite v6.4.3` 1979 modules + `esbuild` Electron main/preload bundle) -> exited with code `0`.

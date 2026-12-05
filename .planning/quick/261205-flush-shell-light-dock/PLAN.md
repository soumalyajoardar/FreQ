# Quick Task 261205-flush-shell-light-dock: Plan

**Goal:** Remove floating outer chrome padding/gaps/rounded island borders and eliminate the bottom darkish gradient tint underneath the dock in Light theme.

## Changes
1. [index.css](file:///s:/PROJECTS/WAVE/Windows/src/styles/index.css): Set `.fq-body` (`gap: 0; padding: 0`), flush `.fq-sidebar` (`border-radius: 0; border: 0; border-right: 1px solid var(--line)`), flush `.fq-main` (`border-radius: 0; border: 0; background: transparent`), flush `.fq-dock-wrap` (`padding: 0; background: transparent`), and flush `.fq-dock` (`border-radius: 0; border: 0; border-top: 1px solid var(--line); box-shadow: none`). Switch `.fq-output-menu` & `.fq-suggest` to `var(--menu-bg)`.
2. [refresh.css](file:///s:/PROJECTS/WAVE/Windows/src/styles/refresh.css): Remove `.fq-dock` dark top drop-shadow and align `--playerbar-height` (`84px` / `76px` compact) cleanly with flush `.fq-dock`.
3. [light.css](file:///s:/PROJECTS/WAVE/Windows/src/styles/light.css): Replace shadowed floating panel styles with flush translucent glass surfaces and clear `.fq-dock-wrap` background.
4. [ChristmasOverlay.tsx](file:///s:/PROJECTS/WAVE/Windows/src/components/ChristmasOverlay.tsx): Anchor snowdrifts and snowmen cleanly on top of the flush bottom player bar (`bottom: var(--playerbar-height, 84px)`).

# Quick Task 261225-cherry-blossom-theme: Plan

**Goal:** Design and ship a pink, feminine Cherry Blossom custom theme (`custom:cherry-blossom` + `examples/themes/cherry-blossom.freq-theme.json`) complete with animated falling cherry blossom petals, 5-petal sakura flowers, delicate branch decor, and WCAG AA+ verified contrasts across every app surface.

## Changes
1. **`examples/themes/cherry-blossom.freq-theme.json` & `src/services/theme.ts`**:
   - Author the Cherry Blossom palette (`#fdf2f6` blush canvas, `#fff8fb` pearl-pink cards, `#ffffff` elevated surfaces, `#311221` deep plum-rose ink, `#c01863` sakura-magenta accent, `#ffffff` button ink, `Instrument Serif` + `Inter Variable`, rounded corners).
   - Seed `cherry-blossom` once into custom themes via `freq_seeded_custom_themes` (and activate on initial seed so opening FreQ showcases it immediately while preserving user overrides/deletions thereafter).
2. **`src/styles/custom-theme.css`**:
   - Fix custom light theme contrasts across all interactive and media surfaces that previously missed `light.css` parity: `.fq-btn`, `.fq-btn-primary`, `.fq-btn-ghost`, `.fq-icon-btn`, `.fq-mini-btn`, `.fq-chip`, `.fq-chip-accent`, `.fq-topbar-party`, `.fq-back`, `.fq-discog-pill`, `.fq-scrubber-*`, `.fq-ambient`, `.fq-nav.is-active`, `.fq-playlist-row.is-active`, `.fq-panel`, `.fq-set-section`, `.fq-hero` / `.fq-hero-scrim` / `.fq-hero-sub`, `.fq-artist-hero-bg` / `.fq-artist-hero-scrim` / `.fq-artist-display-title` / `.fq-artist-verified-badge` / `.fq-artist-follow-btn`, `.fq-cmdk-panel`, `.fq-np-root.is-lyrics-mode`, and `html.fq-hyper` light mode overrides.
   - Add dedicated subtle sakura blush styling scoped to `html[data-accent='custom:cherry-blossom']`.
3. **`src/services/seasonSprites.ts`, `src/components/seasonEffects.ts`, `src/components/SakuraDecor.tsx`, `src/components/SeasonalOverlay.tsx`**:
   - Add crisp cached `'sakuraPetal'` and `'sakuraFlower'` 5-petal canvas sprites and `'sakura'` particle layer definition.
   - Create `SakuraDecor.tsx` with vector cherry blossom corner branches above the player dock (non-blocking `pointer-events: none`, subtle occasional blossom sway, honors reduced-motion).
   - Wire `SeasonalOverlay.tsx` to `THEME_EVENT` + custom light appearance detection so selecting Cherry Blossom blossoms live with petals and flowers (while still allowing Dev Mode festival simulator overrides).
4. **Verification**:
   - Validate `cherry-blossom.freq-theme.json` with `parseCustomThemeFile` and verify all WCAG contrast ratios cleanly.
   - Run `npx tsc --noEmit && npm run build` and record GSD summary.

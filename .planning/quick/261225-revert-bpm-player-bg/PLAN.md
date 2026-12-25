# Quick Task 261225-revert-bpm-player-bg: Plan

**Goal:** Undo the OpenCode/DeepSeek beat-reactive rainbow background ("Party Mode") on the Now Playing screen and restore the original blurred album-artwork player background cleanly, without touching Custom Theme Import from `v4.2.3`.

## Changes
1. Restore `src/components/NowPlayingModal.tsx` to `9aa4742` (removing `PartyPopper`, `useTrackBpm`, `partyMode` state, `.np-beat-bg` overlay, and `is-party-mode` class while keeping `.np-atmosphere` blurred artwork backdrop).
2. Remove `import './styles/player-beats.css';` from `src/main.tsx`.
3. Remove `tempoBuf` and `sampleTempoEnergy()` from `src/services/audioEngine.ts` (keeping `getBeatLevel()` and existing audio FX intact).
4. Remove the dead files added for the beat background: `src/services/beatTempo.ts`, `src/services/tempoEstimate.ts`, `src/styles/player-beats.css`.
5. Update `CHANGELOG[0]` (`4.2.3`) in `src/data/changelog.ts` to keep the custom-theme release items and remove the beat-background / Party Mode notes.
6. Run `npx tsc --noEmit && npm run build`, record `SUMMARY.md` and `.planning/STATE.md`, and commit cleanly.

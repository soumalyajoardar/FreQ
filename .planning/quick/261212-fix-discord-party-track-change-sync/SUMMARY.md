# Quick Task 261212-fix-discord-party-track-change-sync: Summary

**Status:** Complete  
**Date:** 2026-12-12

## Root Causes Fixed
1. **Stale Discord track state after failed/throttled RPC writes**: `desiredTrackId` in `electron/discordRpc.ts` was updated before `setActivity` succeeded, causing transient Discord IPC rejections or >256-char artwork URLs to permanently suppress subsequent retries for the new song.
2. **Suppressed presence during track transitions & premature old-audio play on guests**: `src/App.tsx` skipped `updateDiscordPresence` while `isTrackLoading` or `isTransitioningRef.current` was true even when switching to a different song, and guest `case 'track'` triggered `audioEngine.play()` before `handlePlayTrack` finished replacing the audio source.
3. **Missed QoS 0 `TRACK_CHANGE` recovery in Listen Together**: `src/services/partyService.ts` now carries `currentTrack` on `HEARTBEAT` and emits `TRACK_SYNC_REQUEST` when `TIMELINE_SYNC` reports a new `currentTrackId`, letting guests heal missed track switches automatically.

## Changes Made
- [electron/discordRpc.ts](file:///s:/PROJECTS/WAVE/Windows/electron/discordRpc.ts): Added `sanitizeArtworkKey` (256-char cap + YouTube `hqdefault.jpg` / `freq_logo` fallback), `buildTrackSignature` (`id|title|artist|imageKey`), confirmed vs desired tracking (`lastTrackSignature` vs `desiredTrackSignature`), automatic `freq_logo` fallback if primary artwork fails `setActivity`, and 2s retry timer on transient RPC errors.
- [src/App.tsx](file:///s:/PROJECTS/WAVE/Windows/src/App.tsx): Added `lastRpcTrackIdRef` to immediately publish new tracks (thumbnail, title, artists, party roster) during loading/transitions, and restricted synchronous `audioEngine.play()` in guest `case 'track'` to same-track resyncs.
- [src/services/partyService.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/partyService.ts): Included `currentTrack` on `HEARTBEAT`, added `TIMELINE_SYNC` / `HEARTBEAT` track-change detection with throttled `TRACK_SYNC_REQUEST` -> `TRACK_CHANGE` recovery.

## Verification
- `node .\node_modules\typescript\bin\tsc --noEmit` (renderer and `electron/main.ts`, `electron/preload.ts`, `electron/discordRpc.ts`): exited `0`.
- `npm.cmd run build`: exited `0`.
- `verify-party-fixes.mjs`: printed `ALL PARTY & DISCORD VERIFICATION CHECKS PASSED` (verified `sanitizeArtworkKey`, artwork fallback on failed `setActivity`, `desiredTrackSignature` non-poisoning on transient IPC throttling followed by successful `Song Beta` delivery, live rename/host transfer, and `TIMELINE_SYNC` -> `TRACK_SYNC_REQUEST` missed track recovery).

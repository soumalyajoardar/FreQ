# Quick Task 261210-fix-unavailable-songs: Summary

**Status:** Complete  
**Date:** 2026-12-10

## Changes Made
- [electron/main.ts](file:///s:/PROJECTS/WAVE/Windows/electron/main.ts):
  - Replaced broken `youtube:player_client=android;player_skip=webpage,configs` `fastAttempt` (which crashed 100% of tracks on `yt-dlp 2026.12.06` with `cannot access local variable 'new_player_ytcfg'`) with `--no-warnings` multi-client default extraction (`22000ms` timeout) paired with clean fallbacks and non-HLS progressive format filtering (`protocol!=m3u8` / `manifest.` URL exclusion).
  - Added fail-fast handling (`isPermanentUnavailableError`) for dead/private/removed video errors so fallback search starts immediately without waiting ~23s on futile retries, and recorded `noteYtDlpOutcome` once per track resolution.
  - Updated `resolveCanvasVideoUrl` to prefer `--no-warnings` before `android`.
  - Updated `search-tracks` to accept `{ interactive?: boolean }`, keeping search-bar typing cancellation isolated while queueing non-interactive alternate-upload and playlist-import searches (`concurrency = 2`) without aborting each other.
- [electron/preload.ts](file:///s:/PROJECTS/WAVE/Windows/electron/preload.ts): Added `{ interactive?: boolean }` to `searchTracks`.
- [src/services/remotePlaybackProvider.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/remotePlaybackProvider.ts): Avoided a duplicate `/api/playback/{id}` roundtrip when Electron `getStreamUrl` is present (adding a 3.5s AbortController timeout if used without Electron).
- [src/services/jiosaavn.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/jiosaavn.ts): Added title, artist, and variant mismatch validation to `resolveStreamByTitle` so JioSaavn returns only true song matches.
- [src/services/ytmusic.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/ytmusic.ts): Marked interactive `searchMerged` lookups `{ interactive: true }`, kept batch `importPlaylistLink` searches non-aborting, and added explicit `searchYouTube` fallback in `resolveExternalTrack`.
- [src/services/libraryStore.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/libraryStore.ts): Added `healPlaylistTrack` to heal previously broken/unavailable playlist entries when a working upload resolves.
- [src/App.tsx](file:///s:/PROJECTS/WAVE/Windows/src/App.tsx): Fixed `resolveAlternateUpload` cancelling its own primary search, integrated verified JioSaavn + dead-ID session cache (`deadTrackIdsRef`), allowed re-trying valid-ID `unavailable` tracks with automatic playlist healing on success, evicted cached streams across all `<audio>` retry attempts, and skipped offline `markTrackUnavailable` writes.

## Verification
- Verified `npx tsc --noEmit && npm run build` exited with code `0` (`vite v6.4.3`, `1984` modules, plus `esbuild` main and preload bundles).
- Verified progressive `251|https` format extraction across both `2026.08.19` and `2026.12.06` `yt-dlp.exe` binaries.
- Verified dead catalog IDs failed fast (`2907-3536ms`, `permFailFast: true`) and recovered exact official uploads with `HTTP 206` (`DL3rVAk0cM4` -> `zlMzSnlN5cw` "The Town", `Pld1d5Lrvb4` -> `wAYJQbT7PCA` "Like Me", `ahTCY6593HM` -> `bjHf7a9Gidc` "The Resistance").

# Quick Task 261211-fix-broken-playback-recovery: Summary

**Status:** Complete  
**Date:** 2026-12-11

## Root Causes Diagnosed
1. **Unthrottled `yt-dlp.exe` cold spawns starved active playback**: Running 8 simultaneous `yt-dlp 2026.12.06` PyInstaller spawns timed out 32/32 tracks at 10s, whereas concurrency=2 succeeded on 107/108 unique library tracks, 30/30 catalog search tracks, and 40/40 diverse genre/artist tracks.
2. **Dead fallback extractors and unplayable `<audio>` formats**: In `yt-dlp 2026.12.06`, `android`, `ios`, `mweb`, `tv`, `tv_simply`, `web_safari`, and `web_embedded` all failed even on playable tracks (`BddP6PYo2gs`), while `android_vr` selected muxed `video/mp4` (`itag 18`) which Electron 45.7.0 rejected with `MEDIA_ELEMENT_ERROR: Format error`.
3. **`<audio>` error timer race and direct-load failure bypass**: When `audioEngine.loadAndPlay()` failed on a resolved URL, `App.tsx` skipped at 400ms and marked the track unavailable immediately, racing `audioEngine.onError`'s 900ms retry timer without retrying local extraction or alternate uploads inline.
4. **JioSaavn mirror stalls & noisy artist attribution**: Community mirrors (`saavn.sumit.co` HTTP 429, `saavn.dev` connection errors) slowed misses, and direct JioSaavn results used `subtitle` (`Artist - Album`) before `artistMap.primary_artists` and upgraded URLs without checking `320kbps !== 'false'`.

## Changes Made
- [electron/main.ts](file:///s:/PROJECTS/WAVE/Windows/electron/main.ts): Added priority-aware `MAX_YTDLP_STREAM_CONCURRENCY = 2` stream queue (`runWithYtDlpStreamSlot` / `promoteYtDlpStream`), tightened `AUDIO_FORMAT_SELECTOR` to progressive non-H.264/non-HLS audio, replaced broken `2026.12.06` client fallbacks with `music.youtube`, `--force-ipv4`, and `resolveBundledYtDlp()`, and updated `saavnUpgradeUrl`/`saavnShape`/`saavn-stream` (`https://` normalization, `320kbps` guard, `artistMap.primary_artists`).
- [electron/preload.ts](file:///s:/PROJECTS/WAVE/Windows/electron/preload.ts), [playbackSourceResolver.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/playbackSourceResolver.ts), [remotePlaybackProvider.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/remotePlaybackProvider.ts), [playbackManager.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/playbackManager.ts): Propagated `{ background: true }` priority hints from hover/next/playlist warmups.
- [src/services/jiosaavn.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/jiosaavn.ts): Added 120s per-mirror failure cooldown in `fetchJson` and HTTPS URL normalization (`normalizeSaavnMediaUrl`).
- [src/App.tsx](file:///s:/PROJECTS/WAVE/Windows/src/App.tsx): Guarded `audioEngine.onError` against running while `loadingRef.current` is active, tracked/cleared `errorRetryTimerRef`, and added serialized direct re-extraction (`attemptDirectStart` with cache invalidation) + 2-pass alternate-upload playback recovery inside `handlePlayTrack`.

## Verification
- `node .\node_modules\typescript\bin\tsc --noEmit` (renderer) and `tsc --noEmit` on `electron/main.ts`, `electron/preload.ts`, `electron/discordRpc.ts`: exited `0`.
- `npm.cmd run build`: exited `0` (`vite build` + `esbuild` `dist-electron/main.js` & `dist-electron/preload.js`).
- `verify-party-fixes.mjs`: printed `ALL PARTY & DISCORD VERIFICATION CHECKS PASSED`.
- Headless Electron 45.7.0 (`verify-playback-fixes.cjs`): 6/6 foreground+background priority burst passed (`fg` jumped ahead of queued `bg`), `android_vr` `video/mp4` rejected cleanly, JioSaavn shaped URLs/artists clean, and `visionos-webm`, `yt-140-m4a`, `saavn-0-uZZrFMgL`, `saavn-1-VuP29CHp` all played & sought in `<audio crossOrigin="anonymous">` + `AudioContext` with `consoleErrors: []`.

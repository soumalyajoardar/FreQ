# Quick Task 261210-fix-unavailable-songs: Plan

**Goal:** Eliminate false "Song unavailable" failures across YouTube Music extraction, JioSaavn matching, alternate-upload recovery, playlist imports, and persistent library unavailability flags.

## Root Causes Verified
1. `electron/main.ts` `fastAttempt` passed `youtube:player_client=android;player_skip=webpage,configs`, which fails 100% of tracks on self-updated `yt-dlp 2026.12.06` (`ERROR: cannot access local variable 'new_player_ytcfg'`) and fails format lookup on several tracks on `2026.08.19`, wasting ~3.5s, poisoning `ytDlpStats`, and squeezing fallback timeouts.
2. When catalog tracks return removed/region-locked YouTube IDs (`Video unavailable. This video is not available`), sequential `fallbackAttempts` burn ~23s before failing instead of failing fast into fallback search, and `-f ba/ba*` lacked an explicit non-HLS (`protocol!=m3u8`) preference.
3. `App.tsx` `resolveAlternateUpload` fired `searchTracks(query)` and `searchTracks(titleOnly)` concurrently while `ytmusic.ts` `importPlaylistLink` fired 6 parallel `searchTracks` calls; `main.ts` `search-tracks` aborted any non-matching active search, cancelling `"Title Artist"` and concurrent playlist-import queries.
4. `jioSaavnService.resolveStreamByTitle` returned the first result with `mediaUri` without verifying title/artist match, risking mismatched songs.
5. `App.tsx` permanently saved `unavailable: true` via `markTrackUnavailable` on transient failures, refused to re-attempt valid-ID `unavailable` tracks on retry, and did not heal saved playlist tracks when `resolveAlternateUpload` found a working upload.

## Changes
1. `electron/main.ts` & `electron/preload.ts`:
   - Use `--no-warnings` default extraction as primary local racer (with non-HLS format filter and `22000ms` timeout), clean fallbacks (`music.youtube.com`, `android`, `ios`, `mweb,android`), fast short-circuit on permanent video-unavailable errors, `.m3u8` URL rejection, and single-per-track `noteYtDlpOutcome` accounting.
   - Add `{ interactive?: boolean }` to `search-tracks` so only interactive UI keystrokes abort previous interactive searches; non-interactive lookups (`resolveAlternateUpload`, `importPlaylistLink`, `searchDiscovery`) run queued (`concurrency = 2`) without aborting each other.
2. `src/services/jiosaavn.ts`:
   - Validate title/artist match (and reject unrequested karaoke/remix/instrumental/cover variants) in `resolveStreamByTitle`.
3. `src/services/ytmusic.ts`, `src/views/SearchView.tsx`, `src/components/GlobalSearch.tsx`:
   - Route `searchMerged` with `{ interactive: true }` and `search`/`searchDiscovery`/`importPlaylistLink` non-interactively; add YouTube fallback inside `resolveExternalTrack` when catalog returns dead/missing hits.
4. `src/services/libraryStore.ts` & `src/App.tsx`:
   - Add `healUnavailableTrack` in `libraryStore` to clear `unavailable` or update a healed ID/artwork across saved playlists.
   - In `resolveAlternateUpload`, do not double-fire self-cancelling `searchTracks` calls; search `"Title Artist"` + catalog + JioSaavn cleanly, skip known-dead IDs, and fall back to title-only search if needed.
   - Retry valid-ID `track.unavailable` tracks directly before alternate upload (healing on success), evict broken URLs on every `<audio>` error retry, attempt alternate upload before skipping on playback error, and avoid marking tracks unavailable when offline/aborted.

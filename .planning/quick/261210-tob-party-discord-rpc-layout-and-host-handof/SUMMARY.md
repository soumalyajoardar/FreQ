---
quick_id: 261210-tob
slug: party-discord-rpc-layout-and-host-handof
date: 2026-12-10
status: complete
---

# Quick Task 261210-tob: Party Discord RPC Layout & Host Handoff — Summary

**Status:** Complete  
**Date:** 2026-12-10

## Changes Made
- [electron/discordRpc.ts](file:///s:/PROJECTS/WAVE/Windows/electron/discordRpc.ts):
  - Added `hostName?: string` and `listeners?: string[]` to `DiscordActivityPayload['party']` plus exported `formatPartyRoster(party)` (`Host: <host> • Listeners: <names>` or `Host: <host>`, clamped to 128 chars).
  - Updated in-party `applyActivity` layout so `details` (line 1) shows the song title, `state` (line 2) shows the artist name (`(Paused)` when paused), and `largeImageText` (line 3) shows `formatPartyRoster(party)` (while keeping party size/privacy in `smallImageText` and Discord `Join` / `partyConfig` intact).
  - Updated `applyPartyIdle` `largeImageText` to `formatPartyRoster(party)` and tracked `lastPartyRosterKey` + `lastIsHost` in `partyChanged` so host transfers and roster updates refresh Discord presence immediately.
- [src/services/partyService.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/partyService.ts) & [src/services/audioEngine.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/audioEngine.ts):
  - Added monotonic `hostEpoch`, `'hostChanged'` sync event, and `transferHost(targetMemberId)` on `PartyService`.
  - Broadcasts `HOST_TRANSFER` over MQTT, stops the outgoing host's heartbeat, promotes the target listener (`isHost = true`, starts heartbeat, updates recent party record, sends immediate confirming `HEARTBEAT`), and reconciles `members` + `isHost` across all peers (including `broadcastStateSync()` on `JOIN_REQUEST` / `MEMBER_LEAVE` and self-healing `HEARTBEAT` epoch checks).
  - Cleared `targetSyncTime` inside `audioEngine.setSyncRateMultiplier(1.0)` when returning to `1.0x`.
- [src/App.tsx](file:///s:/PROJECTS/WAVE/Windows/src/App.tsx), [src/views/PartyView.tsx](file:///s:/PROJECTS/WAVE/Windows/src/views/PartyView.tsx), & [src/components/PartyModal.tsx](file:///s:/PROJECTS/WAVE/Windows/src/components/PartyModal.tsx):
  - Tracked reactive `isPartyHost` and `partyMembers` state in `App.tsx`, consolidated Discord party payload creation into `buildDiscordPartyPayload()`, updated `MiniPlayer` / `PlayerBar` guest locks reactively, and handled `hostChanged`, `memberJoined`, and `memberLeft` events before the guest-only playback sync guard (resetting guest drift rate when promoted to host).
  - Added a `Make host` control alongside Kick on listener cards in `PartyView.tsx` and `PartyModal.tsx`.

## Verification
- `node .\node_modules\typescript\bin\tsc --noEmit`: exited with code `0`.
- `node .\node_modules\typescript\bin\tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --skipLibCheck electron/discordRpc.ts electron/main.ts electron/preload.ts`: exited with code `0`.
- `npm.cmd run build`: exited with code `0` (`vite v6.4.3`, `1984` modules transformed, plus `dist-electron/main.js` and `dist-electron/preload.js`).
- Compiled Node unit test (`verify-party-rpc.mjs`): `ALL VERIFICATION CHECKS PASSED` — verified solo vs. party Discord RPC 3-line formatting, 128-char clamping, host-handoff change detection, `JOIN_REQUEST` -> `MEMBERS_UPDATE` roster sync, `transferHost()` across 3 simulated MQTT peers (including sequential transfers and invalid-target guards), and `hostEpoch` stale-heartbeat rejection + missed-transfer recovery.

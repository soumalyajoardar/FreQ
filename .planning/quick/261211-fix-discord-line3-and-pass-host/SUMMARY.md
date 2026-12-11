---
slug: 261211-fix-discord-line3-and-pass-host
date: 2026-12-11
status: complete
---

# Summary: Fix Discord RPC Party Roster Visibility & Pass Host UI Discovery

## Root Causes
1. **Discord RPC party roster visibility (`electron/discordRpc.ts`)**: Discord's `SET_ACTIVITY` protocol only displays `details` and `state` as visible text lines inside the activity card body; `largeImageText` renders strictly as a hover tooltip over the cover image. Putting `Host` and `Listeners` only in `largeImageText` made them invisible on the Discord card unless hovered.
2. **Pass host discoverability (`PartyView.tsx`, `PartyModal.tsx`, `partyService.ts`)**: Host handoff only appeared on non-host listener cards inside the lower `People in the room` grid as a subtle `Make host` chip, with no header control in the active room bar, no waiting hint when alone, and no live broadcast when editing display names inside an active room (`MEMBER_RENAME`).

## Changes Made
- [electron/discordRpc.ts](file:///S:/PROJECTS/WAVE/Windows/electron/discordRpc.ts): Added `formatPartyState()` so party `state` visibly displays artists followed by `Host: <host> • Listeners: <names>` within 128 chars, added `statusDisplayType: 2` (`DETAILS`) so compact member-list/status displays the song title, updated `applyPartyIdle()` `state` to show the live roster too, and kept `formatPartyRoster()` in `largeImageText` for full hover details.
- [src/services/partyService.ts](file:///S:/PROJECTS/WAVE/Windows/src/services/partyService.ts): Updated `setMyName()` immutably and added `MEMBER_RENAME` broadcast/sync so live display name changes reflect immediately in party rooms and Discord RPC.
- [src/views/PartyView.tsx](file:///S:/PROJECTS/WAVE/Windows/src/views/PartyView.tsx) & [src/components/PartyModal.tsx](file:///S:/PROJECTS/WAVE/Windows/src/components/PartyModal.tsx): Added a top-level **Pass host** button (direct 1-click pass for 1 listener, inline listener picker for 2+ listeners, clear waiting state when alone) in the active room host bar, widened member grid cards (`310px` min), and relabeled the card button **Pass host** with higher contrast.

## Verification
- `node .\node_modules\typescript\bin\tsc --noEmit` (renderer + Electron `discordRpc.ts`, `main.ts`, `preload.ts`): passed (`0`).
- `npm.cmd run build` (`vite build` + `esbuild`): passed (`0`, `1984` modules bundled into `dist/` and `dist-electron/`).
- `verify-party-fixes.mjs`: `ALL PARTY & DISCORD VERIFICATION CHECKS PASSED` (verified `formatPartyState`, 128-char clamping, `statusDisplayType: 2`, `applyActivity` / `applyPartyIdle` payloads, live `MEMBER_RENAME` propagation, and `transferHost()`).

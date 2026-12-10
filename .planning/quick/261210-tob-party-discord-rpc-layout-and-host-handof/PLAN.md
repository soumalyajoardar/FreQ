# Quick Task 261210-tob: Party Discord RPC Layout & Host Handoff

**Goal:** When listening in a party, display the song title on line 1, artists on line 2, and host + listener names on line 3 of Discord Rich Presence; and allow the current party host to pass host control to any listener in the room.

## Changes
1. **`electron/discordRpc.ts`**:
   - Extend `DiscordActivityPayload['party']` with `hostName?: string` and `listeners?: string[]`.
   - Add exported `formatPartyRoster(party)` helper (`Host: <host> • Listeners: <a, b>` or `Host: <host>`, clamped to 128 chars).
   - Update `applyActivity` in-party layout so `details` (line 1) is the song title, `state` (line 2) is the artist name (with `(Paused)` suffix when paused), and `largeImageText` (line 3) is `formatPartyRoster(party)`, while keeping party size/privacy in `smallImageText` and keeping Discord `Join` / `partyConfig` intact.
   - Update `applyPartyIdle` `largeImageText` to `formatPartyRoster(party)` and track `lastPartyRosterKey` / `lastIsHost` in `partyChanged` so host handoffs and roster updates refresh Discord presence immediately.
2. **`src/services/partyService.ts` & `src/services/audioEngine.ts`**:
   - Add monotonic `hostEpoch`, `'hostChanged'` sync event, and `transferHost(targetMemberId)` method on `PartyService`.
   - Broadcast `HOST_TRANSFER` over MQTT, stop old host heartbeat, start new host heartbeat, and reconcile `members` + `isHost` across all peers (including `broadcastStateSync()` on `JOIN_REQUEST`/`MEMBER_LEAVE` and self-healing `members` + `hostEpoch` in `HEARTBEAT`).
   - Clear `targetSyncTime` inside `audioEngine.setSyncRateMultiplier(1.0)` when returning to 1.0x.
3. **`src/App.tsx`, `src/views/PartyView.tsx`, & `src/components/PartyModal.tsx`**:
   - Track reactive `partyMembers` and `isPartyHost` state in `App.tsx`, pass full party roster (`hostName`, `listeners`) via shared `buildDiscordPartyPayload()` helper to Discord RPC, and re-run presence sync on any roster or host change.
   - Handle `hostChanged` (and member join/leave toasts) cleanly in `App.tsx` regardless of current host status, resetting guest drift multiplier when promoted to host and locking/unlocking controls immediately.
   - Add a `Make host` control next to Kick on non-host listener cards in `PartyView.tsx` (and `PartyModal.tsx`).
4. **Verification**:
   - Run `npx tsc --noEmit` and `npm run build`, plus automated Node unit tests covering Discord RPC payload formatting/change detection and `PartyService` host handoff & epoch reconciliation.

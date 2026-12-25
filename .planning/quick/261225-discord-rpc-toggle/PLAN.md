# Quick Task 261225-discord-rpc-toggle: Plan

**Goal:** Add a persistent **Discord Rich Presence** toggle in **Settings -> Desktop integration**, backed by `freq_desktop_prefs.json` and `DiscordRpcManager` so users can enable or disable Discord status sharing anytime without losing state across restarts.

## Changes
1. **`electron/preload.ts`, `electron/main.ts`, `electron/discordRpc.ts`**:
   - Add `discordRpcEnabled: boolean` (default `true`) to `DesktopPrefs`, `DEFAULT_DESKTOP_PREFS`, and `normalizeDesktopPrefs`.
   - Avoid auto-connecting Discord RPC before `loadDesktopPrefs()` in `app.whenReady()`, then sync `discordRpcManager.setEnabled(desktopPrefs.discordRpcEnabled)` on startup and whenever `desktop-set-prefs` updates it.
   - Ensure `DiscordRpcManager.setEnabled(false)` clears active presence cleanly and stops reconnect/AFK timers, `poke()` respects `isEnabled`, and `setEnabled(true)` starts the AFK timer and connects or refreshes presence immediately.
2. **`src/App.tsx`**:
   - Include `discordRpcEnabled: true` in `DEFAULT_DESKTOP_PREFS`, gate Discord RPC presence updates and AFK pokes on `desktopPrefs.discordRpcEnabled`, and pass `discordRpcEnabled` into `SettingsView`.
3. **`src/views/SettingsView.tsx` & `src/views/PartyView.tsx`**:
   - Add a **Discord Rich Presence** switch row in Settings -> **Desktop integration** showing live connection state (`Connected`, `Waiting for Discord`, or `Off` via `getDiscordStatus`) cleanly in Dark, Light, and Custom themes.
   - Update `PartyView` status line so disabled RPC reads `"Discord: turned off in Settings"` instead of `"Discord: not connected"`.
4. **Verification**:
   - Run `npx tsc --noEmit && npm run build`, verify DiscordRpcManager toggle behavior via compiled Node test, record `SUMMARY.md` & `.planning/STATE.md`, and commit cleanly.

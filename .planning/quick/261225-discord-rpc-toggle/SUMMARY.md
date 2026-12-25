# Quick Task 261225-discord-rpc-toggle: Summary

**Status:** Complete  
**Date:** 2026-12-25

## Changes Made
- [electron/preload.ts](file:///s:/PROJECTS/WAVE/Windows/electron/preload.ts), [electron/main.ts](file:///s:/PROJECTS/WAVE/Windows/electron/main.ts), & [electron/discordRpc.ts](file:///s:/PROJECTS/WAVE/Windows/electron/discordRpc.ts):
  - Added `discordRpcEnabled: boolean` (default `true`) to `DesktopPrefs`, `DEFAULT_DESKTOP_PREFS`, and `normalizeDesktopPrefs` (`freq_desktop_prefs.json`).
  - Changed `discordRpcManager` initialization to `autoConnect: false` so it never connects before `loadDesktopPrefs()` in `app.whenReady()`, then syncs `discordRpcManager.setEnabled(desktopPrefs.discordRpcEnabled)` on launch and inside `desktop-set-prefs` / `discord-set-enabled`.
  - Updated `DiscordRpcManager.setEnabled` and `poke()` so disabling RPC immediately clears active presence and stops AFK/reconnect timers, and re-enabling starts the AFK loop and connects/restores status cleanly.
- [src/App.tsx](file:///s:/PROJECTS/WAVE/Windows/src/App.tsx): Added `discordRpcEnabled: true` to `DEFAULT_DESKTOP_PREFS`, gated `updateDiscordPresence` and `pokeDiscordPresence` effects on `desktopPrefs.discordRpcEnabled`, and passed `discordRpcEnabled` into `SettingsView`.
- [src/views/SettingsView.tsx](file:///s:/PROJECTS/WAVE/Windows/src/views/SettingsView.tsx) & [src/views/PartyView.tsx](file:///s:/PROJECTS/WAVE/Windows/src/views/PartyView.tsx):
  - Added a **Discord Rich Presence** switch row under **Desktop integration** showing live status (`Connected`, `Waiting for Discord`, `Off`, or `Desktop app only`).
  - Updated `PartyView` status copy and type signature so disabled Discord RPC displays `"Discord: turned off in Settings"`.

## Verification
- Passed compiled Node check (`DISCORD RPC MANAGER CHECK PASSED`).
- Passed `npx tsc --noEmit && npm run build` (`vite v6.4.3`, `1990` modules transformed, `dist-electron/main.js`, `dist-electron/preload.js`, exit code `0`).

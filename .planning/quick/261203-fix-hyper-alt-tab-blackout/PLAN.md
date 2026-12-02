# Quick Plan: Fix Hyper Mode Alt+Tab Black Screen Bug

**Task ID:** 261203-fix-hyper-alt-tab-blackout  
**Goal:** Fix the Windows Electron black-screen bug in Hyper Mode where Alt+Tabbing to a fullscreen/borderless game and switching back leaves the app visually black while DOM buttons remain clickable.

---

## Root Causes Identified
1. **`electron/main.ts` (`applyWindowPowerMode`)**:
   - Kept `mainWindow.webContents.setBackgroundThrottling(true)` active continuously in Hyper Mode (`lowPower || hyperModeActive`), even after returning focus.
   - Called `mainWindow.webContents.setFrameRate(lowPower ? 1 : hyperModeActive ? 30 : 60)` on a live hardware-composited `BrowserWindow` (`setFrameRate` is an offscreen-rendering API), stalling/desyncing Chromium compositor frames at 1 FPS when unfocused behind a game.
   - Left Chromium's `CalculateNativeWinOcclusion` / backgrounding of occluded windows enabled on Windows, causing Chromium's `DelegatedFrameHost` / Viz compositor to evict the D3D11 DirectComposition surface behind fullscreen games and fail to re-commit upon Alt+Tab return.
   - Lacked `app.on('child-process-gone')` GPU process crash recovery, `powerMonitor` resume/unlock handling, and post-Alt+Tab delayed compositor/DWM surface invalidation (`webContents.invalidate()` + renderer repaint nudge) after fullscreen DXGI mode switches.
2. **`src/services/powerMode.ts` & `electron/preload.ts`**:
   - No forced compositor frame nudge (`requestAnimationFrame` repaint) when waking from Hyper Mode blur, minimize, or GPU recovery.
   - Potential stuck `windowMinimizedOrHidden` or `hyperTransition === 'entering'` state if minimized/blurred rapidly.

---

## Tasks

- [ ] Task 1: Update `electron/main.ts`:
  - Import `powerMonitor` and disable Windows occlusion surface eviction (`CalculateNativeWinOcclusion`, `disable-backgrounding-occluded-windows`).
  - Remove `webContents.setFrameRate(...)` calls on the visible window.
  - Only enable `setBackgroundThrottling(hidden)` when genuinely minimized or hidden (never when visible/blurred behind a game or focused in Hyper Mode).
  - Add `child-process-gone` (`GPU`) and `powerMonitor` (`resume`, `unlock-screen`) handlers plus `scheduleSurfaceRecovery` on `focus`, `restore`, `show`, and wake from `lowPower` (with immediate + delayed invalidation & `desktop-force-repaint` IPC, plus DWM opacity nudge only when actual GPU process loss occurred).
- [ ] Task 2: Update `electron/preload.ts` and `src/services/powerMode.ts`:
  - Expose `onForceRepaint` in `ElectronAPI`.
  - Implement `forceCompositorRepaint()` in `powerMode.ts` and trigger on `onForceRepaint`, `focus`, visible `visibilitychange`, and exit from `lowPower`/`hyperMode`.
  - Ensure `windowMinimizedOrHidden` clears when visible & focused, and settle `hyperTransition === 'entering'` cleanly if hidden/minimized mid-intro.
- [ ] Task 3: Verify TypeScript compilation (`npx tsc --noEmit`) and production build (`npm run build`).

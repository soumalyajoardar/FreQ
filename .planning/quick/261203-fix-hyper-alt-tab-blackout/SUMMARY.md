---
status: complete
date: 2026-12-03
slug: 261203-fix-hyper-alt-tab-blackout
---

# Quick Task Summary: Fix Hyper Mode Alt+Tab Black Screen Bug

## Root Cause
When Hyper Mode was active and the user Alt+Tabbed to a fullscreen/borderless game on Windows:
1. `electron/main.ts` set `setBackgroundThrottling(lowPower || hyperModeActive)` (leaving background throttling stuck `true` even after switching back to FreQ in Hyper Mode) and called `webContents.setFrameRate(1)` (an offscreen-rendering API) on the live hardware-composited `BrowserWindow`.
2. Chromium's Windows occlusion tracker (`CalculateNativeWinOcclusion`) plus `backgroundThrottling` evicted the `DelegatedFrameHost` / DirectComposition D3D11 backing surface while behind the game. Upon Alt+Tab return (or after a GPU process reset/DXGI mode switch), the DOM and hit-testing tree remained live and clickable, while the visual surface stayed black (`#090A0F`).

## Changes
- `electron/main.ts`:
  - Disabled `CalculateNativeWinOcclusion` and added `disable-backgrounding-occluded-windows` on `win32` so fullscreen games covering FreQ do not evict its compositor backing surface.
  - Removed `webContents.setFrameRate(...)` calls on the visible window (`fq-low-power`, `AmbientBackground`/`CanvasBackdrop` unmounting, and `setBackgroundIdle` already bring idle GPU/CPU usage to near-zero while unfocused in Hyper Mode).
  - Scoped `setBackgroundThrottling(hidden)` strictly to genuinely minimized/hidden states (`hidden`) instead of `lowPower || hyperModeActive`.
  - Added `child-process-gone` (`GPU`), `powerMonitor` (`resume`, `unlock-screen`), and delayed post-focus/restore/show surface recovery (`webContents.invalidate()`, `desktop-force-repaint`, and DWM opacity refresh on real GPU resets).
- `electron/preload.ts`:
  - Exposed `onForceRepaint` listener on `window.electronAPI`.
- `src/services/powerMode.ts`:
  - Added `forceCompositorRepaint()` (two-rAF `#root` opacity `0.999` -> `''` compositor commit nudge) triggered on focus, visibility restoration, low-power exit, and `onForceRepaint`.
  - Cleared `windowMinimizedOrHidden` when returning visible/focused and finalized `hyperTransition === 'entering'` cleanly if hidden/minimized mid-animation.

## Verification
- `cmd.exe /c npx tsc --noEmit` exited 0.
- `cmd.exe /c npm run build` (`vite build` + `esbuild` main & preload) exited 0.

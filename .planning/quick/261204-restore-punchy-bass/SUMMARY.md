# Quick Task 261204-restore-punchy-bass: Summary

**Status:** Complete  
**Date:** 2026-12-04

## Root Cause
- In `src/services/audioEngine.ts`, `applyHeadroom()` deducted `totalBoost * 0.55` up to `-12 dB` broadband across the mix (including `hdClarity` and `stereoWidth`), pulling the `100 Hz` kick-punch band (`boost * 8`, `+3.2 dB` at default `0.4`) below unity (`-2.67 dB` at default and `-5.44 dB` with QHD 4D enabled) while leaving `60 Hz` sub barely above `0 dB`.
- `limiterNode` used a `3 ms` fast attack, `20:1` ratio, and `200 ms` release at `-2.0 dBFS`, clamping kick-drum attack transients flat.

## Changes
- Retuned [audioEngine.ts](file:///s:/PROJECTS/WAVE/Windows/src/services/audioEngine.ts):
  - `bassNode` (`58 Hz lowshelf`) scaled to `boost * 20` dB (`+8.0 dB` at default `0.4`).
  - `bassPunchNode` (`95 Hz peaking`, `Q = 0.85`) scaled to `boost * 14` dB (`+5.6 dB` at default `0.4`).
  - Updated `applyHeadroom()` to apply gentle protection only above `4 dB` peak demand (`-min(10, max(0, totalBoost - 4) * 0.42)`), keeping default and QHD 4D bass punchy and above unity.
  - Tuned `limiterNode` (`threshold = -1.5`, `knee = 8`, `ratio = 12`, `attack = 0.010`, `release = 0.12`, `finalGain = 0.96`) to let kick transients hit cleanly without clipping or pumping.
  - Invoked `this.applyAudioFlavor(this.audioMode)` at the end of `initAudioGraph()`.

## Verification
- `cmd.exe /c "npx tsc --noEmit && npm run build"` passed cleanly.

# Quick Task 261204-restore-punchy-bass: Plan

**Goal:** Restore warm, punchy sub-bass and kick impact in `AudioEngine` across Normal/SnR/Nightcore and HD 3D / QHD 4D presets without clipping or pumping.

## Root Causes Found in `src/services/audioEngine.ts`
1. `applyHeadroom()` deducted `totalBoost * 0.55` (up to `-12 dB`) broadband across the mix (including `bassBoost`, `hdClarity`, and `stereoWidth`), pushing the `100 Hz` kick punch (`+3.2 dB` at default `0.4`) below unity (`-2.67 dB` on default, `-5.44 dB` with QHD 4D) and leaving `60 Hz` sub barely above `0 dB`.
2. `bassPunchNode` (`100 Hz`) max gain had been cut to `+8 dB` (`boost * 8`) while `bassNode` (`60 Hz`) had been reduced to `+18 dB` (`boost * 18`).
3. `limiterNode` used a `3 ms` fast attack, `20:1` ratio, and `200 ms` release at `-2.0 dBFS`, clamping kick-drum transients before they punched through.

## Fix
- Tune `bassNode` (`58 Hz lowshelf`) to `boost * 20` dB and `bassPunchNode` (`95 Hz peaking`, `Q = 0.85`) to `boost * 14` dB.
- Replace linear `0.55x` headroom deduction in `applyHeadroom()` with a knee at `4 dB` peak demand (`-min(10, max(0, peakDemand - 4) * 0.42)`), keeping default and QHD presets full-bodied while safely protecting heavy boost stacks.
- Retune `limiterNode` (`threshold = -1.5`, `knee = 8`, `ratio = 12`, `attack = 0.010`, `release = 0.12`, ceiling `0.96`) so kick transients hit crisply without distortion.
- Call `this.applyAudioFlavor(this.audioMode)` at the end of `initAudioGraph()` so DSP gains are always initialized regardless of entry path (`loadAndPlay` or `play`).

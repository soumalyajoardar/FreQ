import { useEffect, useState } from 'react';
import { AudioMode } from '../types';
import { audioEngine } from './audioEngine';
import { estimateBpmFromOnsets, TEMPO_MAX_BPM, TEMPO_MIN_BPM } from './tempoEstimate';

// Tempo tracking for the Now Playing beat background.
//
// While the player screen is open and the song is playing, we sample the
// analyser's bass + percussion energy at animation-frame rate, turn it into an
// onset envelope, and autocorrelate the last few seconds to find the beat
// period. A new tempo is adopted only after several agreeing windows, and it
// is cached per track + playback flavour so reopening the player is instant.
//
// Once locked the tempo is kept steady: half/double-time readings of the same
// beat are ignored instead of flipping the flash rate, and a rolling median
// settles small early errors onto the true BPM. The background then flashes at
// a constant rate of 60 / BPM seconds per beat, not chasing individual hits.

export const DEFAULT_BPM = 120;

const WINDOW_SEC = 7.5;
// Only analyze once the window is nearly full: shorter windows are noisy
// (especially over intros) and were causing wrong early locks.
const MIN_ANALYSIS_SPAN_SEC = 6.5;
const ANALYZE_INTERVAL_SEC = 0.4;
const FRAME_GAP_RESET_SEC = 0.25;
const RECENT_LIMIT = 14;
// Agreeing analyses needed before locking a new track (5 x 0.4s) or switching.
const LOCK_AGREE_COUNT = 5;
const SWITCH_AGREE_COUNT = 5;

const bpmCache = new Map<string, number>();

export interface TrackBpm {
  bpm: number;
  locked: boolean;
}

function tempoCacheKey(trackId: string, mode: AudioMode): string {
  const rate =
    mode === 'SNR'
      ? audioEngine.getSnrRate()
      : mode === 'NIGHTCORE'
        ? audioEngine.getNightcoreRate()
        : 1;
  return `${trackId}|${mode}|${rate.toFixed(2)}`;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function tempoTolerance(bpm: number, ratio = 0.04): number {
  return Math.max(3, bpm * ratio);
}

// Tempo estimators routinely wobble between a beat and related divisions of
// it: double time (86 <-> 173), half time, 3:2 (82 <-> 111 <-> 166) and 4:3.
// These are all the same groove, so readings are folded back into the locked
// tempo's octave instead of being treated as a tempo change.
const TEMPO_FAMILY_MULTIPLIERS = [1, 2, 0.5, 4 / 3, 3 / 4, 3 / 2, 2 / 3];

function normalizeToTempoFamily(
  raw: number,
  stable: number
): { related: boolean; bpm: number } {
  const band = Math.max(4, stable * 0.06);
  let best = raw;
  let bestErr = Math.abs(raw - stable);
  for (const mult of TEMPO_FAMILY_MULTIPLIERS) {
    const candidate = raw * mult;
    if (candidate < TEMPO_MIN_BPM || candidate > TEMPO_MAX_BPM) continue;
    const err = Math.abs(candidate - stable);
    if (err < bestErr) {
      best = candidate;
      bestErr = err;
    }
  }
  return { related: bestErr <= band, bpm: best };
}

/**
 * React hook returning the BPM to flash the player background at.
 * `active` should be true only while the player is visible and audio is playing.
 * `mode` is the current playback flavour; changing it re-detects for the new
 * speed (e.g. Nightcore) and keeps the cache keyed correctly.
 */
export function useTrackBpm(
  trackId: string | null | undefined,
  active: boolean,
  mode: AudioMode
): TrackBpm {
  const [state, setState] = useState<TrackBpm>(() => {
    const cached = trackId ? bpmCache.get(tempoCacheKey(trackId, mode)) : undefined;
    return { bpm: cached ?? DEFAULT_BPM, locked: cached != null };
  });

  // Switch to the cached/new track tempo immediately on track or flavour change.
  useEffect(() => {
    const cached = trackId ? bpmCache.get(tempoCacheKey(trackId, mode)) : undefined;
    const next: TrackBpm = { bpm: cached ?? DEFAULT_BPM, locked: cached != null };
    setState(prev => (prev.bpm === next.bpm && prev.locked === next.locked ? prev : next));
  }, [trackId, mode]);

  useEffect(() => {
    if (!trackId || !active) return;
    const key = tempoCacheKey(trackId, mode);
    const cached = bpmCache.get(key);
    let stable: number | null = cached ?? null;
    // Raw estimates around the locked tempo, used to refine it with a median.
    let recent: number[] = [];
    // Estimates waiting to agree before the tempo is locked or switched.
    let pending: number[] = [];
    let times: number[] = [];
    let flux: number[] = [];
    let prevBass: number | null = null;
    let prevBand: number | null = null;
    let lastAnalyzeAt = 0;
    let lastTickAt = 0;
    let lastPos = audioEngine.getCurrentTime();
    let raf = 0;
    let cancelled = false;

    const publish = (bpm: number, locked: boolean) => {
      setState(prev => (prev.bpm === bpm && prev.locked === locked ? prev : { bpm, locked }));
    };
    if (stable != null) publish(stable, true);

    const resetWindow = () => {
      times = [];
      flux = [];
      prevBass = null;
      prevBand = null;
    };

    const ingest = (raw: number) => {
      const bpm = Math.round(raw);
      if (bpm < TEMPO_MIN_BPM || bpm > TEMPO_MAX_BPM) return;

      if (stable == null) {
        if (pending.length > 0) {
          const anchor = median(pending);
          if (Math.abs(bpm - anchor) > tempoTolerance(anchor, 0.05)) pending = [];
        }
        pending.push(bpm);
        if (pending.length > LOCK_AGREE_COUNT) pending.shift();
        if (pending.length >= LOCK_AGREE_COUNT) {
          const last = pending.slice(-LOCK_AGREE_COUNT);
          const med = Math.round(median(last));
          const tol = tempoTolerance(med, 0.035);
          if (last.every(v => Math.abs(v - med) <= tol)) {
            stable = med;
            recent = last.slice();
            pending = [];
            bpmCache.set(key, stable);
            publish(stable, true);
          }
        }
        return;
      }

      // Same groove? Fold half/double-time and 3:2 / 4:3 readings into the
      // locked octave, then refine the locked BPM with a rolling median so a
      // small early error (e.g. 131 for a 128 BPM song) settles onto the true
      // rate without the flash rate ever flipping octave.
      const family = normalizeToTempoFamily(raw, stable);
      if (family.related) {
        pending = [];
        recent.push(family.bpm);
        if (recent.length > RECENT_LIMIT) recent.shift();
        const refined = Math.round(median(recent));
        if (
          refined !== stable &&
          refined >= TEMPO_MIN_BPM &&
          refined <= TEMPO_MAX_BPM
        ) {
          stable = refined;
          bpmCache.set(key, stable);
          publish(stable, true);
        }
        return;
      }

      // Genuinely different tempo (e.g. an audio flavour speed change). Require
      // a run of agreeing windows before switching so one noisy estimate cannot
      // flip the flash rate.
      if (pending.length > 0) {
        const anchor = median(pending);
        if (Math.abs(bpm - anchor) > tempoTolerance(anchor, 0.05)) pending = [];
      }
      pending.push(bpm);
      if (pending.length > SWITCH_AGREE_COUNT) pending.shift();
      if (pending.length >= SWITCH_AGREE_COUNT) {
        const med = Math.round(median(pending));
        const tol = tempoTolerance(med, 0.05);
        if (pending.every(v => Math.abs(v - med) <= tol)) {
          stable = med;
          recent = pending.slice();
          pending = [];
          bpmCache.set(key, stable);
          publish(stable, true);
        }
      }
    };

    const tick = () => {
      if (cancelled) return;
      const now = performance.now() / 1000;
      const pos = audioEngine.getCurrentTime();

      // Restart the analysis window after a seek, jump, or a stalled frame loop.
      if (
        Math.abs(pos - lastPos) > 0.5 ||
        (lastTickAt > 0 && now - lastTickAt > FRAME_GAP_RESET_SEC)
      ) {
        resetWindow();
      }
      lastPos = pos;
      lastTickAt = now;

      const snap = audioEngine.sampleTempoEnergy();
      if (snap) {
        if (prevBass != null && prevBand != null) {
          // Kick/bass onsets drive the beat; claps/snares/hats reinforce it.
          const onset =
            Math.max(0, snap.bass - prevBass) + 0.85 * Math.max(0, snap.band - prevBand);
          times.push(now);
          flux.push(onset);
          while (times.length > 0 && now - times[0] > WINDOW_SEC) {
            times.shift();
            flux.shift();
          }
        }
        prevBass = snap.bass;
        prevBand = snap.band;

        if (
          now - lastAnalyzeAt >= ANALYZE_INTERVAL_SEC &&
          times.length > 80 &&
          now - times[0] >= MIN_ANALYSIS_SPAN_SEC
        ) {
          lastAnalyzeAt = now;
          const raw = estimateBpmFromOnsets(times, flux);
          if (raw != null) ingest(raw);
        }
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [trackId, active, mode]);

  return state;
}

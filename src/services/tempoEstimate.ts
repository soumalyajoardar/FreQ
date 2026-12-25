// Pure tempo estimation from an onset envelope. Kept dependency-free so the
// autocorrelation math can be tested without an AudioContext.

export const TEMPO_MIN_BPM = 55;
export const TEMPO_MAX_BPM = 200;
export const TEMPO_MIN_WINDOW_SEC = 3.75;

const PRIOR_CENTER_BPM = 125;
const PRIOR_OCTAVE_WIDTH = 1.0;

/**
 * Estimates the dominant beat tempo (BPM) from an onset envelope.
 *
 * `times` are sample timestamps in seconds (monotonic), `flux` is the onset
 * strength for the matching frame. Returns null until there is enough signal
 * with a clear periodic peak.
 */
export function estimateBpmFromOnsets(times: number[], flux: number[]): number | null {
  const n = Math.min(times.length, flux.length);
  if (n < 60) return null;
  const duration = times[n - 1] - times[0];
  if (!(duration >= TEMPO_MIN_WINDOW_SEC)) return null;

  let mean = 0;
  for (let i = 0; i < n; i++) mean += flux[i];
  mean /= n;
  if (!(mean > 1e-8)) return null;

  const x = new Float64Array(n);
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const v = flux[i] - mean;
    x[i] = v;
    energy += v * v;
  }
  if (!(energy > 1e-10)) return null;

  const dt = duration / (n - 1);
  const maxLag = Math.min(n - 24, Math.floor(3.3 / dt));
  if (maxLag < 8) return null;

  const ac = new Float64Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    const count = n - lag;
    for (let i = 0; i < count; i++) sum += x[i] * x[i + lag];
    ac[lag] = sum / energy;
  }

  const acAt = (lagFrames: number): number => {
    if (lagFrames <= 0 || lagFrames >= maxLag) return 0;
    const i0 = Math.floor(lagFrames);
    const frac = lagFrames - i0;
    return ac[i0] * (1 - frac) + ac[i0 + 1] * frac;
  };

  let bestBpm = 0;
  let bestScore = 0;
  for (let bpm = TEMPO_MIN_BPM; bpm <= TEMPO_MAX_BPM; bpm += 0.5) {
    const lag = 60 / bpm / dt; // frames per beat
    if (lag < 3 || lag > maxLag) continue;
    const a1 = acAt(lag);
    if (a1 <= 0.03) continue;
    // Harmonics at 2x and 3x the beat period reward a true beat period over
    // an arbitrary single interval, and keep half-time candidates in check.
    const harmonic = a1 + 0.5 * acAt(lag * 2) + 0.25 * acAt(lag * 3);
    // Gentle octave prior around typical pop/dance tempos.
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / PRIOR_CENTER_BPM) / PRIOR_OCTAVE_WIDTH, 2));
    const score = harmonic * prior;
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  return bestScore > 0.07 && bestBpm > 0 ? bestBpm : null;
}

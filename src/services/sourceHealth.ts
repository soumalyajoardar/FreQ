// Source health checks for Settings → Source health.
//
// Three live dependencies, checked in parallel with short timeouts so a dead
// provider can never hang the panel:
//   1. FreQ cloud API   — catalog/search/artists backend (Vercel)
//   2. JioSaavn mirrors — fallback catalog + streams (community instances)
//   3. yt-dlp           — local YouTube extraction (main process reports the
//                         resolved binary, its version, and recent outcomes)
import type { YtDlpStatus } from '../../electron/preload';

export type SourceId = 'cloud' | 'saavn' | 'ytdlp';
export type SourceHealthStatus = 'ok' | 'degraded' | 'down' | 'unknown';
export type SourceSimMode = 'real' | 'degraded' | 'down';
export type SourceSimMap = Record<SourceId, SourceSimMode>;

export interface SourceHealthRow {
  id: SourceId;
  label: string;
  status: SourceHealthStatus;
  detail: string;
  latencyMs: number | null;
  checkedAt: number;
  simulated?: SourceSimMode;
  ytDlp?: YtDlpStatus | null;
}

export const SOURCE_SIM_EVENT = 'freq-source-sim-change';
const SOURCE_SIM_KEY = 'freq_dev_source_sim';
const SIM_DEGRADE_DELAY_MS = 1200;

export const SOURCE_DEFS: readonly { id: SourceId; label: string; desc: string }[] = [
  { id: 'cloud', label: 'FreQ cloud API', desc: 'Catalog, search, home & artists' },
  { id: 'saavn', label: 'JioSaavn mirrors', desc: 'Fallback catalog & direct streams' },
  { id: 'ytdlp', label: 'YouTube extraction (yt-dlp)', desc: 'Local stream & search resolver' },
];

export const SOURCE_SIM_MODES: readonly { id: SourceSimMode; label: string }[] = [
  { id: 'real', label: 'Live' },
  { id: 'degraded', label: 'Degraded' },
  { id: 'down', label: 'Down' },
];

const DEFAULT_SIM_MAP: SourceSimMap = { cloud: 'real', saavn: 'real', ytdlp: 'real' };

function validSimMode(v: unknown): SourceSimMode {
  return v === 'degraded' || v === 'down' ? v : 'real';
}

export function getSourceSimulations(): SourceSimMap {
  try {
    const raw = sessionStorage.getItem(SOURCE_SIM_KEY);
    if (!raw) return { ...DEFAULT_SIM_MAP };
    const parsed = JSON.parse(raw);
    return {
      cloud: validSimMode(parsed?.cloud),
      saavn: validSimMode(parsed?.saavn),
      ytdlp: validSimMode(parsed?.ytdlp),
    };
  } catch {
    return { ...DEFAULT_SIM_MAP };
  }
}

export function getSourceSimulation(id: SourceId): SourceSimMode {
  return getSourceSimulations()[id];
}

function writeSourceSimulations(next: SourceSimMap): void {
  const anyActive = SOURCE_DEFS.some(d => next[d.id] !== 'real');
  try {
    if (anyActive) sessionStorage.setItem(SOURCE_SIM_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(SOURCE_SIM_KEY);
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SOURCE_SIM_EVENT, { detail: next }));
  }
}

export function setSourceSimulation(id: SourceId, mode: SourceSimMode): SourceSimMap {
  const current = getSourceSimulations();
  const next: SourceSimMap = { ...current, [id]: validSimMode(mode) };
  writeSourceSimulations(next);
  return next;
}

export function resetSourceSimulations(): SourceSimMap {
  const next = { ...DEFAULT_SIM_MAP };
  writeSourceSimulations(next);
  return next;
}

export function isSourceSimulatedDown(id: SourceId): boolean {
  return getSourceSimulation(id) === 'down';
}

export async function waitIfSourceDegraded(id: SourceId): Promise<void> {
  if (getSourceSimulation(id) === 'degraded') {
    await new Promise(resolve => setTimeout(resolve, SIM_DEGRADE_DELAY_MS));
  }
}

const CHECK_TIMEOUT_MS = 6000;
const CLOUD_HOME_URL = 'https://freq-api.vercel.app/api/home';
const SAAVN_INSTANCES = ['https://saavn.sumit.co', 'https://saavn.dev'];

async function timedFetch(url: string): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    // Drain small bodies so the socket closes cleanly; home payloads can be
    // largish, so don't await the full text on the success path.
    void res.body?.cancel().catch(() => {});
    return { ok: res.ok, latencyMs: Date.now() - start };
  } catch (err: any) {
    return { ok: false, latencyMs: Date.now() - start, error: err?.name === 'AbortError' ? 'timed out' : (err?.message || 'request failed') };
  } finally {
    clearTimeout(timer);
  }
}

async function checkCloudApi(): Promise<SourceHealthRow> {
  const checkedAt = Date.now();
  const r = await timedFetch(CLOUD_HOME_URL);
  return {
    id: 'cloud',
    label: 'FreQ cloud API',
    status: r.ok ? 'ok' : 'down',
    detail: r.ok ? 'Catalog, search & artists' : `Not responding${r.error ? ` (${r.error})` : ''}`,
    latencyMs: r.latencyMs,
    checkedAt,
  };
}

async function checkSaavn(): Promise<SourceHealthRow> {
  const checkedAt = Date.now();
  for (const base of SAAVN_INSTANCES) {
    const r = await timedFetch(`${base}/api/search/songs?query=arijit&limit=1`);
    if (r.ok) {
      return {
        id: 'saavn',
        label: 'JioSaavn mirrors',
        status: 'ok',
        detail: 'Fallback catalog & streams',
        latencyMs: r.latencyMs,
        checkedAt,
      };
    }
  }
  return {
    id: 'saavn',
    label: 'JioSaavn mirrors',
    status: 'down',
    detail: 'No mirror responding',
    latencyMs: null,
    checkedAt,
  };
}

async function checkYtDlp(): Promise<SourceHealthRow> {
  const checkedAt = Date.now();
  const api = (window as any).electronAPI;
  if (!api?.getYtDlpStatus) {
    return {
      id: 'ytdlp',
      label: 'YouTube extraction (yt-dlp)',
      status: 'unknown',
      detail: 'Desktop shell only',
      latencyMs: null,
      checkedAt,
      ytDlp: null,
    };
  }
  try {
    const status: YtDlpStatus = await api.getYtDlpStatus();
    const { stats } = status;
    const sourceLabel = status.source === 'updated' ? 'auto-updated' : status.source === 'bundled' ? 'bundled' : 'system';
    const extraction = stats.attempts > 0 ? ` · ${stats.successes}/${stats.attempts} extractions ok` : '';
    if (!status.version) {
      return {
        id: 'ytdlp',
        label: 'YouTube extraction (yt-dlp)',
        status: 'down',
        detail: status.lastError ? `Not running (${status.lastError})` : 'yt-dlp not found',
        latencyMs: null,
        checkedAt,
        ytDlp: status,
      };
    }
    const struggling = stats.attempts >= 3 && stats.failures > stats.successes;
    return {
      id: 'ytdlp',
      label: 'YouTube extraction (yt-dlp)',
      status: struggling ? 'degraded' : 'ok',
      detail: `v${status.version} · ${sourceLabel}${extraction}`,
      latencyMs: null,
      checkedAt,
      ytDlp: status,
    };
  } catch {
    return {
      id: 'ytdlp',
      label: 'YouTube extraction (yt-dlp)',
      status: 'unknown',
      detail: 'Status unavailable',
      latencyMs: null,
      checkedAt,
      ytDlp: null,
    };
  }
}

async function runWithSimulation(
  id: SourceId,
  label: string,
  probe: () => Promise<SourceHealthRow>,
): Promise<SourceHealthRow> {
  const sim = getSourceSimulation(id);
  if (sim === 'down') {
    return {
      id,
      label,
      status: 'down',
      detail: 'Simulated outage (Dev mode)',
      latencyMs: null,
      checkedAt: Date.now(),
      simulated: 'down',
      ytDlp: null,
    };
  }
  const row = await probe();
  if (sim === 'degraded') {
    await waitIfSourceDegraded(id);
    return {
      ...row,
      status: row.status === 'down' ? 'down' : 'degraded',
      detail: `${row.detail} · Simulated slow response`,
      latencyMs: (row.latencyMs ?? 0) + SIM_DEGRADE_DELAY_MS,
      simulated: 'degraded',
    };
  }
  return row;
}

const SOURCE_PROBES: Record<SourceId, () => Promise<SourceHealthRow>> = {
  cloud: checkCloudApi,
  saavn: checkSaavn,
  ytdlp: checkYtDlp,
};

export async function checkSourceHealth(): Promise<SourceHealthRow[]> {
  return Promise.all(SOURCE_DEFS.map(def => runWithSimulation(def.id, def.label, SOURCE_PROBES[def.id])));
}

export function formatCheckedAt(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Source health checks for Settings → Source health.
//
// Three live dependencies, checked in parallel with short timeouts so a dead
// provider can never hang the panel:
//   1. FreQ cloud API   — catalog/search/artists backend (Vercel)
//   2. JioSaavn mirrors — fallback catalog + streams (community instances)
//   3. yt-dlp           — local YouTube extraction (main process reports the
//                         resolved binary, its version, and recent outcomes)
import type { YtDlpStatus } from '../../electron/preload';

export type SourceHealthStatus = 'ok' | 'degraded' | 'down' | 'unknown';

export interface SourceHealthRow {
  id: 'cloud' | 'saavn' | 'ytdlp';
  label: string;
  status: SourceHealthStatus;
  detail: string;
  latencyMs: number | null;
  checkedAt: number;
  ytDlp?: YtDlpStatus | null;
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

export async function checkSourceHealth(): Promise<SourceHealthRow[]> {
  const [cloud, saavn, ytdlp] = await Promise.all([checkCloudApi(), checkSaavn(), checkYtDlp()]);
  return [cloud, saavn, ytdlp];
}

export function formatCheckedAt(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

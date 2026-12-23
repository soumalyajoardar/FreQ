import { MediaTrack } from '../types';

// Optional bring-your-own-key AI assist for discovery.
// Off unless the user saves a Google Gemini API key and enables it. Requests
// time out quickly, results are cached in memory, and any failure silently
// falls back to the on-device ranking engine.

const KEY_STORAGE = 'freq_gemini_api_key';
const ENABLED_STORAGE = 'freq_gemini_assist_enabled';
const MODEL = 'gemini-2.5-flash';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const TIMEOUT_MS = 4000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 40;
const MIN_KEY_LENGTH = 10;

export interface AiAssistConfig {
  apiKey: string;
  enabled: boolean;
}

interface CacheEntry {
  queries: string[];
  at: number;
}

function safeGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string | null) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable in private contexts; AI assist just stays off.
  }
}

/** Parse and sanitize model output into at most three search queries. */
export function parseAiQueries(raw: string, seed?: MediaTrack | null): string[] {
  const text = (raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!text) return [];
  let parsed: any = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (!match) return [];
    try {
      parsed = JSON.parse(match[0]);
    } catch {
      return [];
    }
  }
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.queries)
      ? parsed.queries
      : [];
  const seedTitle = (seed?.title || '').toLowerCase().trim();
  const seedArtist = (seed?.artist || '').toLowerCase().trim();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const q = item.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (q.length < 2) continue;
    const key = q.toLowerCase();
    if (seen.has(key)) continue;
    // Never spend an AI query just repeating the seed song lookup.
    if (seedTitle.length >= 3 && key === seedTitle) continue;
    if (seedTitle.length >= 3 && seedArtist.length >= 2 && key === `${seedTitle} ${seedArtist}`) continue;
    seen.add(key);
    out.push(q);
    if (out.length >= 3) break;
  }
  return out;
}

export class AiAssist {
  private memCache = new Map<string, CacheEntry>();
  private inflight = new Map<string, Promise<string[]>>();

  public getApiKey(): string {
    return (safeGet(KEY_STORAGE) || '').trim();
  }

  public isConfigured(): boolean {
    return this.getApiKey().length >= MIN_KEY_LENGTH;
  }

  public isEnabled(): boolean {
    return safeGet(ENABLED_STORAGE) === '1' && this.isConfigured();
  }

  /** Save or clear the local key and the opt-in flag. Clears cached results. */
  public setConfig(config: Partial<AiAssistConfig>) {
    if (config.apiKey !== undefined) safeSet(KEY_STORAGE, (config.apiKey || '').trim() || null);
    if (config.enabled !== undefined) {
      const enable = !!config.enabled && this.isConfigured();
      safeSet(ENABLED_STORAGE, enable ? '1' : null);
    }
    this.clearCache();
  }

  public clearCache() {
    this.memCache.clear();
    this.inflight.clear();
  }

  /**
   * Ask Gemini for a few similar-song search queries. Returns [] immediately
   * when disabled, and never throws: timeout, network or parse errors all fall
   * back to an empty list so the on-device engine keeps working.
   */
  public async suggestDiscoveryQueries(seed: MediaTrack): Promise<string[]> {
    if (!seed?.id || !this.isEnabled()) return [];
    const cacheKey = `${seed.id}|${(seed.title || '').toLowerCase()}|${(seed.artist || '').toLowerCase()}`;
    const cached = this.memCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return [...cached.queries];
    const pending = this.inflight.get(cacheKey);
    if (pending) return pending;

    const apiKey = this.getApiKey();
    const task = this.requestQueries(apiKey, seed)
      .then(queries => {
        if (queries.length > 0) {
          this.memCache.set(cacheKey, { queries, at: Date.now() });
          while (this.memCache.size > MAX_CACHE_ENTRIES) {
            let oldestKey: string | null = null;
            let oldestAt = Infinity;
            for (const [key, entry] of this.memCache) {
              if (entry.at < oldestAt) {
                oldestAt = entry.at;
                oldestKey = key;
              }
            }
            if (!oldestKey) break;
            this.memCache.delete(oldestKey);
          }
        }
        return queries;
      })
      .catch(() => [] as string[])
      .finally(() => {
        this.inflight.delete(cacheKey);
      });
    this.inflight.set(cacheKey, task);

    // Hard ceiling in case a fetch ignores the abort signal.
    return Promise.race([
      task,
      new Promise<string[]>(resolve => {
        setTimeout(() => resolve([]), TIMEOUT_MS + 250);
      }),
    ]);
  }

  private async requestQueries(apiKey: string, seed: MediaTrack): Promise<string[]> {
    if (!apiKey || typeof fetch !== 'function') return [];
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => {
      try {
        controller?.abort();
      } catch {
        // Ignore abort failures.
      }
    }, TIMEOUT_MS);
    try {
      const prompt = [
        'Suggest 3 short YouTube Music search queries for songs that sound like this seed song.',
        'Match genre, language, mood, era and artist style. Never suggest the seed song itself.',
        'Return JSON only in this shape: {"queries":["...","...","..."]}',
        `Seed song: ${JSON.stringify(seed.title || '')} by ${JSON.stringify(seed.artist || '')}`,
      ].join('\n');
      const res = await fetch(`${ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller?.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 160,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res || !res.ok) return [];
      const data: any = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
        .join('')
        .trim();
      return parseAiQueries(text, seed);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}

export const aiAssist = new AiAssist();

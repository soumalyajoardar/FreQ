import { TrackLyrics } from '../types';
import { Palette } from './palette';

export type KineticWordItem = {
  text: string;
  start: number;
  end: number;
  backing?: boolean;
  emphasis?: boolean;
};

export type KineticLine = {
  text: string;
  start: number;
  end: number;
  words: KineticWordItem[];
  lang: 'en' | 'ja' | 'hi' | 'ko' | 'other';
  repeats: number;
  sub?: string;
};

export type TemplateProps = {
  line: KineticLine;
  revealed: number;
  palette: Palette;
  seed: number;
};

export const LABEL = '#ffffff';
export const SECONDARY = 'rgba(235, 235, 245, 0.55)';

export const spring = { type: 'spring', stiffness: 150, damping: 24.5, mass: 1 } as const;
export const softSpring = { type: 'spring', stiffness: 80, damping: 18, mass: 1 } as const;

export function detectLang(text: string): KineticLine['lang'] {
  if (/[\u3040-\u30ff\u31f0-\u31ff]/.test(text)) return 'ja';
  if (/[\u4e00-\u9fff]/.test(text)) return 'ja';
  if (/[\u0900-\u097f]/.test(text)) return 'hi';
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(text)) return 'ko';
  if (/[a-z]/i.test(text)) return 'en';
  return 'other';
}

export const langAttr = (lang: KineticLine['lang']) => (lang === 'other' ? undefined : lang);

const normText = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

const jaWordSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new (Intl as any).Segmenter('ja', { granularity: 'word' })
    : null;

const isKanaParticle = (s: string) => /^[\u3040-\u309f]{1,2}$/.test(s);
const isPunctOnly = (s: string) => /^[\p{P}\p{S}\s]+$/u.test(s);

function splitJapanese(text: string): string[] {
  const chunks: string[] = [];
  for (const part of text.split(/\s+/).filter(Boolean)) {
    if (!jaWordSegmenter || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(part)) {
      chunks.push(part);
      continue;
    }
    const segs: string[] = Array.from(jaWordSegmenter.segment(part), (s: any) => s.segment);
    let current = '';
    for (const seg of segs) {
      const attach = current && (isPunctOnly(seg) || isKanaParticle(seg) || current.length < 2);
      if (attach && current.length + seg.length <= 7) current += seg;
      else {
        if (current) chunks.push(current);
        current = seg;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks;
}

function tokenizeLine(text: string, lang: KineticLine['lang']): string[] {
  if (lang === 'ja') return splitJapanese(text);
  return text.split(/\s+/).filter(Boolean);
}

/** Syllable/akshara singing duration weight per token (LyricalStudio parity). */
function wordWeight(token: string, lang: KineticLine['lang']): number {
  const letters = token.replace(/[\p{P}\p{S}]/gu, '');
  if (!letters) return 0.3;
  if (lang === 'ja' || lang === 'ko') return letters.length;
  if (lang === 'hi') return Math.max(1, (letters.match(/[\u0900-\u0939\u0958-\u0961]/g) ?? []).length * 0.8);
  // Count Indic syllables (Tamil/Malayalam/Telugu/Kannada/Bengali/Gurmukhi/Gujarati) accurately.
  if (/[\u0980-\u0D7F]/.test(letters)) {
    const indicSyllables = letters.match(/[\u0985-\u09B9\u0A05-\u0A39\u0A85-\u0AB9\u0B85-\u0BB9\u0C05-\u0C39\u0C85-\u0CB9\u0D05-\u0D3A]/g)?.length ?? 1;
    return Math.max(1, indicSyllables * 0.8);
  }
  const syllables = letters.toLowerCase().match(/[aeiouy]+/g)?.length ?? 1;
  return Math.max(1, syllables);
}

const SEC_PER_WEIGHT: Record<KineticLine['lang'], number> = {
  en: 0.32,
  ja: 0.16,
  ko: 0.2,
  hi: 0.3,
  other: 0.3,
};

export function toKineticLines(lyrics: TrackLyrics | null, durationSeconds = 180): KineticLine[] {
  if (!lyrics || lyrics.instrumental) return [];

  if (lyrics.synced.length > 0) {
    const raw = lyrics.synced;
    const counts = new Map<string, number>();
    for (const s of raw) {
      const k = normText(s.text);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }

    // Learn this song's singing pace from closely adjacent lines (handles slow Hindi ballads vs rapid rap).
    const paces: number[] = [];
    for (let i = 0; i < raw.length - 1; i++) {
      const r = raw[i];
      if (!r.text || !raw[i + 1].text) continue;
      const lang = detectLang(r.text);
      const total = tokenizeLine(r.text, lang).reduce((a, t) => a + wordWeight(t, lang), 0);
      const gap = (raw[i + 1].timeMs - r.timeMs) / 1000;
      if (total > 0 && gap > 0.5 && gap < 12) paces.push(gap / total / SEC_PER_WEIGHT[lang]);
    }
    paces.sort((a, b) => a - b);
    const paceFactor = paces.length >= 4 ? Math.min(4.5, Math.max(0.42, paces[paces.length >> 1] * 0.85)) : 1;

    return raw.map((cue, idx) => {
      const start = cue.timeMs / 1000;
      const nextRaw = raw[idx + 1];
      const nextStart = nextRaw ? nextRaw.timeMs / 1000 : Math.max(start + 4, durationSeconds);
      const cueEnd = cue.endMs ? cue.endMs / 1000 : nextStart;
      const gap = Math.max(0.3, cueEnd - start);
      const lang = detectLang(cue.text);

      let words: KineticWordItem[];
      if (cue.words && cue.words.length > 0) {
        let timed = cue.words.map(w => ({
          text: w.text,
          start: w.startMs / 1000,
          end: w.endMs / 1000,
        }));
        if (lang === 'ja') {
          const chunks = tokenizeLine(cue.text, lang);
          if (timed.length > chunks.length) {
            const charStarts: number[] = [];
            for (const w of timed) for (const ch of w.text) if (!/\s/.test(ch)) charStarts.push(w.start);
            let cursor = 0;
            timed = chunks.map(text => {
              const wStart = charStarts[Math.min(cursor, charStarts.length - 1)] ?? start;
              cursor += [...text].filter(ch => !/\s/.test(ch)).length;
              return { text, start: wStart, end: wStart + 0.5 };
            });
          }
        }
        // Keep per-word starts monotonic so minor LRC tag ordering glitches cannot invert progression.
        let monoStart = start;
        words = timed.map((w, wi) => {
          const s = Math.max(monoStart, w.start);
          monoStart = s;
          const e = timed[wi + 1] ? Math.max(s + 0.06, timed[wi + 1].start) : Math.min(nextStart, s + 1.2);
          return { text: w.text, start: s, end: e };
        });
      } else {
        const tokens = tokenizeLine(cue.text, lang);
        const weights = tokens.map(t => wordWeight(t, lang));
        const total = weights.reduce((a, b) => a + b, 0) || 1;
        const estimated = total * SEC_PER_WEIGHT[lang] * paceFactor;
        const span = Math.min(gap * 0.92, Math.max(gap * 0.58, estimated * 1.15));
        let cursor = start;
        words = tokens.map((text, wi) => {
          const d = (weights[wi] / total) * span;
          const w = { text, start: cursor, end: cursor + d };
          cursor += d;
          return w;
        });
      }

      let depth = 0;
      const mean = words.reduce((a, w) => a + (w.end - w.start), 0) / Math.max(1, words.length);
      for (const w of words) {
        if (w.text.includes('(')) depth++;
        w.backing = depth > 0;
        if (w.text.includes(')')) depth = Math.max(0, depth - 1);
        w.emphasis = words.length >= 3 && w.end - w.start > mean * 1.7;
      }

      const lastWordEnd = words[words.length - 1]?.end ?? start + 1;
      let end = nextStart;
      if (!nextRaw || nextStart - lastWordEnd > 14) {
        end = Math.min(nextStart, Math.max(lastWordEnd + 5, start + 9));
      } else if (cue.explicitBreak && cue.endMs && nextStart - cue.endMs / 1000 >= 10) {
        end = cue.endMs / 1000;
      }

      return {
        text: cue.text,
        start,
        end,
        words,
        lang,
        repeats: counts.get(normText(cue.text)) ?? 1,
        sub: cue.sub,
      };
    });
  }

  // Plain (unsynced) fallback: weight lines by syllable count so Hindi/English flow matches tempo.
  const rows = lyrics.lines.filter(l => l.trim() && !/^\[[^\]]*\]$/.test(l.trim()));
  if (rows.length === 0) return [];
  const intro = Math.min(12, durationSeconds * 0.07);
  const outro = Math.min(10, durationSeconds * 0.05);
  const usable = Math.max(10, durationSeconds - intro - outro);
  const lineWeights = rows.map(text => {
    const lang = detectLang(text);
    return tokenizeLine(text, lang).reduce((a, t) => a + wordWeight(t, lang), 0) + 1.5;
  });
  const totalWeight = lineWeights.reduce((a, b) => a + b, 0) || 1;
  const counts = new Map<string, number>();
  for (const r of rows) {
    const k = normText(r);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let cursor = intro;
  return rows.map((text, idx) => {
    const lang = detectLang(text);
    const span = (lineWeights[idx] / totalWeight) * usable;
    const start = cursor;
    cursor += span;
    const end = cursor;
    const tokens = tokenizeLine(text, lang);
    const weights = tokens.map(t => wordWeight(t, lang));
    const wt = weights.reduce((a, b) => a + b, 0) || 1;
    let wc = start;
    return {
      text,
      start,
      end,
      words: tokens.map((t, wi) => {
        const d = (weights[wi] / wt) * (span * 0.9);
        const w = { text: t, start: wc, end: wc + d };
        wc += d;
        return w;
      }),
      lang,
      repeats: counts.get(normText(text)) ?? 1,
    };
  });
}

export function lineAt(lines: KineticLine[], t: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function visualLength(s: string): number {
  let n = 0;
  for (const ch of s.toUpperCase()) {
    if (/[\u3000-\u30ff\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch)) n += 1;
    else if (/[\u0900-\u097f]/.test(ch)) n += 0.62;
    else if (/[MW@]/.test(ch)) n += 0.98;
    else if (/[I.,'!|:;]/.test(ch)) n += 0.3;
    else if (ch === 'J') n += 0.56;
    else if (ch === ' ') n += 0.26;
    else if (/[0-9]/.test(ch)) n += 0.66;
    else n += 0.72;
  }
  return Math.max(n, 0.5);
}

type FitOpts = { widthVw?: number; heightVh?: number; maxVw?: number };

export function fitFontLen(longest: number, rowCount: number, opts: FitOpts = {}): string {
  const { widthVw = 82, heightVh = 62, maxVw = 16 } = opts;
  const vw = Math.min(maxVw, widthVw / Math.max(0.5, longest));
  const vh = heightVh / Math.max(1, rowCount) / 1.05;
  return `min(${vw.toFixed(2)}cqw, ${vh.toFixed(2)}cqh)`;
}

export function fitFont(rows: string[], opts: FitOpts = {}): string {
  return fitFontLen(Math.max(...rows.map(visualLength)), rows.length, opts);
}

export function groupRows(words: KineticWordItem[], maxRows: number): KineticWordItem[][] {
  if (words.length <= maxRows) return words.map(w => [w]);
  const total = words.reduce((a, w) => a + visualLength(w.text) + 0.3, 0);
  const target = total / maxRows;
  const rows: KineticWordItem[][] = [[]];
  let width = 0;
  for (const w of words) {
    const len = visualLength(w.text) + 0.3;
    if (width > 0 && width + len / 2 > target && rows.length < maxRows) {
      rows.push([]);
      width = 0;
    }
    rows[rows.length - 1].push(w);
    width += len;
  }
  return rows;
}

const TINY_WORDS = /^(a|an|the|to|of|in|on|at|by|for|and|or|but|so|is|am|are|be|i|i'm|me|my|we|it|oh|ooh|ah|yeah)$/i;
const highlightCache = new Map<string, Set<number>>();

export function highlightSet(line: KineticLine, seed: number): Set<number> {
  const key = `${seed}|${line.text}`;
  const hit = highlightCache.get(key);
  if (hit) return hit;

  const r = rng(seed ^ 0x51ed27);
  const usable = line.words.map((w, i) => ({ w, i })).filter(({ w }) => !w.backing);
  let pool = usable.filter(({ w }) => !TINY_WORDS.test(w.text.replace(/[^\p{L}']/gu, '')));
  if (!pool.length) pool = usable;
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const count = Math.max(1, Math.min(4, pool.length, Math.round(line.words.length * (0.18 + r() * 0.17))));
  const out = new Set(pool.slice(0, count).map(({ i }) => i));
  if (highlightCache.size > 2000) highlightCache.clear();
  highlightCache.set(key, out);
  return out;
}

export function wordColor(line: KineticLine, index: number, palette: Palette, rawSeed: number): string {
  const seed = rawSeed >>> 0;
  const w = line.words[index];
  if (w?.backing) return SECONDARY;
  return highlightSet(line, seed).has(index) ? vivid(palette.accents[(seed >>> 3) % 3]) : LABEL;
}

const graphemes =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' })
    : null;
const VIRAMA = /[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D4D]$/;
const JOINER = /^[\u200C\u200D]/;

export function splitLetters(word: string): string[] {
  const clusters: string[] = graphemes
    ? Array.from(graphemes.segment(word), (s: any) => s.segment)
    : (word.match(/\P{M}\p{M}*/gu) ?? [word]);
  const out: string[] = [];
  for (const c of clusters) {
    const prev = out[out.length - 1];
    if (prev && (VIRAMA.test(prev) || JOINER.test(c))) out[out.length - 1] = prev + c;
    else out.push(c);
  }
  return out;
}

type RGBA = [number, number, number, number];

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

export function parseColor(c: string): RGBA {
  const hex = c.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map(x => x + x).join('') : hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const nums = (c.match(/-?[\d.]+/g) ?? []).map(Number);
  if (/^hsla?/i.test(c.trim())) {
    const [r, g, b] = hslToRgb(nums[0] ?? 0, (nums[1] ?? 0) / 100, (nums[2] ?? 100) / 100);
    return [r, g, b, nums[3] ?? 1];
  }
  if (/^rgba?/i.test(c.trim())) return [nums[0] ?? 255, nums[1] ?? 255, nums[2] ?? 255, nums[3] ?? 1];
  return [245, 245, 247, 1];
}

export function pastel(color: string, lightness = 0.84, saturation?: number): string {
  const [r, g, b] = parseColor(color).map(v => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  }
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const [nr, ng, nb] = hslToRgb(h, saturation ?? Math.min(0.85, Math.max(0.45, s)), lightness);
  return `rgb(${Math.round(nr)}, ${Math.round(ng)}, ${Math.round(nb)})`;
}

export function vivid(color: string, lightness = 0.7): string {
  return pastel(color, lightness, 0.95);
}

export function lyricShadow(color?: string): string {
  const depth = '0 0.035em 0.22em rgba(0, 0, 0, 0.5)';
  if (!color || color === LABEL || color === SECONDARY) return depth;
  const [r, g, b] = parseColor(color);
  return `${depth}, 0 0 0.6em rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.5)`;
}

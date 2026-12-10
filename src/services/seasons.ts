// Seasonal events: which one is active today, and what it looks like.
//
// Everything here is hard-coded on purpose: no network, no settings to forget.
// Windows are LOCAL calendar dates, inclusive on both ends.
//
//   Fixed-date events repeat every year (Christmas, New Year, Valentine's ...).
//   Moving festivals (Diwali, Holi, Eid, Lunar New Year) follow lunar calendars,
//   so their dates are listed per year. The 2027-2028 dates were checked against
//   several calendar sources. Once the table runs out, those events simply do not
//   appear (nothing breaks); add the next years to MOVING below.
//
// If two windows overlap, the event listed first in EVENTS wins.

export type EffectId =
  | 'snow'
  | 'confetti'
  | 'hearts'
  | 'lanterns'
  | 'powder'
  | 'stars'
  | 'leaves'
  | 'notes'
  | 'bats'
  | 'sparks';

export interface SeasonEvent {
  id: string;
  name: string;
  /** One-time toast text the first time this event is seen each year. */
  greeting: string;
  effect: EffectId;
  /** Extra decoration (the Christmas snowmen). */
  decor?: 'christmas';
}

/** [month 1-12, day 1-31] */
type MD = readonly [number, number];
type Window = readonly [MD, MD];

interface EventDef extends SeasonEvent {
  /** Repeats every year. `from > to` means the window wraps over New Year. */
  yearly?: Window;
  /** Explicit windows per year, for festivals that follow a lunar calendar. */
  moving?: Record<number, Window>;
}

// Order = priority when windows overlap (e.g. Diwali 2027 overlaps Halloween).
const EVENTS: readonly EventDef[] = [
  {
    id: 'christmas',
    name: 'Christmas',
    greeting: 'Merry Christmas! Snow is falling in FreQ ❄️',
    effect: 'snow',
    decor: 'christmas',
    yearly: [[12, 3], [12, 30]],
  },
  {
    id: 'newyear',
    name: 'New Year',
    greeting: 'Happy New Year! 🎉',
    effect: 'confetti',
    yearly: [[12, 31], [1, 2]],
  },
  {
    id: 'lunarnewyear',
    name: 'Lunar New Year',
    greeting: 'Happy Lunar New Year! 🏮',
    effect: 'lanterns',
    // Eve through day 3.
    moving: {
      2027: [[2, 5], [2, 8]],
      2028: [[1, 25], [1, 28]],
    },
  },
  {
    id: 'valentines',
    name: "Valentine's Day",
    greeting: "Happy Valentine's Day 💜",
    effect: 'hearts',
    yearly: [[2, 12], [2, 14]],
  },
  {
    id: 'eid',
    name: 'Eid al-Fitr',
    greeting: 'Eid Mubarak! 🌙',
    effect: 'stars',
    // Eid depends on moon sighting (it can shift by a day), so the window is generous.
    moving: {
      2027: [[3, 9], [3, 11]],
      2028: [[2, 25], [2, 28]],
    },
  },
  {
    id: 'holi',
    name: 'Holi',
    greeting: 'Happy Holi! 🎨',
    effect: 'powder',
    // Holika Dahan eve through the day after the main colour day.
    moving: {
      2027: [[3, 21], [3, 23]],
      2028: [[3, 10], [3, 12]],
    },
  },
  {
    id: 'earthday',
    name: 'Earth Day',
    greeting: 'Happy Earth Day 🌍',
    effect: 'leaves',
    yearly: [[4, 21], [4, 22]],
  },
  {
    id: 'worldmusicday',
    name: 'World Music Day',
    greeting: 'Happy World Music Day! 🎶',
    effect: 'notes',
    yearly: [[6, 20], [6, 21]],
  },
  {
    id: 'diwali',
    name: 'Diwali',
    greeting: 'Happy Diwali! 🪔',
    effect: 'sparks',
    // The five days of the festival, with the main day (Lakshmi Puja) in the middle.
    moving: {
      2027: [[10, 27], [10, 31]],
      2028: [[10, 15], [10, 19]],
    },
  },
  {
    id: 'halloween',
    name: 'Halloween',
    greeting: 'Happy Halloween! 🎃',
    effect: 'bats',
    yearly: [[10, 28], [10, 31]],
  },
];

const md = (m: number, d: number) => m * 100 + d;

function inWindow(win: Window, m: number, d: number): boolean {
  const from = md(win[0][0], win[0][1]);
  const to = md(win[1][0], win[1][1]);
  const now = md(m, d);
  return from <= to ? now >= from && now <= to : now >= from || now <= to; // wraps New Year
}

function matches(def: EventDef, date: Date): boolean {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  if (def.moving) {
    const win = def.moving[y];
    if (win && inWindow(win, m, d)) return true;
  }
  if (def.yearly) {
    // A window that wraps New Year (Dec 31 - Jan 2) is one event spanning two calendar years.
    return inWindow(def.yearly, m, d);
  }
  return false;
}

function strip(def: EventDef): SeasonEvent {
  const { yearly: _y, moving: _m, ...event } = def;
  return event;
}

export const SEASON_PREVIEW_KEY = 'freq_season_preview';
export const SEASON_PREVIEW_EVENT = 'freq-season-preview-change';
export const SEASON_GREET_EVENT = 'freq-season-greet-preview';
export const SEASON_EVENTS: readonly SeasonEvent[] = EVENTS.map(strip);
export const SEASON_IDS = EVENTS.map(e => e.id);

function readPreviewStorage(): string {
  try {
    return (
      sessionStorage.getItem(SEASON_PREVIEW_KEY)?.trim() ||
      localStorage.getItem(SEASON_PREVIEW_KEY)?.trim() ||
      ''
    );
  } catch {
    return '';
  }
}

/** Test/dev override: 'off' forces no festival, an event id forces that event, null follows date. */
export function getSeasonPreview(): string | null {
  const raw = readPreviewStorage();
  if (!raw) return null;
  if (raw === 'off' || EVENTS.some(e => e.id === raw)) return raw;
  return null;
}

export function setSeasonPreview(id: string | null): void {
  const next = id === 'off' || (id && EVENTS.some(e => e.id === id)) ? id : null;
  try {
    if (next) sessionStorage.setItem(SEASON_PREVIEW_KEY, next);
    else {
      sessionStorage.removeItem(SEASON_PREVIEW_KEY);
      localStorage.removeItem(SEASON_PREVIEW_KEY);
    }
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SEASON_PREVIEW_EVENT, { detail: next }));
  }
}

export function previewSeasonGreeting(id?: string): void {
  if (typeof window === 'undefined') return;
  const target = id ? EVENTS.find(e => e.id === id) : getActiveSeason();
  if (!target) return;
  window.dispatchEvent(new CustomEvent(SEASON_GREET_EVENT, { detail: target.greeting }));
}

/** The event running on `date` (local time), or null. */
export function getActiveSeason(date: Date = new Date()): SeasonEvent | null {
  const preview = getSeasonPreview();
  if (preview === 'off') return null;
  if (preview) {
    const forced = EVENTS.find(e => e.id === preview);
    if (forced) return strip(forced);
  }
  const hit = EVENTS.find(e => matches(e, date));
  return hit ? strip(hit) : null;
}

/** The next event that starts after `date`, with its start date. Searches up to 400 days ahead. */
export function getNextSeason(date: Date = new Date()): { event: SeasonEvent; starts: Date } | null {
  const base = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const today = EVENTS.find(e => matches(e, base));
  for (let i = 1; i <= 400; i += 1) {
    const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const hit = EVENTS.find(e => matches(e, day));
    if (hit && hit !== today) return { event: strip(hit), starts: day };
  }
  return null;
}

/** When the currently-active event ends (the last day of its window), for "until Dec 30" labels. */
export function getSeasonEnd(date: Date = new Date()): Date | null {
  const base = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const active = EVENTS.find(e => matches(e, base));
  if (!active) return null;
  let last = base;
  for (let i = 1; i <= 40; i += 1) {
    const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    if (EVENTS.find(e => matches(e, day)) !== active) break;
    last = day;
  }
  return last;
}

export function getSeasonStatusLine(date: Date = new Date()): string {
  const preview = getSeasonPreview();
  if (preview === 'off') return 'Simulated off in Developer mode';
  const active = getActiveSeason(date);
  if (active) {
    if (preview) return `Simulating in Developer mode: ${active.name}`;
    const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const end = getSeasonEnd(date);
    return `Active now: ${active.name}${end ? `, until ${fmt(end)}` : ''}`;
  }
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const next = getNextSeason(date);
  return next ? `Next: ${next.event.name}, ${fmt(next.starts)}` : '';
}

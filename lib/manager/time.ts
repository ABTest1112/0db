// Timezone math for daily post slots using only Intl (no date libs). Safe on server and client.

export type DateKey = string; // YYYY-MM-DD (a calendar day in some timezone)

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export const POST_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function zonedParts(date: Date, tz: string) {
  const parts = formatter(tz).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
    second: get("second"),
  };
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function parseKey(key: DateKey): [number, number, number] {
  const [y, m, d] = key.split("-").map(Number);
  return [y, m, d];
}

function parseTime(time: string): [number, number] {
  const [h, m] = time.split(":").map(Number);
  return [h, m];
}

function offsetMs(date: Date, tz: string) {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant when the wall clock in `tz` reads `dateKey time`. */
export function zonedTimeToUtc(dateKey: DateKey, time: string, tz: string): Date {
  const [y, m, d] = parseKey(dateKey);
  const [hh, mm] = parseTime(time);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = offsetMs(new Date(guess), tz);
  let t = guess - first;
  // Re-check across DST transitions.
  const second = offsetMs(new Date(t), tz);
  if (second !== first) t = guess - second;
  return new Date(t);
}

export function dateKeyInTz(date: Date, tz: string): DateKey {
  const p = zonedParts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function timeInTz(date: Date, tz: string): string {
  const p = zonedParts(date, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function addDays(key: DateKey, n: number): DateKey {
  const [y, m, d] = parseKey(key);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function diffDays(a: DateKey, b: DateKey): number {
  const [ay, am, ad] = parseKey(a);
  const [by, bm, bd] = parseKey(b);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
}

export function weekdayShort(key: DateKey): string {
  const [y, m, d] = parseKey(key);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Monday of the week containing `key`. */
export function startOfWeek(key: DateKey): DateKey {
  const [y, m, d] = parseKey(key);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(key, -((dow + 6) % 7));
}

export function dayOfMonth(key: DateKey): number {
  return parseKey(key)[2];
}

export function monthDay(key: DateKey): string {
  const [, m, d] = parseKey(key);
  return `${MONTHS[m - 1]} ${d}`;
}

export function weekRangeLabel(weekStart: DateKey): string {
  const end = addDays(weekStart, 6);
  const [, sm] = parseKey(weekStart);
  const [, em, ed] = parseKey(end);
  return sm === em ? `${monthDay(weekStart)} – ${ed}` : `${monthDay(weekStart)} – ${MONTHS[em - 1]} ${ed}`;
}

/** "Today 18:00", "Tue 18:00" (within a week) or "Dec 12 18:00". */
export function slotLabel(at: Date, tz: string, now: Date): string {
  const key = dateKeyInTz(at, tz);
  const today = dateKeyInTz(now, tz);
  const diff = diffDays(key, today);
  const time = timeInTz(at, tz);
  if (diff === 0) return `Today ${time}`;
  if (diff === 1) return `Tomorrow ${time}`;
  if (diff > 1 && diff < 7) return `${weekdayShort(key)} ${time}`;
  return `${monthDay(key)} ${time}`;
}

export type Slot = { date: DateKey; at: Date };

/**
 * The next `count` daily slots at `postTime` in `tz`, starting from `startDate` (default: today),
 * skipping days already in `occupied` and slots that are already in the past.
 */
export function nextFreeSlots(opts: {
  postTime: string;
  timezone: string;
  count: number;
  now: Date;
  startDate?: DateKey;
  occupied?: Set<DateKey>;
  maxSearchDays?: number;
}): Slot[] {
  const { postTime, timezone, count, now, occupied } = opts;
  const today = dateKeyInTz(now, timezone);
  const start = opts.startDate && opts.startDate > today ? opts.startDate : today;
  const max = opts.maxSearchDays ?? 120;
  const slots: Slot[] = [];
  for (let i = 0; i < max && slots.length < count; i++) {
    const date = addDays(start, i);
    if (occupied?.has(date)) continue;
    const at = zonedTimeToUtc(date, postTime, timezone);
    if (at.getTime() <= now.getTime()) continue;
    slots.push({ date, at });
  }
  return slots;
}

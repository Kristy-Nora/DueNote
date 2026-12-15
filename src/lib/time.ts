/** Fixed-offset abbreviations (hours from UTC). These never change with the season. */
const FIXED: Record<string, number> = {
  AOE: -12, UTC: 0, GMT: 0, Z: 0,
  PST: -8, PDT: -7, MST: -7, MDT: -6, CST: -6, CDT: -5, EST: -5, EDT: -4,
  CET: 1, CEST: 2, BST: 1, JST: 9, KST: 9, IST: 5.5, SGT: 8, HKT: 8,
};

/**
 * Seasonal zones: "PT" (as ccfddl writes it) means US Pacific time with daylight saving,
 * i.e. UTC-8 in winter and UTC-7 in summer. These need the date to know the offset.
 */
const SEASONAL: Record<string, string> = {
  PT: "America/Los_Angeles", "PACIFIC TIME": "America/Los_Angeles", "US/PACIFIC": "America/Los_Angeles",
  MT: "America/Denver", "MOUNTAIN TIME": "America/Denver",
  CT: "America/Chicago", "CENTRAL TIME": "America/Chicago",
  ET: "America/New_York", "EASTERN TIME": "America/New_York", "US/EASTERN": "America/New_York",
};

const AOE = -12;

type Zone = { fixed: number } | { iana: string };

/** Resolve a ccfddl timezone string; null when it is not recognized. Missing means AoE (ccfddl convention). */
export function parseTz(tz?: string): Zone | null {
  if (!tz || !tz.trim()) return { fixed: AOE };
  const raw = tz.trim();
  const t = raw.toUpperCase();
  if (t in FIXED) return { fixed: FIXED[t] };
  if (t in SEASONAL) return { iana: SEASONAL[t] };
  const m = t.match(/^(?:UTC|GMT)?\s*([+-])\s*(\d{1,2})(?:([:.])(\d{1,2}))?$/);
  if (m) {
    const sign = m[1] === "-" ? -1 : 1;
    // "5:30" is hours:minutes, "5.5" is a decimal fraction of an hour
    const frac = m[4] ? (m[3] === ":" ? Number(m[4]) / 60 : Number(`0.${m[4]}`)) : 0;
    return { fixed: sign * (Number(m[2]) + frac) };
  }
  if (/^[A-Za-z_]+\/[A-Za-z_\/+-]+$/.test(raw) && ianaOffsetMs(raw, 0) !== null) return { iana: raw };
  return null;
}

export const isKnownTz = (tz?: string) => parseTz(tz) !== null;

const fmtCache = new Map<string, Intl.DateTimeFormat>();

/** Offset of an IANA zone from UTC, in ms, at the instant `utcMs`. */
function ianaOffsetMs(zone: string, utcMs: number): number | null {
  try {
    let f = fmtCache.get(zone);
    if (!f) {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone: zone, hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
      });
      fmtCache.set(zone, f);
    }
    const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return asUtc - Math.floor(utcMs / 1000) * 1000;
  } catch {
    return null;
  }
}

/**
 * Hours offset from UTC for a timezone string such as "UTC-12", "AoE", "UTC+8", "UTC+5:30", "PT".
 * For seasonal zones pass `atUtcMs` to get the offset in force at that instant (defaults to now).
 * Unrecognized strings fall back to AoE.
 */
export function tzOffsetHours(tz?: string, atUtcMs: number = Date.now()): number {
  const z = parseTz(tz);
  if (!z) return AOE;
  if ("fixed" in z) return z.fixed;
  return (ianaOffsetMs(z.iana, atUtcMs) ?? 0) / 3600_000;
}

/** Convert a ccfddl wall-clock time in its conference timezone to UTC epoch ms. */
export function toUtcMs(raw: string | undefined, tz?: string): number | null {
  if (!raw) return null;
  const m = String(raw).match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const wall = Date.UTC(y, mo - 1, d, m[4] ? +m[4] : 23, m[5] ? +m[5] : 59, m[6] ? +m[6] : 59);
  if (!Number.isFinite(wall)) return null;
  const z = parseTz(tz) ?? { fixed: AOE };
  if ("fixed" in z) return wall - z.fixed * 3600_000;
  // Wall clock -> instant in a zone with DST: guess with the offset at the wall time, then refine once.
  const o1 = ianaOffsetMs(z.iana, wall);
  if (o1 === null) return wall - AOE * 3600_000;
  const guess = wall - o1;
  const o2 = ianaOffsetMs(z.iana, guess) ?? o1;
  return wall - o2;
}
export interface Parts { days: number; hours: number; minutes: number; seconds: number }

export function splitMs(ms: number): Parts {
  const s = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatCountdown(ms: number): string {
  const p = splitMs(ms);
  const clock = `${pad(p.hours)}:${pad(p.minutes)}:${pad(p.seconds)}`;
  return p.days > 0 ? `${p.days}天 ${clock}` : clock;
}

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

/** Local wall-clock time, e.g. 2027-01-12 19:59 周二 */
export function formatLocal(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())} 周${WEEK[d.getDay()]}`;
}

export function localTzLabel(): string {
  const off = -new Date().getTimezoneOffset() / 60;
  const name = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (name === "Asia/Shanghai" || name === "Asia/Chongqing") return "北京时间";
  return `本地时间 UTC${off >= 0 ? "+" : ""}${off}`;
}

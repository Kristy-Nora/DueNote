const NAMED: Record<string, number> = {
  AOE: -12, UTC: 0, GMT: 0, Z: 0,
  PST: -8, PDT: -7, MST: -7, MDT: -6, CST: -6, CDT: -5, EST: -5, EDT: -4,
  CET: 1, CEST: 2, BST: 1, JST: 9, KST: 9, IST: 5.5, SGT: 8, HKT: 8,
};

/** Hours offset from UTC for a ccfddl timezone string such as "UTC-12", "AoE", "UTC+8", "UTC+5:30". */
export function tzOffsetHours(tz?: string): number {
  if (!tz) return -12; // ccfddl convention: missing timezone means AoE
  const t = tz.trim().toUpperCase();
  if (t in NAMED) return NAMED[t];
  const m = t.match(/^(?:UTC|GMT)?\s*([+-])\s*(\d{1,2})(?:[:.](\d{1,2}))?$/);
  if (!m) return -12;
  const sign = m[1] === "-" ? -1 : 1;
  const mins = m[3] ? (m[3].length === 1 ? Number(m[3]) * 6 : Number(m[3])) : 0;
  return sign * (Number(m[2]) + mins / 60);
}

/** Convert a ccfddl wall-clock time in its conference timezone to UTC epoch ms. */
export function toUtcMs(raw: string | undefined, tz?: string): number | null {
  if (!raw) return null;
  const m = String(raw).match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const local = Date.UTC(y, mo - 1, d, m[4] ? +m[4] : 23, m[5] ? +m[5] : 59, m[6] ? +m[6] : 59);
  const ms = local - tzOffsetHours(tz) * 3600_000;
  return Number.isFinite(ms) ? ms : null;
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

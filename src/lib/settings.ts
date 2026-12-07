export interface ColorSettings {
  criticalDays: number;
  warningDays: number;
  critical: string;
  warning: string;
  normal: string;
}

export const DEFAULT_SETTINGS: ColorSettings = {
  criticalDays: 7,
  warningDays: 30,
  critical: "#ef4444",
  warning: "#f59e0b",
  normal: "#10b981",
};

export const PASSED_COLOR = "#9ca3af";
export const TBD_COLOR = "#6366f1";

export type Level = "critical" | "warning" | "normal" | "passed" | "tbd";

export function levelOf(remainMs: number | null, passed: boolean, s: ColorSettings): Level {
  if (remainMs === null) return passed ? "passed" : "tbd";
  const days = remainMs / 86400_000;
  if (days <= s.criticalDays) return "critical";
  if (days <= s.warningDays) return "warning";
  return "normal";
}

export function colorOf(level: Level, s: ColorSettings): string {
  if (level === "passed") return PASSED_COLOR;
  if (level === "tbd") return TBD_COLOR;
  return s[level];
}

/** Short (at most 4 characters) names of the CCF categories, used on tags. */
export const SHORT_CATEGORY: Record<string, string> = {
  AI: "人工智能",
  DB: "数据挖掘",
  NW: "网络",
  SC: "安全",
  SE: "软件工程",
  DS: "体系结构",
  CT: "理论",
  CG: "多媒体",
  HI: "人机交互",
  MX: "交叉综合",
};

const HEX = /^#[0-9a-f]{6}$/i;

/** Repair settings read from storage: wrong types, bad colours or swapped thresholds fall back to defaults. */
export function sanitizeSettings(raw: unknown): ColorSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const day = (v: unknown, d: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 1 && n <= 365 ? n : d;
  };
  const col = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v : d);
  const s: ColorSettings = {
    criticalDays: day(r.criticalDays, DEFAULT_SETTINGS.criticalDays),
    warningDays: day(r.warningDays, DEFAULT_SETTINGS.warningDays),
    critical: col(r.critical, DEFAULT_SETTINGS.critical),
    warning: col(r.warning, DEFAULT_SETTINGS.warning),
    normal: col(r.normal, DEFAULT_SETTINGS.normal),
  };
  if (s.warningDays <= s.criticalDays) s.warningDays = Math.min(366, s.criticalDays + 1);
  return s;
}

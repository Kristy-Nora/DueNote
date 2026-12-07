import type { CheckState, Conference, Milestone, MilestoneKind, Requirement, TargetStatus } from "../types";
import { TOPICS, nextDeadline } from "./data";
import { SHORT_CATEGORY } from "./settings";

const DAY = 86400_000;

export const STATUSES: TargetStatus[] = ["preparing", "submitted", "rebuttal", "accepted", "rejected", "dropped"];
export const isStatus = (v: unknown): v is TargetStatus => STATUSES.includes(v as TargetStatus);

/** The four steps of the progress bar; the last one splits into 录用 / 拒稿. */
export const STEPS: TargetStatus[] = ["preparing", "submitted", "rebuttal"];
export const STEP_INDEX: Record<TargetStatus, number> = { preparing: 0, submitted: 1, rebuttal: 2, accepted: 3, rejected: 3, dropped: -1 };

/** Clicking the current step again steps back one, so a misclick is undone with the same click. */
export function stepBack(v: TargetStatus): TargetStatus | null {
  if (v === "submitted") return "preparing";
  if (v === "rebuttal") return "submitted";
  if (v === "accepted" || v === "rejected") return "rebuttal";
  return null;
}

/** Keep only known statuses (old files hold preparing / submitted / dropped, which stay valid). */
export function cleanStatuses(raw: unknown): Record<string, TargetStatus> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, v]) => isStatus(v))) as Record<string, TargetStatus>;
}

export function cleanNumbers(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, v]) => typeof v === "number" && Number.isFinite(v))) as Record<string, number>;
}

const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 60) : []);
export function cleanChecks(raw: unknown): Record<string, CheckState> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, CheckState> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v && typeof v === "object") out[k] = { done: strs((v as CheckState).done), custom: strs((v as CheckState).custom) };
  }
  return out;
}

/* ---------------- countdown target ---------------- */

export interface Target {
  at: number;
  kind: MilestoneKind;
}

/** The rebuttal date: the one the user typed, else the one in the data. */
export function rebuttalOf(c: Conference, typed?: number): number | null {
  if (typed) return typed;
  return c.milestones.find((m) => m.kind === "rebuttal" && m.at !== null)?.at ?? null;
}

/** What the big number counts down to, given where the user is with this paper. */
export function targetOf(c: Conference, status: TargetStatus | undefined, rebuttalAt: number | undefined, now: number): Target | null {
  if (status === "accepted" || status === "rejected") return null;
  if (status === "rebuttal") {
    const at = rebuttalOf(c, rebuttalAt);
    return at && at > now ? { at, kind: "rebuttal" } : null;
  }
  const next = nextDeadline(c, now);
  if (next) return { at: next.at as number, kind: next.kind };
  if (status === "submitted") {
    const d = c.milestones.find((m) => m.kind === "decision" && m.at !== null && m.at > now);
    if (d) return { at: d.at as number, kind: "decision" };
  }
  return null;
}

/** Abstract and full deadlines of the round that matters now (the next one, else the last one). */
export function roundAxis(c: Conference, now: number): { abstract?: Milestone; full?: Milestone } {
  const next = nextDeadline(c, now);
  const sub = c.milestones.filter((m) => m.kind === "abstract" || m.kind === "full");
  const round = next?.roundIndex ?? sub[sub.length - 1]?.roundIndex;
  if (round === undefined) return {};
  const inRound = sub.filter((m) => m.roundIndex === round);
  return { abstract: inRound.find((m) => m.kind === "abstract"), full: inRound.find((m) => m.kind === "full") };
}

/* ---------------- checklist ---------------- */

/** Used when a conference's requirements have not been collected yet. */
export const GENERIC_CHECKS = [
  "用官方模板排版",
  "正文页数符合限制",
  "去掉作者信息（双盲）",
  "参考文献与附录格式检查",
  "在投稿系统注册并填好作者信息",
  "提交前完整通读一遍 PDF",
];

export function checkItems(req: Requirement | undefined, st: CheckState | undefined): string[] {
  const base = req ? req.requirements : GENERIC_CHECKS;
  return [...base, ...(st?.custom ?? [])];
}

export function checkProgress(req: Requirement | undefined, st: CheckState | undefined) {
  const items = checkItems(req, st);
  const done = items.filter((t) => st?.done.includes(t)).length;
  return { done, total: items.length };
}

/* ---------------- resubmission suggestions ---------------- */

export interface Suggestion {
  conf: Conference;
  at: number;
  reason: string;
}

const RANK_ORDER: Record<string, number> = { A: 0, B: 1, C: 2 };

/** A rough "which template family" so we can tell whether a paper moves over unchanged. */
function family(title: string, req?: Requirement): string | null {
  const f = `${req?.format ?? ""}`;
  if (/ACL|ARR/.test(f)) return "ACL";
  if (/ACM|acmart|sigconf/.test(f)) return "ACM";
  if (/AAAI/.test(f) || title === "AAAI") return "AAAI";
  if (/LNCS|Springer/.test(f)) return "Springer LNCS";
  if (/IEEE/.test(f)) return "IEEE";
  if (/USENIX/.test(f)) return "USENIX";
  if (/CVPR|ICCV/.test(f)) return "CVF";
  return null;
}
const pages = (req?: Requirement) => req?.pageLimit.match(/(\d+)\s*页/)?.[1];

function reasonFor(from: Conference, to: Conference, reqs: Record<string, Requirement>): string {
  const fa = family(from.title, reqs[from.title]);
  const fb = family(to.title, reqs[to.title]);
  const pa = pages(reqs[from.title]);
  const pb = pages(reqs[to.title]);
  if (fa && fa === fb) return pa && pb && pa !== pb ? `格式与 ${from.title} 相同，正文改成 ${pb} 页即可` : `格式与 ${from.title} 相同，可直接转`;
  if (fb) return `换成 ${fb} 模板${pb ? `，正文 ${pb} 页` : ""}`;
  const shared = (TOPICS[from.title] ?? []).filter((t) => (TOPICS[to.title] ?? []).includes(t)).slice(0, 2);
  if (shared.length) return `同样收 ${shared.join("、")} 方向`;
  return `同属${SHORT_CATEGORY[to.sub] ?? to.sub}方向`;
}

/** Same field, still at least two weeks to go, best CCF rank first. */
export function suggestFor(conf: Conference, all: Conference[], reqs: Record<string, Requirement>, now: number, n = 3): Suggestion[] {
  const topics = TOPICS[conf.title] ?? [];
  const overlap = (c: Conference) => (TOPICS[c.title] ?? []).filter((t) => topics.includes(t)).length;
  return all
    .filter((c) => c.key !== conf.key && c.sub === conf.sub && c.title !== conf.title)
    .map((c) => ({ c, next: nextDeadline(c, now) }))
    .filter(({ next }) => next && (next.at as number) - now >= 14 * DAY)
    .sort((a, b) => (RANK_ORDER[a.c.rank] ?? 9) - (RANK_ORDER[b.c.rank] ?? 9)
      || overlap(b.c) - overlap(a.c)
      || (a.next!.at as number) - (b.next!.at as number))
    .slice(0, n)
    .map(({ c, next }) => ({ conf: c, at: next!.at as number, reason: reasonFor(conf, c, reqs) }));
}

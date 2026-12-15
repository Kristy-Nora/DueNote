import type { ConfDoc, ConfEdition, Conference, Milestone, MilestoneKind } from "../types";
import { toUtcMs } from "./time";

/**
 * Personal "Agent 相关" quick filter. Off in public builds; turn it on for your own copy by putting
 * VITE_AGENT_FILTER=1 in a .env.local file (git-ignored) before `npm run tauri dev` / `npm run tauri build`.
 */
export const AGENT_FILTER = import.meta.env.VITE_AGENT_FILTER === "1";

/** Conferences most relevant to LLM-agent research (by ccfddl title). */
export const AGENT_PRESET = new Set([
  "AAAI", "IJCAI", "ICML", "ICLR", "NeurIPS", "ACL", "EMNLP", "NAACL", "COLING",
  "AAMAS", "ICAPS", "KR", "ECAI", "UAI", "WWW", "SIGKDD", "SIGIR", "CIKM", "WSDM", "IUI", "CHI",
  // CCF-C
  "AISTATS", "ACML", "PRICAI", "ICTAI", "IJCNN", "ICANN", "ICONIP", "NLPCC", "PAKDD", "KSEM", "CoNLL", "ECML-PKDD",
]);

export const RANKS = ["A", "B", "C"];

export const KIND_LABEL: Record<MilestoneKind, string> = {
  abstract: "摘要截止",
  full: "全文截止",
  rebuttal: "Rebuttal",
  decision: "录用通知",
};

/** Parse ccfddl YAML (only needed when syncing, so the parser is loaded on demand). */
export async function parseYaml(text: string): Promise<ConfDoc[]> {
  const { parse } = await import("yaml");
  const docs = parse(text, { uniqueKeys: false }) as ConfDoc[] | null;
  if (!Array.isArray(docs)) throw new Error("数据格式不正确");
  return slimDocs(docs);
}

const EDITION_KEYS = ["year", "id", "link", "timeline", "timezone", "date", "place"] as const;

/** Keep CCF-A/B/C conferences and only their latest edition: this is what gets cached. */
export function slimDocs(docs: ConfDoc[]): ConfDoc[] {
  const out: ConfDoc[] = [];
  for (const d of docs) {
    if (!d || typeof d.title !== "string" || typeof d.sub !== "string") continue;
    const rank = String(d.rank?.ccf ?? "").toUpperCase();
    if (!RANKS.includes(rank)) continue;
    const latest = latestEdition(d);
    const ed = latest && (Object.fromEntries(EDITION_KEYS.filter((k) => latest[k] != null).map((k) => [k, latest[k]])) as unknown as ConfEdition);
    out.push({ title: d.title, description: d.description, sub: d.sub, rank: { ccf: rank }, confs: ed ? [ed] : [] });
  }
  return out;
}

/** Research topics beyond the single CCF category (hand-curated, shown in the detail panel). */
export const TOPICS: Record<string, string[]> = {
  AAAI: ["机器学习", "知识表示", "规划", "多智能体", "NLP", "视觉"],
  IJCAI: ["机器学习", "知识表示", "规划", "多智能体", "NLP", "视觉"],
  ICML: ["机器学习", "强化学习", "优化", "LLM"],
  ICLR: ["表示学习", "深度学习", "强化学习", "LLM"],
  NeurIPS: ["机器学习", "强化学习", "LLM", "神经科学"],
  ACL: ["NLP", "LLM", "对话系统", "Agent"],
  EMNLP: ["NLP", "LLM", "对话系统", "Agent"],
  NAACL: ["NLP", "LLM", "对话系统", "Agent"],
  COLING: ["NLP", "计算语言学"],
  AAMAS: ["多智能体", "Agent", "博弈论", "强化学习"],
  ICAPS: ["规划", "调度", "Agent"],
  KR: ["知识表示", "推理"],
  ECAI: ["机器学习", "知识表示", "多智能体"],
  UAI: ["概率推理", "因果推断"],
  WWW: ["Web", "信息检索", "推荐", "Agentic Web"],
  SIGKDD: ["数据挖掘", "图学习", "推荐"],
  SIGIR: ["信息检索", "推荐", "RAG"],
  CIKM: ["信息检索", "知识管理", "数据挖掘"],
  WSDM: ["搜索", "数据挖掘", "推荐"],
  IUI: ["智能交互", "人机协作"],
  CHI: ["人机交互", "人机协作"],
  CVPR: ["计算机视觉"],
  ICCV: ["计算机视觉"],
  ECCV: ["计算机视觉"],
  ICRA: ["机器人", "具身智能"],
};

function latestEdition(d: ConfDoc) {
  const confs = (Array.isArray(d.confs) ? d.confs : []).filter((c) => c && Number.isFinite(Number(c.year)));
  confs.sort((a, b) => Number(b.year) - Number(a.year));
  return confs[0];
}

export function toConferences(docs: ConfDoc[]): Conference[] {
  const seen = new Map<string, Conference>();
  for (const d of docs) {
    try {
    const rank = String(d.rank?.ccf ?? "N").toUpperCase();
    if (!RANKS.includes(rank)) continue;
    const edition = latestEdition(d);
    const milestones: Milestone[] = [];
    const rounds = Array.isArray(edition?.timeline) ? edition.timeline.filter(Boolean) : [];
    rounds.forEach((t, roundIndex) => {
      const push = (kind: MilestoneKind, raw?: string) => {
        if (!raw) return;
        milestones.push({ kind, raw: String(raw), at: toUtcMs(String(raw), edition?.timezone), round: t.comment, roundIndex });
      };
      push("abstract", t.abstract_deadline);
      push("full", t.deadline);
      push("rebuttal", t.rebuttal_deadline);
      push("decision", t.decision_deadline);
    });
    const key = `${d.sub}/${d.title}`;
    seen.set(key, {
      key,
      title: d.title,
      fullName: d.description ?? d.title,
      sub: d.sub,
      rank,
      edition,
      milestones,
      roundCount: rounds.length,
    });
    } catch {
      /* one malformed entry must not hide every other conference */
    }
  }
  return [...seen.values()];
}

/** The next submission-related deadline (abstract or full paper) still in the future. */
export function nextDeadline(c: Conference, now: number): Milestone | null {
  let best: Milestone | null = null;
  for (const m of c.milestones) {
    if (m.kind !== "abstract" && m.kind !== "full") continue;
    if (m.at === null || m.at <= now) continue;
    if (!best || m.at < (best.at as number)) best = m;
  }
  return best;
}

export function hasTbd(c: Conference): boolean {
  return c.milestones.length === 0 || c.milestones.some((m) => (m.kind === "full" || m.kind === "abstract") && m.at === null);
}

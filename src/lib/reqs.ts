import { invoke } from "@tauri-apps/api/core";
import bundled from "../data/requirements.json";
import type { Conference, Requirement } from "../types";
import { loadJSON, saveJSON } from "./store";

/**
 * Where the shared requirements list is published. Once the project is on GitHub, put the raw URL
 * of src/data/requirements.json here (e.g. https://raw.githubusercontent.com/<you>/duenote/main/src/data/requirements.json).
 * From then on, editing that one file updates every installed copy on its next sync: no rebuild needed.
 */
export const REQ_URLS: string[] = [
  "https://raw.githubusercontent.com/Kristy-Nora/DueNote/main/src/data/requirements.json",
  // Mirror that usually loads faster in mainland China.
  "https://cdn.jsdelivr.net/gh/Kristy-Nora/DueNote@main/src/data/requirements.json",
];

export type Reqs = Record<string, Requirement>;
const CACHE = "ccf.reqs.v1";

// The conference feed and the CFP feed update independently. Match the edition,
// never the submission year (e.g. SIGMOD 2028 accepts papers in 2027).
/** Year of an edition label such as "ICML 2027", "AAAI-27", "OSDI '27" or "SC27"; undefined if none. */
export function editionYear(edition: string): number | undefined {
  const label = edition.split(/[（(]/)[0];
  const match = label.match(/20\d{2}/) ?? label.match(/(?:[-'’]|^SC)(\d{2})$/);
  return match ? Number(match[1] ? "20" + match[1] : match[0]) : undefined;
}

function matches(r: Requirement | undefined, year?: number) {
  if (!r || !year) return !!r;
  const label = editionYear(r.edition);
  return label === undefined || label === Number(year);
}

export function requirementsFor(confs: Conference[], latest: Reqs): Reqs {
  const result: Reqs = {};
  const local: Reqs = bundled;
  for (const { title, edition } of confs) {
    const req = [latest[title], local[title]].find((r) => matches(r, edition?.year));
    if (req) result[title] = req;
  }
  return result;
}

const isReq = (v: unknown): v is Requirement => {
  const r = v as Requirement;
  return !!r && typeof r === "object" && typeof r.edition === "string" && typeof r.format === "string"
    && typeof r.pageLimit === "string" && typeof r.verifiedAt === "string"
    && Array.isArray(r.requirements) && r.requirements.every((x) => typeof x === "string");
};

/** Keep only well-formed entries, so a broken remote file can never break the detail page. */
function clean(v: unknown): Reqs {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, r]) => isReq(r))) as Reqs;
}

/** Newer check date wins, per conference. */
function merge(a: Reqs, b: Reqs): Reqs {
  const out = { ...a };
  for (const [k, r] of Object.entries(b)) if (!out[k] || r.verifiedAt >= out[k].verifiedAt) out[k] = r;
  return out;
}

export function loadReqs(): Reqs {
  return merge(clean(bundled), clean(loadJSON(CACHE, {})));
}

/** Download the shared list; returns null when no source is configured or none could be reached. */
export async function fetchReqs(): Promise<Reqs | null> {
  for (const url of REQ_URLS) {
    try {
      const remote = clean(JSON.parse(await invoke<string>("fetch_json", { url })));
      if (Object.keys(remote).length) {
        saveJSON(CACHE, remote);
        return merge(clean(bundled), remote);
      }
    } catch {
      /* try the next source */
    }
  }
  return null;
}

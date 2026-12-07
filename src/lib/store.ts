import { invoke } from "@tauri-apps/api/core";
import snapshot from "../data/snapshot.json";
import type { ConfDoc } from "../types";
export { isTauri } from "./env";

const CACHE_KEY = "ccf.cache.v2";
const CACHE_AT = "ccf.cacheAt.v2";

/** Read a JSON value; a missing, corrupt or wrongly-typed value falls back to the default. */
export function loadJSON<T>(key: string, fallback: T, valid?: (v: unknown) => boolean): T {
  try {
    const v = localStorage.getItem(key);
    if (!v) return fallback;
    const parsed: unknown = JSON.parse(v);
    const ok = valid ? valid(parsed) : typeof parsed === typeof fallback && Array.isArray(parsed) === Array.isArray(fallback);
    return ok ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable: keep running in memory */
  }
}

export const isStringArray = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");
export const isStringRecord = (v: unknown) =>
  !!v && typeof v === "object" && !Array.isArray(v) && Object.values(v as object).every((x) => typeof x === "string");

export function clearAllLocal() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith("ccf.")).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export interface LocalData { docs: ConfDoc[]; source: "cache" | "snapshot"; at: number | null }

/** Cached data from the last successful sync, or the snapshot bundled with the app. */
export function loadLocalData(): LocalData {
  try {
    localStorage.removeItem("ccf.cache.v1"); // older versions cached the full YAML (several MB)
    localStorage.removeItem("ccf.cacheAt.v1");
  } catch {
    /* ignore */
  }
  const docs = loadJSON<ConfDoc[]>(CACHE_KEY, [], (v) => Array.isArray(v) && v.length >= 20);
  if (docs.length) return { docs, source: "cache", at: loadJSON<number | null>(CACHE_AT, null, (v) => typeof v === "number") };
  return { docs: snapshot as ConfDoc[], source: "snapshot", at: null };
}

export function saveCache(docs: ConfDoc[]) {
  saveJSON(CACHE_KEY, docs);
  saveJSON(CACHE_AT, Date.now());
}

/** Fetch the latest ccfddl YAML through the Rust side (no CORS limits). */
export const fetchRemote = () => invoke<string>("fetch_ccfddl");


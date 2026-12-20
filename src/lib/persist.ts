import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "./env";

/**
 * User data (favourites, progress, notes, note settings, todos) is kept in two small JSON files
 * in the app data folder: "main" is written only by the main window, "widget" only by the desktop
 * note. Every change is written to disk within a fraction of a second (atomically, with a backup),
 * so nothing is lost when the app is closed or killed.
 */
export type StateName = "main" | "widget";
type Bag = Record<string, unknown>;

const data: Record<StateName, Bag> = { main: {}, widget: {} };
let owner: StateName = "main";
let timer = 0;
let pending = Promise.resolve(true);

// Keys that older versions kept in browser storage, moved over once.
const LEGACY: Record<StateName, Record<string, string>> = {
  main: {
    starred: "ccf.starred", notes: "ccf.notes", status: "ccf.status", settings: "ccf.settings",
    ranks: "ccf.f.ranks2", cat: "ccf.f.cat", agentOnly: "ccf.f.agent",
  },
  widget: { prefs: "ccf.widget.prefs", geom: "ccf.widget.geom", open: "ccf.widget.open" },
};

async function read(name: StateName): Promise<Bag> {
  try {
    const text = isTauri() ? await invoke<string>("load_state", { name }) : localStorage.getItem(`duenote.${name}`);
    const v: unknown = text ? JSON.parse(text) : {};
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Bag) : {};
  } catch {
    return {};
  }
}

function migrate(name: StateName): boolean {
  let moved = false;
  for (const [key, old] of Object.entries(LEGACY[name])) {
    try {
      const raw = localStorage.getItem(old);
      if (raw !== null && data[name][key] === undefined) {
        data[name][key] = JSON.parse(raw);
        moved = true;
      }
    } catch {
      /* ignore unreadable legacy values */
    }
  }
  return moved;
}

/** Load both files before the window renders; the caller owns `me` and may only write to it. */
export async function initState(me: StateName) {
  owner = me;
  [data.main, data.widget] = await Promise.all([read("main"), read("widget")]);
  if (migrate(me)) await flush();
  if (isTauri()) {
    await getCurrentWindow().listen("update:prepare", async () => {
      await emit(`update:saved:${me}`, await flush());
    });
  }
  // Read-only windows (e.g. appearance) must never flush a stale snapshot.
  window.addEventListener("pagehide", () => void flush());
}

/** Re-read a file written by the other window. */
export async function reloadState(name: StateName) {
  data[name] = await read(name);
}

export function getState<T>(key: string, fallback: T, valid?: (v: unknown) => boolean, from: StateName = owner): T {
  const v = data[from][key];
  if (v === undefined) return fallback;
  const ok = valid ? valid(v) : typeof v === typeof fallback && Array.isArray(v) === Array.isArray(fallback);
  return ok ? (v as T) : fallback;
}

export function setState(key: string, value: unknown) {
  if (JSON.stringify(data[owner][key]) === JSON.stringify(value)) return;
  data[owner][key] = value;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void flush(), 150);
}

/** Write now (used before closing a window). Saves run one after another, never in parallel. */
export function flush(): Promise<boolean> {
  window.clearTimeout(timer);
  const name = owner;
  const text = JSON.stringify(data[name]);
  pending = pending.then(async () => {
    try {
      if (isTauri()) {
        await invoke("save_state", { name, data: text });
        await emit(`state:${name}`);
      } else {
        localStorage.setItem(`duenote.${name}`, text);
      }
      return true;
    } catch {
      /* keep the data in memory; the next change retries */
      return false;
    }
  });
  return pending;
}

export function resetState() {
  data[owner] = {};
  return flush();
}

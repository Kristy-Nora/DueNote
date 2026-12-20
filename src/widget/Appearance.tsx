import { useEffect, useState } from "react";
import { emitTo } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "../lib/env";
import { getState } from "../lib/persist";

type Preset = "glass" | "light" | "night" | "aurora" | "sunset" | "ocean" | "matcha" | "sakura" | "grape" | "paper" | "clear";
export interface Prefs { preset: Preset; opacity: number; scale: number; seconds: boolean; memo: string; showTodos: boolean; showMemo: boolean }
export type AppearanceChange = Partial<Omit<Prefs, "memo">>;

/** Looks for the note. Every one keeps text readable: light text on darker glass, dark text on light glass. */
const PRESETS: [Preset, string][] = [
  ["glass", "液态玻璃"], ["light", "浅色玻璃"], ["night", "夜色玻璃"],
  ["aurora", "极光"], ["sunset", "日落"], ["ocean", "海盐"],
  ["matcha", "抹茶"], ["sakura", "樱花"], ["grape", "葡萄"],
  ["paper", "便签纸"], ["clear", "极简"],
];
const OLD_PRESET: Record<string, Preset> = { frost: "glass", smoke: "night" };
const DEFAULT_APPEARANCE = { preset: "glass", opacity: 0.5, scale: 1 } as const;
const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export function loadPrefs(): Prefs {
  const r = getState<Partial<Prefs>>("prefs", {}, undefined, "widget");
  return {
    preset: PRESETS.some(([p]) => p === r.preset) ? (r.preset as Preset) : OLD_PRESET[String(r.preset)] ?? DEFAULT_APPEARANCE.preset,
    opacity: clamp(r.opacity, 0, 1, DEFAULT_APPEARANCE.opacity),
    scale: clamp(r.scale, 0.8, 1.4, DEFAULT_APPEARANCE.scale),
    seconds: typeof r.seconds === "boolean" ? r.seconds : true,
    memo: typeof r.memo === "string" ? r.memo.slice(0, 500) : "",
    showTodos: typeof r.showTodos === "boolean" ? r.showTodos : true,
    showMemo: typeof r.showMemo === "boolean" ? r.showMemo : true,
  };
}

// Only the note writes state-widget.json. Never send stale memo text with a style change.
export function Appearance() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [failed, setFailed] = useState(false);
  const set = (patch: AppearanceChange) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
    if (isTauri()) {
      emitTo("widget", "appearance:change", patch).then(() => setFailed(false), () => setFailed(true));
    } else {
      window.opener?.postMessage({ type: "appearance", patch }, location.origin);
    }
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (isTauri()) void getCurrentWindow().close();
      else window.close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <main className="w-panel">
      <div className="w-panel-head">
        <span>风格</span>
        <button className="w-reset" title="恢复液态玻璃、50% 浓度和 100% 字号"
          onClick={() => set(DEFAULT_APPEARANCE)}>恢复默认外观</button>
      </div>
      <div className="w-presets" role="group" aria-label="便签风格">
        {PRESETS.map(([id, label]) => (
          <button key={id} className="w-chip" aria-pressed={prefs.preset === id} onClick={() => set({ preset: id })}>
            <i className={`w-swatch p-${id}`}><b>Aa</b></i>{label}
          </button>
        ))}
      </div>
      <div className="w-controls">
        <label className="w-range">
          <span>浓度</span>
          <input type="range" min={0} max={1} step={0.05} value={prefs.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} />
          <output>{Math.round(prefs.opacity * 100)}%</output>
        </label>
        <label className="w-range">
          <span>字号</span>
          <input type="range" min={0.8} max={1.4} step={0.05} value={prefs.scale} onChange={(e) => set({ scale: Number(e.target.value) })} />
          <output>{Math.round(prefs.scale * 100)}%</output>
        </label>
      </div>
      <div className="w-controls">
        {([["showTodos", "待办清单"], ["showMemo", "一句话备忘"], ["seconds", "显示秒"]] as const).map(([key, label]) => (
          <label className="w-switch" key={key}>
            <span>{label}</span>
            <input type="checkbox" role="switch" checked={prefs[key]} onChange={(e) => set({ [key]: e.target.checked })} /><i />
          </label>
        ))}
      </div>
      {failed && <div role="alert">同步失败，请重新打开外观设置。</div>}
    </main>
  );
}

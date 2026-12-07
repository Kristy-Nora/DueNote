import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { PhysicalPosition, PhysicalSize, availableMonitors, getCurrentWindow, primaryMonitor } from "@tauri-apps/api/window";
import { isTauri } from "../lib/env";
import { flush, getState, reloadState, setState } from "../lib/persist";
import { colorOf, levelOf, sanitizeSettings } from "../lib/settings";
import { splitMs } from "../lib/time";
import { KIND_MARK, STATUS_LABEL, type WidgetItem } from "../lib/widget";
import { useNow } from "../hooks";

type Preset = "glass" | "light" | "night" | "aurora" | "sunset" | "ocean" | "matcha" | "sakura" | "grape" | "paper" | "clear";
interface Prefs { preset: Preset; opacity: number; scale: number; seconds: boolean; memo: string; showTodos: boolean; showMemo: boolean }
interface Geom { x: number; y: number; w: number; h: number }
interface Todo { id: string; text: string; done: boolean }

/** Looks for the note. Every one keeps text readable: light text on darker glass, dark text on light glass. */
const PRESETS: [Preset, string][] = [
  ["glass", "液态玻璃"], ["light", "浅色玻璃"], ["night", "夜色玻璃"],
  ["aurora", "极光"], ["sunset", "日落"], ["ocean", "海盐"],
  ["matcha", "抹茶"], ["sakura", "樱花"], ["grape", "葡萄"],
  ["paper", "便签纸"], ["clear", "极简"],
];
/** Running papers first, then accepted ones, then the ones that are over. */
const GROUP: Record<string, number> = { accepted: 1, rejected: 2, dropped: 2 };
const KIND_TITLE: Record<string, string> = { abstract: "摘要截止", full: "全文截止", rebuttal: "Rebuttal 截止", decision: "录用通知" };
const OLD_PRESET: Record<string, Preset> = { frost: "glass", smoke: "night" };
const DEFAULT_PREFS: Prefs = { preset: "glass", opacity: 0.5, scale: 1, seconds: true, memo: "", showTodos: true, showMemo: true };
const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

function loadPrefs(): Prefs {
  const r = getState<Partial<Prefs>>("prefs", {});
  return {
    preset: PRESETS.some(([p]) => p === r.preset) ? (r.preset as Preset) : OLD_PRESET[String(r.preset)] ?? DEFAULT_PREFS.preset,
    opacity: clamp(r.opacity, 0, 1, DEFAULT_PREFS.opacity),
    scale: clamp(r.scale, 0.8, 1.4, 1),
    seconds: typeof r.seconds === "boolean" ? r.seconds : true,
    memo: typeof r.memo === "string" ? r.memo.slice(0, 500) : "",
    showTodos: typeof r.showTodos === "boolean" ? r.showTodos : true,
    showMemo: typeof r.showMemo === "boolean" ? r.showMemo : true,
  };
}

const isGeom = (v: unknown) => !!v && typeof v === "object" && ["x", "y", "w", "h"].every((k) => Number.isFinite((v as Record<string, number>)[k]));
const isTodo = (t: unknown) => !!t && typeof t === "object" && typeof (t as Todo).id === "string" && typeof (t as Todo).text === "string";
const loadItems = () => getState<WidgetItem[]>("widgetItems", [], Array.isArray, "main");
const loadColors = () => sanitizeSettings(getState("settings", {}, undefined, "main"));
const loadTodos = () => getState<Todo[]>("todos", [], (v) => Array.isArray(v) && v.every(isTodo)).slice(0, 50);
const win = isTauri() ? getCurrentWindow() : null;

/** Put the note back where it was, or in the top-right corner if that spot is no longer on any screen. */
async function restoreGeometry() {
  if (!win) return;
  try {
    const g = getState<Geom | null>("geom", null, isGeom);
    const mons = await availableMonitors();
    const visible = g && mons.some((m) =>
      g.x > m.position.x - g.w / 2 && g.x < m.position.x + m.size.width - 60 &&
      g.y >= m.position.y - 10 && g.y < m.position.y + m.size.height - 60);
    if (g && visible) {
      await win.setSize(new PhysicalSize(g.w, g.h));
      await win.setPosition(new PhysicalPosition(g.x, g.y));
    } else {
      const m = (await primaryMonitor()) ?? mons[0];
      if (m) {
        const size = await win.outerSize();
        const gap = Math.round(32 * m.scaleFactor);
        await win.setPosition(new PhysicalPosition(m.position.x + m.size.width - size.width - gap, m.position.y + gap * 2));
      }
    }
  } catch {
    /* keep the default position */
  } finally {
    await win.show().catch(() => {});
  }
}

export function Widget() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [items, setItems] = useState<WidgetItem[]>(loadItems);
  const [colors, setColors] = useState(loadColors);
  const [todos, setTodos] = useState<Todo[]>(loadTodos);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  /** The todo being edited in place (double-click), and its draft text. */
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const now = useNow(prefs.seconds ? 1000 : 30_000);

  useEffect(() => {
    setState("open", true);
    restoreGeometry();
    // The main window announces every save; pick up new favourites and colours.
    const offMain = isTauri()
      ? listen("state:main", async () => {
          await reloadState("main");
          setItems(loadItems());
          setColors(loadColors());
        })
      : null;
    if (!win) return () => void offMain?.then((off) => off());

    // Remember position and size straight from the event payloads: no extra calls while dragging.
    let geom = getState<Geom>("geom", { x: 0, y: 0, w: 260, h: 300 }, isGeom);
    const offs = [
      win.onMoved(({ payload }) => {
        geom = { ...geom, x: payload.x, y: payload.y };
        setState("geom", geom);
      }),
      win.onResized(({ payload }) => {
        geom = { ...geom, w: payload.width, h: payload.height };
        setState("geom", geom);
      }),
    ];
    return () => {
      offMain?.then((off) => off());
      offs.forEach((p) => p.then((off) => off()));
    };
  }, []);

  useEffect(() => setState("prefs", prefs), [prefs]);
  useEffect(() => setState("todos", todos), [todos]);

  const rows = useMemo(() => items
    .map((it) => {
      const next = it.deadlines.find(([at]) => at > now);
      const remain = next ? next[0] - now : null;
      const color = it.status === "accepted" ? "#e3b341" : colorOf(levelOf(remain, !it.tbd, colors), colors);
      return { ...it, next, remain, color };
    })
    .sort((a, b) => (GROUP[a.status] ?? 0) - (GROUP[b.status] ?? 0)
      || (a.remain ?? Infinity) - (b.remain ?? Infinity)), [items, now, colors]);

  const set = (patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch }));

  // Drag the note from anywhere except its controls.
  const onPointerDown = (e: PointerEvent) => {
    if (!win || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, input, textarea, .w-panel, .w-grip, .w-todo-text")) return;
    win.startDragging().catch(() => {});
  };

  const close = async () => {
    setState("open", false);
    await flush();
    if (win) invoke("close_widget").catch(() => {});
  };

  const addTodo = () => {
    const text = draft.trim().slice(0, 100);
    if (!text) return;
    setTodos((t) => [...t, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text, done: false }].slice(-50));
    setDraft("");
  };
  const onDraftKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) addTodo();
    if (e.key === "Escape") setDraft("");
  };
  const toggleTodo = (id: string) => setTodos((t) => t.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
  const removeTodo = (id: string) => setTodos((t) => t.filter((x) => x.id !== id));
  const startEdit = (t: Todo) => {
    setEditId(t.id);
    setEditText(t.text);
  };
  /** Save the edited text; clearing it removes the todo. */
  const commitEdit = () => {
    if (!editId) return;
    const text = editText.trim().slice(0, 100);
    if (text) setTodos((t) => t.map((x) => (x.id === editId ? { ...x, text } : x)));
    else removeTodo(editId);
    setEditId(null);
  };
  const onEditKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) commitEdit();
    if (e.key === "Escape") setEditId(null);
  };
  const sortedTodos = [...todos.filter((t) => !t.done), ...todos.filter((t) => t.done)];

  return (
    <div
      className={`w p-${prefs.preset}`}
      style={{ "--a": prefs.opacity, "--fs": prefs.scale } as CSSProperties}
      onPointerDown={onPointerDown}
    >
      <header className="w-head">
        <div className="w-tools">
          <button title="外观设置" onClick={() => setEditing((v) => !v)}>⚙</button>
          <button title="打开主窗口" onClick={() => win && invoke("show_main_window")}>⤢</button>
          <button title="收起便签" onClick={close}>✕</button>
        </div>
      </header>

      <div className="w-scroll">
        <ul className="w-list">
          {rows.length === 0 && <li className="w-empty">在主窗口给会议点上星星，倒计时就会出现在这里。</li>}
          {rows.map((r, i) => {
            const hero = i === 0 && r.remain !== null && !GROUP[r.status];
            const ended = r.status === "dropped" || r.status === "rejected";
            const p = r.remain !== null ? splitMs(r.remain) : null;
            const clock = p && `${String(p.hours).padStart(2, "0")}:${String(p.minutes).padStart(2, "0")}${prefs.seconds ? `:${String(p.seconds).padStart(2, "0")}` : ""}`;
            return (
              <li key={r.key} className={`w-row${hero ? " hero" : ""}${ended ? " dim" : ""}`} style={{ "--c": r.color } as CSSProperties}>
                <i className="w-bar" />
                <span className="w-name">{r.title}</span>
                {r.status !== "preparing" && <span className={`w-st st-${r.status}`}>{STATUS_LABEL[r.status]}</span>}
                <span className={`w-count${p ? "" : " past"}`}>
                  {p && r.next && <em className={`w-kind k-${r.next[1]}`} title={KIND_TITLE[r.next[1]]}>{KIND_MARK[r.next[1]]}</em>}
                  {!p ? (r.status === "accepted" ? "🎉" : r.status === "rejected" ? "看转投" : r.status === "rebuttal" ? "未设日期" : r.status === "submitted" ? "等结果" : r.tbd ? "待公布" : "已截稿") : p.days > 0 ? (
                    <><b>{p.days}</b>天 <small>{clock}</small></>
                  ) : (
                    <b>{clock}</b>
                  )}
                </span>
              </li>
            );
          })}
        </ul>

        {prefs.showTodos && <ul className="w-todos">
          {sortedTodos.map((t) => (
            <li key={t.id} className={`w-todo${t.done ? " done" : ""}`}>
              <button className="w-tick" title={t.done ? "标记为未完成" : "完成"} onClick={() => toggleTodo(t.id)}>{t.done ? "✓" : ""}</button>
              {editId === t.id ? (
                <input
                  className="w-edit"
                  autoFocus
                  value={editText}
                  maxLength={100}
                  onChange={(e) => setEditText(e.target.value)}
                  onKeyDown={onEditKey}
                  onBlur={commitEdit}
                  onFocus={(e) => e.target.select()}
                />
              ) : (
                <span className="w-todo-text" title="双击修改" onDoubleClick={() => startEdit(t)}>{t.text}</span>
              )}
              <button className="w-del" title="删除" onClick={() => removeTodo(t.id)}>×</button>
            </li>
          ))}
          <li className="w-add">
            <span className="w-plus">+</span>
            <input
              value={draft}
              maxLength={100}
              placeholder="添加待办，回车保存"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onDraftKey}
              onBlur={addTodo}
            />
          </li>
        </ul>}
      </div>

      {prefs.showMemo && <textarea
        className="w-memo"
        value={prefs.memo}
        maxLength={500}
        placeholder="写一句给自己的话，比如：多喝水！！"
        onChange={(e) => set({ memo: e.target.value })}
      />}

      {editing && (
        <div className="w-panel">
          <div className="w-panel-head">
            <span>外观</span>
            <button className="w-x" title="完成" onClick={() => setEditing(false)}>✓</button>
          </div>
          <div className="w-label">风格</div>
          <div className="w-presets">
            {PRESETS.map(([id, label]) => (
              <button key={id} className={`w-chip${prefs.preset === id ? " on" : ""}`} onClick={() => set({ preset: id })}>
                <i className={`w-swatch p-${id}`}><b>Aa</b></i>{label}
              </button>
            ))}
          </div>
          <label className="w-range"><span>浓度</span><input type="range" min={0} max={1} step={0.05} value={prefs.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} /></label>
          <label className="w-range"><span>字号</span><input type="range" min={0.8} max={1.4} step={0.05} value={prefs.scale} onChange={(e) => set({ scale: Number(e.target.value) })} /></label>
          <div className="w-label">显示内容</div>
          <label className="w-switch">
            <span>待办清单</span>
            <input type="checkbox" checked={prefs.showTodos} onChange={(e) => set({ showTodos: e.target.checked })} /><i />
          </label>
          <label className="w-switch">
            <span>一句话备忘</span>
            <input type="checkbox" checked={prefs.showMemo} onChange={(e) => set({ showMemo: e.target.checked })} /><i />
          </label>
          <label className="w-switch">
            <span>显示秒</span>
            <input type="checkbox" checked={prefs.seconds} onChange={(e) => set({ seconds: e.target.checked })} /><i />
          </label>
        </div>
      )}

      <div className="w-grip" title="拖动调整大小" onPointerDown={(e) => { e.stopPropagation(); win?.startResizeDragging("SouthEast").catch(() => {}); }} />
    </div>
  );
}

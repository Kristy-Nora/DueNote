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
import { loadPrefs, type Prefs, type AppearanceChange } from "./Appearance";

interface Geom { x: number; y: number; w: number; h: number }
interface Todo { id: string; text: string; done: boolean }

/** Running papers first, then accepted ones, then the ones that are over. */
const GROUP: Record<string, number> = { accepted: 1, rejected: 2, dropped: 2 };
const KIND_TITLE: Record<string, string> = { abstract: "摘要截止", full: "全文截止", rebuttal: "Rebuttal 截止", decision: "录用通知" };
const isGeom = (v: unknown) => !!v && typeof v === "object" && ["x", "y", "w", "h"].every((k) => Number.isFinite((v as Record<string, number>)[k]));
const isTodo = (t: unknown) => !!t && typeof t === "object" && typeof (t as Todo).id === "string" && typeof (t as Todo).text === "string";
const loadItems = () => getState<WidgetItem[]>("widgetItems", [], Array.isArray, "main");
const loadColors = () => sanitizeSettings(getState("settings", {}, undefined, "main"));
const loadTodos = () => getState<Todo[]>("todos", [], (v) => Array.isArray(v) && v.every(isTodo)).slice(0, 50);
const win = isTauri() ? getCurrentWindow() : null;

async function closeWidget() {
  setState("open", false);
  await flush();
  if (win) await invoke("close_widget").catch(() => {});
}

/** Put the note back where it was, or in the top-right corner if that spot is no longer on any screen. */
async function restoreGeometry() {
  if (!win) return;
  try {
    const g = getState<Geom | null>("geom", null, isGeom);
    const mons = await availableMonitors();
    const monitor = g && mons.find((m) =>
      g.x > m.position.x - g.w / 2 && g.x < m.position.x + m.size.width - 60 &&
      g.y >= m.position.y - 10 && g.y < m.position.y + m.size.height - 60);
    if (g && monitor) {
      await win.setPosition(new PhysicalPosition(g.x, g.y));
      // Older builds sometimes saved 260 × 300 logical points as physical
      // pixels. Keep the native default if that would violate the minimum.
      if (g.w >= 200 * monitor.scaleFactor && g.h >= 140 * monitor.scaleFactor) {
        await win.setSize(new PhysicalSize(g.w, g.h));
      }
    } else {
      const m = (await primaryMonitor()) ?? mons[0];
      if (m) {
        const size = await win.outerSize();
        const gap = Math.round(32 * m.scaleFactor);
        await win.setPosition(new PhysicalPosition(m.position.x + m.size.width - size.width - gap, m.position.y + gap * 2));
      }
    }
    const [position, size] = await Promise.all([win.outerPosition(), win.innerSize()]);
    return { x: position.x, y: position.y, w: size.width, h: size.height };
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
  const [panelError, setPanelError] = useState(false);
  /** The todo being edited in place (double-click), and its draft text. */
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const now = useNow(prefs.seconds ? 1000 : 30_000);

  useEffect(() => {
    setState("open", true);
    // The main window announces every save; pick up new favourites and colours.
    const offMain = isTauri()
      ? listen("state:main", async () => {
          await reloadState("main");
          setItems(loadItems());
          setColors(loadColors());
        })
      : null;
    const apply = (patch: AppearanceChange) => setPrefs((prev) => ({ ...prev, ...patch }));
    if (!win) {
      const onMessage = (e: MessageEvent) => {
        if (e.origin === location.origin && e.data?.type === "appearance") apply(e.data.patch);
      };
      window.addEventListener("message", onMessage);
      return () => window.removeEventListener("message", onMessage);
    }

    // Remember position and size straight from the event payloads: no extra calls while dragging.
    let geom: Geom | undefined;
    void restoreGeometry().then((restored) => {
      geom = restored;
      if (geom) setState("geom", geom);
    });
    const offs = [
      win.listen("widget:close", closeWidget),
      win.listen<AppearanceChange>("appearance:change", ({ payload }) => apply(payload)),
      win.onMoved(({ payload }) => {
        if (!geom) return;
        geom = { ...geom, x: payload.x, y: payload.y };
        setState("geom", geom);
      }),
      win.onResized(({ payload }) => {
        if (!geom) return;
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

  const openAppearance = async () => {
    setPanelError(false);
    await flush();
    if (!win) {
      if (!window.open("widget.html?appearance", "appearance", "popup,width=344,height=480")) setPanelError(true);
      return;
    }
    await invoke("open_appearance").catch(() => setPanelError(true));
  };

  // Drag the note from anywhere except its controls.
  const onPointerDown = (e: PointerEvent) => {
    if (!win || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, input, textarea, .w-grip, .w-todo-text")) return;
    win.startDragging().catch(() => {});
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
          <button title="外观设置" onClick={openAppearance}>⚙</button>
          <button title="打开主窗口" onClick={() => win && invoke("show_main_window")}>⤢</button>
          <button title="收起便签" onClick={closeWidget}>✕</button>
        </div>
      </header>

      {panelError && <button className="w-retry" onClick={openAppearance}>外观窗口未打开，点击重试</button>}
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
                <div className="w-meta">
                  <span className="w-name" title={r.title}>{r.title}</span>
                  {r.status !== "preparing" && <span className={`w-st st-${r.status}`}>{STATUS_LABEL[r.status]}</span>}
                </div>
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

      <div className="w-grip" title="拖动调整大小" onPointerDown={(e) => { e.stopPropagation(); win?.startResizeDragging("SouthEast").catch(() => {}); }} />
    </div>
  );
}

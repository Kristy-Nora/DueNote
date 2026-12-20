import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./App.css";
import type { CheckState, Conference, TargetStatus } from "./types";
import { fetchReqs, loadReqs, requirementsFor } from "./lib/reqs";
import { AGENT_FILTER, AGENT_PRESET, RANKS, TOPICS, hasTbd, nextDeadline, parseYaml, toConferences } from "./lib/data";
import { fetchRemote, isStringArray, isStringRecord, isTauri, loadLocalData, saveCache } from "./lib/store";
import { getState, setState } from "./lib/persist";
import { type ColorSettings, SHORT_CATEGORY, sanitizeSettings } from "./lib/settings";
import { toWidgetItems } from "./lib/widgetItems";
import { checkProgress, cleanChecks, cleanNumbers, cleanStatuses, stepBack, suggestFor } from "./lib/progress";
import { useNow } from "./hooks";
import { BookCard } from "./components/BookCard";
import { Shelf } from "./components/Shelf";
import { Legend } from "./components/Legend";
import { Settings } from "./components/Settings";
import { useUpdates } from "./components/Updates";
import { Detail, clampDetailWidth } from "./components/Detail";
import { StarIcon } from "./components/StarIcon";

const REFRESH_MS = 6 * 3600_000;
const RETRY_MS = 5 * 60_000;
const DAY = 86400_000;

type Page = "shelf" | "mine" | "settings";
type SyncState = { kind: "snapshot" | "cache" | "live" | "syncing" | "error"; at: number | null; msg?: string };

const SYNC_TEXT: Record<SyncState["kind"], string> = {
  syncing: "正在同步…",
  live: "数据已是最新",
  error: "连不上数据源，用本地数据",
  cache: "本地数据，点击同步",
  snapshot: "内置数据，点击同步",
};

const day = (t: number | null) => (t ? new Date(t).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }) : null);

/** Turn a sync failure into a sentence a person can act on. */
function explain(err: string, at: number | null) {
  const data = at ? `现在显示的是 ${day(at)} 同步的数据` : "现在显示的是软件自带的数据";
  const net = /error sending request|timed out|timeout|dns|connect|network|offline|无法|os error/i.test(err);
  return net
    ? `连不上会议数据网站（ccfddl），可能是没联网、开了代理或网站暂时打不开。${data}，倒计时照常走，5 分钟后会自动再试。`
    : `数据下载到了但内容不完整，这次没有采用。${data}，5 分钟后会自动再试。`;
}

/** Read the cached conference list once at start-up and let the raw documents be freed. */
function boot() {
  const d = loadLocalData();
  return { confs: toConferences(d.docs), source: d.source, at: d.at };
}
const initial = boot();

export default function App() {
  const updates = useUpdates();
  // Shelves only need minute precision; cards that show seconds run their own clock.
  const minute = Math.floor(useNow(30_000) / 60_000) * 60_000;

  const [confs, setConfs] = useState<Conference[]>(initial.confs);
  const [sync, setSync] = useState<SyncState>({ kind: initial.source, at: initial.at });
  const [page, setPage] = useState<Page>("shelf");
  const [starred, setStarred] = useState<string[]>(() => getState("starred", [], isStringArray));
  const [notes, setNotes] = useState<Record<string, string>>(() => getState("notes", {}, isStringRecord));
  // Progress is explicit: starring sets 准备中, clicking the chosen progress again clears it.
  const [statuses, setStatuses] = useState<Record<string, TargetStatus>>(() => {
    // Old files only know preparing / submitted / dropped; those stay as they are, anything unknown is dropped.
    const st = cleanStatuses(getState<unknown>("status", {}));
    for (const k of getState<string[]>("starred", [], isStringArray)) st[k] ??= "preparing";
    return st;
  });
  const [rebuttals, setRebuttals] = useState<Record<string, number>>(() => cleanNumbers(getState<unknown>("rebuttalAt", {})));
  const [checks, setChecks] = useState<Record<string, CheckState>>(() => cleanChecks(getState<unknown>("checks", {})));
  const [detailWidth, setDetailWidth] = useState<number>(() => {
    const w = Number(getState<unknown>("detailWidth", 460));
    return Number.isFinite(w) ? clampDetailWidth(w) : 460;
  });
  const [settings, setSettings] = useState<ColorSettings>(() => sanitizeSettings(getState("settings", {})));
  const [query, setQuery] = useState("");
  const [ranks, setRanks] = useState<string[]>(() => getState("ranks", RANKS, isStringArray));
  const [cat, setCat] = useState<string>(() => getState("cat", "ALL"));
  const [agentOnly, setAgentOnly] = useState<boolean>(() => AGENT_FILTER && getState("agentOnly", false));
  const [selected, setSelected] = useState<string | null>(null);
  const shelfResults = useRef<HTMLDivElement>(null);

  // New filters should show the first match. Clock ticks and detail views keep the scroll position.
  useLayoutEffect(() => {
    if (shelfResults.current) shelfResults.current.scrollTop = 0;
  }, [query, ranks, cat, agentOnly]);

  useEffect(() => setState("starred", starred), [starred]);
  useEffect(() => setState("notes", notes), [notes]);
  useEffect(() => setState("status", statuses), [statuses]);
  useEffect(() => setState("rebuttalAt", rebuttals), [rebuttals]);
  useEffect(() => setState("checks", checks), [checks]);
  useEffect(() => setState("detailWidth", detailWidth), [detailWidth]);
  useEffect(() => setState("settings", settings), [settings]);
  useEffect(() => setState("ranks", ranks), [ranks]);
  useEffect(() => setState("cat", cat), [cat]);
  useEffect(() => setState("agentOnly", agentOnly), [agentOnly]);

  const [allReqs, setReqs] = useState(loadReqs);
  const reqs = useMemo(() => requirementsFor(confs, allReqs), [confs, allReqs]);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.ok ? 3000 : 8000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const syncing = useRef(false);
  const lastAt = useRef(initial.at);
  /** `manual`: the user clicked, so always say how it went. Automatic syncs only show failures in the sidebar. */
  const refresh = useCallback(async (manual = false) => {
    if (!isTauri() || syncing.current) return;
    syncing.current = true;
    setSync((s) => ({ ...s, kind: "syncing" }));
    fetchReqs().then((r) => r && setReqs(r));
    try {
      const docs = await parseYaml(await fetchRemote());
      if (docs.length < 20) throw new Error("incomplete");
      const list = toConferences(docs);
      setConfs(list);
      saveCache(docs);
      lastAt.current = Date.now();
      setSync({ kind: "live", at: lastAt.current });
      if (manual) setToast({ ok: true, text: `已更新到最新，共 ${list.length} 个会议` });
      // Parsing the download leaves a lot of short-lived memory behind; hand it back.
      if (isTauri()) window.setTimeout(() => void invoke("trim_memory").catch(() => {}), 4000);
    } catch (e) {
      const msg = explain(String(e), lastAt.current);
      setSync({ kind: "error", at: lastAt.current, msg });
      if (manual) setToast({ ok: false, text: msg });
    } finally {
      syncing.current = false;
    }
  }, []);

  useEffect(() => {
    const fresh = initial.source === "cache" && initial.at && Date.now() - initial.at < REFRESH_MS / 2;
    const auto = () => void refresh();
    if (!fresh) auto();
    else fetchReqs().then((r) => r && setReqs(r));
    const id = window.setInterval(auto, REFRESH_MS);
    window.addEventListener("online", auto);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("online", auto);
    };
  }, [refresh]);

  // After a failed sync, try again a few minutes later instead of waiting six hours.
  useEffect(() => {
    if (sync.kind !== "error") return;
    const id = window.setTimeout(() => void refresh(), RETRY_MS);
    return () => window.clearTimeout(id);
  }, [sync.kind, refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Bring the desktop note back if it was on the desktop last time.
  useEffect(() => {
    if (isTauri() && getState("open", false, undefined, "widget")) invoke("open_widget", { hideMain: false }).catch(() => {});
  }, []);

  const toggleStar = useCallback((key: string) => {
    setStarred((s) => {
      const on = !s.includes(key);
      setStatuses((st) => {
        const next = { ...st };
        if (on) next[key] ??= "preparing";
        else delete next[key];
        return next;
      });
      return on ? [...s, key] : s.filter((k) => k !== key);
    });
  }, []);

  /**
   * Pick a progress step. Picking the current one again steps back one (准备中 clears it, 放弃 restores 准备中),
   * so a misclick is undone with the same click. Picking one on an unstarred conference stars it.
   */
  const pickStatus = useCallback((key: string, v: TargetStatus) => {
    setStatuses((st) => {
      const next = { ...st };
      if (next[key] === v) {
        const back = v === "dropped" ? "preparing" : stepBack(v);
        if (back) next[key] = back;
        else delete next[key];
      } else next[key] = v;
      return next;
    });
    setStarred((s) => (s.includes(key) ? s : [...s, key]));
  }, []);

  const remainOf = useCallback((c: Conference) => {
    const n = nextDeadline(c, minute);
    return n ? (n.at as number) - minute : null;
  }, [minute]);

  const byRemain = useCallback((a: Conference, b: Conference) => {
    const ra = remainOf(a), rb = remainOf(b);
    if (ra !== null && rb !== null) return ra - rb;
    if (ra !== null) return -1;
    if (rb !== null) return 1;
    return a.title.localeCompare(b.title);
  }, [remainOf]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return confs
      .filter((c) => ranks.includes(c.rank))
      .filter((c) => cat === "ALL" || c.sub === cat)
      .filter((c) => !(AGENT_FILTER && agentOnly) || AGENT_PRESET.has(c.title))
      .filter((c) => !q || c.title.toLowerCase().includes(q) || c.fullName.toLowerCase().includes(q)
        || (SHORT_CATEGORY[c.sub] ?? "").includes(q) || (TOPICS[c.title] ?? []).some((t) => t.toLowerCase().includes(q)))
      .sort(byRemain);
  }, [confs, ranks, cat, agentOnly, query, byRemain]);

  const shelves = useMemo(() => {
    const soon: Conference[] = [], quarter: Conference[] = [], later: Conference[] = [], tbd: Conference[] = [], passed: Conference[] = [];
    for (const c of visible) {
      const r = remainOf(c);
      if (r === null) (hasTbd(c) ? tbd : passed).push(c);
      else if (r <= settings.warningDays * DAY) soon.push(c);
      else if (r <= 90 * DAY) quarter.push(c);
      else later.push(c);
    }
    return [
      { title: "即将截稿", hint: `${settings.warningDays} 天内`, items: soon },
      { title: "近三个月", hint: `${settings.warningDays}–90 天`, items: quarter },
      { title: "更远一些", hint: "90 天以后", items: later },
      { title: "时间待公布", hint: "", items: tbd },
      { title: "本届已截稿", hint: "等待下一届", items: passed },
    ].filter((s) => s.items.length > 0);
  }, [visible, remainOf, settings.warningDays]);

  const mine = useMemo(() => confs.filter((c) => starred.includes(c.key)).sort(byRemain), [confs, starred, byRemain]);
  const mineGroups = useMemo(() => [
    { title: "冲刺中", hint: "按剩余时间排序", items: mine.filter((c) => !statuses[c.key] || statuses[c.key] === "preparing") },
    { title: "审稿中", hint: "已提交和 Rebuttal", items: mine.filter((c) => statuses[c.key] === "submitted" || statuses[c.key] === "rebuttal") },
    { title: "已录用", hint: "恭喜", items: mine.filter((c) => statuses[c.key] === "accepted") },
    { title: "未录用和放弃", hint: "点开看转投建议", items: mine.filter((c) => statuses[c.key] === "rejected" || statuses[c.key] === "dropped") },
  ].filter((g) => g.items.length > 0), [mine, statuses]);

  // Keep the desktop note's copy of the favourites up to date.
  useEffect(() => setState("widgetItems", toWidgetItems(mine, statuses, rebuttals)), [mine, statuses, rebuttals]);

  const sel = confs.find((c) => c.key === selected) ?? null;
  const suggestions = useMemo(() => (sel ? suggestFor(sel, confs, reqs, minute) : []), [sel, confs, reqs, minute]);

  const pinToDesktop = () => {
    if (isTauri()) invoke("open_widget", { hideMain: true }).catch(() => {});
  };

  const card = (c: Conference, live = false) => (
    <BookCard
      conf={c}
      now={minute}
      settings={settings}
      live={live}
      starred={starred.includes(c.key)}
      status={statuses[c.key]}
      rebuttalAt={rebuttals[c.key]}
      check={starred.includes(c.key) ? checkProgress(reqs[c.title], checks[c.key]) : undefined}
      selected={c.key === selected}
      onStar={toggleStar}
      onOpen={setSelected}
    />
  );

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">
          <img src="/icon.svg" alt="" />
          <div>
            <div className="brand-name">稿时贴</div>
            <div className="brand-sub">DueNote</div>
          </div>
          {updates.badge}
        </div>
        <button className={`nav${page === "shelf" ? " on" : ""}`} onClick={() => setPage("shelf")} title="书架">
          <span className="nav-ico">▤</span>书架<span className="nav-count">{visible.length}</span>
        </button>
        <button className={`nav${page === "mine" ? " on" : ""}`} onClick={() => setPage("mine")} title="我的">
          <span className="nav-ico"><StarIcon filled size={16} /></span>我的<span className="nav-count">{mine.length}</span>
        </button>
        <button className={`nav${page === "settings" ? " on" : ""}`} onClick={() => setPage("settings")} title="设置">
          <span className="nav-ico">⚙</span>设置
        </button>
        <div className="sidebar-foot">
          {isTauri() && (
            <button className="nav pin" onClick={pinToDesktop} title="把收藏的倒计时贴到桌面，主窗口转入后台">
              <span className="nav-ico">📌</span>贴到桌面
            </button>
          )}
          <button
            className={`sync s-${sync.kind}`}
            onClick={() => void refresh(true)}
            title={sync.kind === "error" ? `${sync.msg ?? ""}\n点击立即重试` : sync.at ? `上次同步 ${new Date(sync.at).toLocaleString()}，点击重新同步` : "点击同步最新数据"}
          >
            <i />{SYNC_TEXT[sync.kind]}
          </button>
        </div>
      </nav>

      <main key={page} className={page === "shelf" ? "main main-shelf" : "main"}>
        {page === "shelf" && (
          <>
            <header className="page shelf-tools">
              <div className="page-head">
                <h1>会议书架</h1>
                <div className="filters">
                  <input className="search" placeholder="搜索会议、方向或主题" value={query} onChange={(e) => setQuery(e.target.value)} />
                  {RANKS.map((r) => (
                    <button key={r} className={`pill${ranks.includes(r) ? " on" : ""}`}
                      onClick={() => setRanks((s) => (s.includes(r) ? s.filter((x) => x !== r) : [...s, r]))}>
                      CCF-{r}
                    </button>
                  ))}
                  {AGENT_FILTER && (
                    <button className={`pill${agentOnly ? " on" : ""}`} onClick={() => setAgentOnly((v) => !v)}>Agent 相关</button>
                  )}
                  <select className="pill" value={cat} onChange={(e) => setCat(e.target.value)}>
                    <option value="ALL">全部方向</option>
                    {Object.entries(SHORT_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>
              <Legend s={settings} onEdit={() => setPage("settings")} />
            </header>
            <div className="shelf-results" ref={shelfResults} role="region" aria-label="会议列表" tabIndex={0}>
              <div className="page">
                {shelves.map((s) => (
                  <Shelf key={s.title} title={s.title} hint={s.hint} items={s.items} itemWidth={176}
                    getKey={(c) => c.key} render={(c) => card(c)} />
                ))}
                {shelves.length === 0 && <div className="empty">没有符合条件的会议，试试放宽筛选。</div>}
              </div>
            </div>
          </>
        )}

        {page === "mine" && (
          <div className="page">
            <header className="page-head">
              <h1>我的</h1>
              <p className="page-sub">收藏的会议都在这里，倒计时精确到秒。点“贴到桌面”可以把它们变成桌面便签。</p>
            </header>
            <Legend s={settings} onEdit={() => setPage("settings")} />
            {mineGroups.map((g) => (
              <Shelf key={g.title} title={g.title} hint={g.hint} items={g.items} itemWidth={210}
                getKey={(c) => c.key} render={(c) => card(c, true)} />
            ))}
            {mine.length === 0 && (
              <div className="empty big">
                <div className="empty-ico"><StarIcon filled={false} size={44} /></div>
                还没有收藏会议。去书架上点卡片右上角的星星，想投的会议就会出现在这里。
                <button className="btn" onClick={() => setPage("shelf")}>去书架看看</button>
              </div>
            )}
          </div>
        )}

        {page === "settings" && <Settings s={settings} onChange={setSettings}>{updates.settings}</Settings>}
      </main>
      {updates.dialog}

      {toast && (
        <div className={`toast${toast.ok ? "" : " bad"}`} role="status" onClick={() => setToast(null)}>
          <i />{toast.text}
        </div>
      )}

      {sel && <div className="scrim" onClick={() => setSelected(null)} />}
      {sel && (
        <Detail
          key={sel.key}
          conf={sel}
          req={reqs[sel.title]}
          settings={settings}
          starred={starred.includes(sel.key)}
          note={notes[sel.key] ?? ""}
          status={statuses[sel.key]}
          rebuttalAt={rebuttals[sel.key]}
          checks={checks[sel.key]}
          suggestions={suggestions}
          starredKeys={starred}
          onStar={() => toggleStar(sel.key)}
          onNote={(v) => setNotes((s) => ({ ...s, [sel.key]: v }))}
          onStatus={(v) => pickStatus(sel.key, v)}
          onRebuttal={(at) => setRebuttals((r) => {
            const next = { ...r };
            if (at) next[sel.key] = at;
            else delete next[sel.key];
            return next;
          })}
          onChecks={(v) => setChecks((c) => ({ ...c, [sel.key]: v }))}
          onStarKey={toggleStar}
          onOpenKey={setSelected}
          width={detailWidth}
          onWidth={setDetailWidth}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

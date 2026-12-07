import { Fragment, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { CheckState, Conference, Requirement, TargetStatus } from "../types";
import { KIND_LABEL, TOPICS } from "../lib/data";
import { STEP_INDEX, type Suggestion, checkItems, rebuttalOf, targetOf } from "../lib/progress";
import { formatCountdown, formatLocal, localTzLabel } from "../lib/time";
import { type ColorSettings, SHORT_CATEGORY, colorOf, levelOf } from "../lib/settings";
import { isTauri } from "../lib/env";
import { StarIcon } from "./StarIcon";
import { useNow } from "../hooks";

interface Props {
  conf: Conference;
  req?: Requirement;
  settings: ColorSettings;
  starred: boolean;
  note: string;
  status?: TargetStatus;
  rebuttalAt?: number;
  checks?: CheckState;
  suggestions: Suggestion[];
  starredKeys: string[];
  onStar: () => void;
  onNote: (v: string) => void;
  onStatus: (v: TargetStatus) => void;
  onRebuttal: (at: number | null) => void;
  onChecks: (next: CheckState) => void;
  onStarKey: (key: string) => void;
  onOpenKey: (key: string) => void;
  onClose: () => void;
  /** Drawer width in px; the left edge can be dragged to change it. */
  width: number;
  onWidth: (w: number) => void;
}

export const DETAIL_MIN = 380;
export const clampDetailWidth = (w: number) =>
  Math.round(Math.max(DETAIL_MIN, Math.min(w, 1000, (typeof window === "undefined" ? 1400 : window.innerWidth) - 120)));

/** The handle on the drawer's left edge: drag to resize, double-click to go back to the default width. */
function Grip({ width, onWidth }: { width: number; onWidth: (w: number) => void }) {
  const [active, setActive] = useState(false);
  return (
    <div
      className={`detail-grip${active ? " on" : ""}`}
      // Keep the whole handle on screen even when the drawer is as wide as the window.
      style={{ right: `min(calc(min(${width}px, 100vw) - 6px), calc(100vw - 12px))` }}
      title="拖动调整宽度，双击恢复默认"
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        setActive(true);
      }}
      onPointerMove={(e) => active && onWidth(clampDetailWidth(window.innerWidth - e.clientX))}
      onPointerUp={() => setActive(false)}
      onPointerCancel={() => setActive(false)}
      onDoubleClick={() => onWidth(460)}
    >
      <i />
    </div>
  );
}

const DAY = 86400_000;
const p2 = (n: number) => String(n).padStart(2, "0");
/** epoch ms → the value a datetime-local input wants (local time). */
function toInput(at: number | null) {
  if (!at) return "";
  const d = new Date(at);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

const STEP_LABELS: [TargetStatus, string][] = [["preparing", "准备中"], ["submitted", "已提交"], ["rebuttal", "Rebuttal"]];

function Steps({ status, onStatus }: { status?: TargetStatus; onStatus: (v: TargetStatus) => void }) {
  const cur = status ? STEP_INDEX[status] : -1;
  const tip = (v: TargetStatus) => (status === v ? "再点一次退回上一步" : undefined);
  return (
    <div className={`steps${status === "dropped" ? " off" : ""}`}>
      {STEP_LABELS.map(([v, label], i) => (
        <Fragment key={v}>
          <button className={`step${i < cur ? " done" : ""}${i === cur ? " on" : ""}`} title={tip(v)} onClick={() => onStatus(v)}>
            <i>{i < cur ? "✓" : i + 1}</i>
            <span>{label}</span>
          </button>
          <span className={`step-line${i < cur ? " done" : ""}`} />
        </Fragment>
      ))}
      <div className="step-final">
        <button className={`fin acc${status === "accepted" ? " on" : ""}`} title={tip("accepted")} onClick={() => onStatus("accepted")}>
          <i>✓</i>录用
        </button>
        <button className={`fin rej${status === "rejected" ? " on" : ""}`} title={tip("rejected")} onClick={() => onStatus("rejected")}>
          <i>✕</i>拒稿
        </button>
      </div>
    </div>
  );
}

function Suggestions({ items, now, starredKeys, onStarKey, onOpenKey, lead }: {
  items: Suggestion[]; now: number; starredKeys: string[]; lead?: string;
  onStarKey: (key: string) => void; onOpenKey: (key: string) => void;
}) {
  if (items.length === 0) return <p className="muted small">同方向暂时没有还剩两周以上的会议，过段时间再来看看。</p>;
  return (
    <>
      {lead && <p className="sug-lead">{lead}</p>}
      <div className="sugs">
        {items.map(({ conf, at, reason }) => {
          const on = starredKeys.includes(conf.key);
          return (
            <div key={conf.key} className="sug" role="button" tabIndex={0} onClick={() => onOpenKey(conf.key)}
              onKeyDown={(e) => e.key === "Enter" && onOpenKey(conf.key)}>
              <button className={`sug-star${on ? " on" : ""}`} title={on ? "已收藏" : "收藏到我的"}
                onClick={(e) => { e.stopPropagation(); onStarKey(conf.key); }}>
                <StarIcon filled={on} size={15} />
              </button>
              <div className="sug-title">{conf.title}</div>
              <span className={`tag tag-rank-${conf.rank}`}>CCF-{conf.rank}</span>
              <div className="sug-days"><b>{Math.floor((at - now) / DAY)}</b> 天</div>
              <div className="sug-why">{reason}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function Checklist({ req, checks, onChecks }: { req?: Requirement; checks?: CheckState; onChecks: (v: CheckState) => void }) {
  const [draft, setDraft] = useState("");
  const st: CheckState = checks ?? { done: [], custom: [] };
  const items = checkItems(req, st);
  const done = items.filter((t) => st.done.includes(t)).length;
  const toggle = (t: string) => onChecks({ ...st, done: st.done.includes(t) ? st.done.filter((x) => x !== t) : [...st.done, t] });
  const remove = (t: string) => onChecks({ done: st.done.filter((x) => x !== t), custom: st.custom.filter((x) => x !== t) });
  const add = () => {
    const t = draft.trim().slice(0, 80);
    setDraft("");
    if (!t || items.includes(t)) return;
    onChecks({ ...st, custom: [...st.custom, t].slice(-30) });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
  };
  const all = items.length > 0 && done === items.length;
  return (
    <div className="checks">
      <div className="checks-head">
        <span className={`checks-count${all ? " all" : ""}`}>已完成 <b>{done}</b>/{items.length}</span>
        <span className="checks-bar"><i style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} /></span>
      </div>
      <ul className="check-list">
        {items.map((t) => {
          const on = st.done.includes(t);
          const mine = st.custom.includes(t);
          return (
            <li key={t} className={on ? "on" : ""}>
              <label>
                <input type="checkbox" checked={on} onChange={() => toggle(t)} />
                <i className="box">{on ? "✓" : ""}</i>
                <span>{t}</span>
              </label>
              {mine && <button className="check-del" title="删除这一项" onClick={() => remove(t)}>×</button>}
            </li>
          );
        })}
        <li className="check-add">
          <span className="plus">+</span>
          <input value={draft} maxLength={80} placeholder="添加自己的检查项，回车保存" onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={add} />
        </li>
      </ul>
    </div>
  );
}

function open(url?: string) {
  if (!url) return;
  if (isTauri()) openUrl(url).catch(() => window.open(url, "_blank"));
  else window.open(url, "_blank");
}

function Link({ url, children }: { url?: string; children: ReactNode }) {
  if (!url) return <span className="muted">—</span>;
  return (
    <a href={url} onClick={(e) => { e.preventDefault(); open(url); }}>
      {children}
    </a>
  );
}

export function Detail({
  conf, req, settings, starred, note, status, rebuttalAt, checks, suggestions, starredKeys,
  onStar, onNote, onStatus, onRebuttal, onChecks, onStarKey, onOpenKey, onClose, width, onWidth,
}: Props) {
  const now = useNow(1000);
  const ed = conf.edition;
  const next = targetOf(conf, status, rebuttalAt, now);
  const tzLabel = localTzLabel();
  const failed = status === "rejected" || status === "dropped";
  const sugProps = { items: suggestions, now, starredKeys, onStarKey, onOpenKey };

  return (
    <>
    <Grip width={width} onWidth={onWidth} />
    <aside className={`detail${width >= 640 ? " wide" : ""}`} style={{ width: `min(${width}px, 100vw)` }}>
      <header className="detail-head">
        <div>
          <div className="detail-title">{conf.title} {ed?.year}</div>
          <div className="detail-tags">
            <span className={`tag tag-rank-${conf.rank}`}>CCF-{conf.rank}</span>
            <span className="tag tag-cat">{SHORT_CATEGORY[conf.sub] ?? conf.sub}</span>
            {(TOPICS[conf.title] ?? []).map((t) => (
              <span key={t} className="tag tag-topic">{t}</span>
            ))}
          </div>
          <div className="muted small">{conf.fullName}</div>
          {(ed?.date || ed?.place) && (
            <div className="muted small">{[ed?.date, ed?.place].filter(Boolean).join(" · ")}</div>
          )}
        </div>
        <button className="icon-btn" onClick={onClose} title="关闭">✕</button>
      </header>

      <div className="detail-actions">
        <button className={`btn${starred ? " btn-on" : ""}`} onClick={onStar}>
          <StarIcon filled={starred} size={16} />
          {starred ? "已收藏" : "收藏到我的"}
        </button>
        <Link url={ed?.link}>会议官网 ↗</Link>
        {req?.cfpUrl && <Link url={req.cfpUrl}>CFP 原文 ↗</Link>}
      </div>

      {next && (
        <div className="countdown-box" style={{ "--c": colorOf(levelOf(next.at - now, false, settings), settings) } as CSSProperties}>
          <div className="small muted">距{next.kind === "rebuttal" ? "Rebuttal 截止" : KIND_LABEL[next.kind]}</div>
          <div className="countdown-big">{formatCountdown(next.at - now)}</div>
        </div>
      )}

      <section>
        <h3>我的进度</h3>
        <Steps status={status} onStatus={onStatus} />
        {status === "rebuttal" && (
          <label className="rebuttal-row">
            <span>Rebuttal 截止</span>
            <input
              type="datetime-local"
              value={toInput(rebuttalOf(conf, rebuttalAt))}
              onChange={(e) => {
                const at = e.target.value ? new Date(e.target.value).getTime() : NaN;
                onRebuttal(Number.isFinite(at) ? at : null);
              }}
            />
            {!rebuttalAt && rebuttalOf(conf) && <em>来自会议官网</em>}
          </label>
        )}
        {status === "accepted" && <div className="cheer">恭喜录用！记得准备终稿和注册。</div>}
        <button className={`drop-btn${status === "dropped" ? " on" : ""}`} onClick={() => onStatus("dropped")}>
          {status === "dropped" ? "已放弃，点此恢复" : "不投了，放弃这个会议"}
        </button>
        {failed && (
          <div className="sug-box">
            <h4>转投建议</h4>
            <Suggestions {...sugProps} lead={status === "rejected" ? "别灰心，这几个会议方向相同、还来得及：" : "如果换个会议，这几个方向相同、还来得及："} />
          </div>
        )}
        <textarea
          className="note"
          placeholder="记点什么，比如：补消融实验、找老师看初稿…"
          value={note}
          onChange={(e) => onNote(e.target.value)}
        />
      </section>

      <section>
        <h3>截止节点</h3>
        {conf.milestones.length === 0 ? (
          <p className="muted small">本届时间尚未公布。</p>
        ) : (
          <table className="ms-table">
            <thead>
              <tr><th>节点</th><th>{tzLabel}</th><th>原始时间（{ed?.timezone ?? "AoE"}）</th></tr>
            </thead>
            <tbody>
              {conf.milestones.map((m, i) => {
                const passed = m.at !== null && m.at <= now;
                const firstOfRound = i === 0 || conf.milestones[i - 1].roundIndex !== m.roundIndex;
                const showRound = firstOfRound && (conf.roundCount > 1 || m.round);
                return (
                  <Fragment key={i}>
                    {showRound && (
                      <tr className="round-row">
                        <td colSpan={3}>{m.round ?? `第 ${m.roundIndex + 1} 轮`}</td>
                      </tr>
                    )}
                  <tr className={passed ? "passed" : ""}>
                    <td>{KIND_LABEL[m.kind]}</td>
                    <td>{m.at === null ? "待公布" : formatLocal(m.at)}</td>
                    <td className="muted">{m.raw}</td>
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h3>投稿要求</h3>
        {req ? (
          <>
            <dl className="req">
              <dt>适用届次</dt><dd>{req.edition}</dd>
              <dt>文件格式</dt><dd>{req.format}</dd>
              <dt>模板</dt><dd><Link url={req.templateUrl}>下载模板 ↗</Link></dd>
              <dt>页数限制</dt><dd>{req.pageLimit}</dd>
              <dt>评审方式</dt><dd>{req.anonymity}</dd>
              <dt>投稿系统</dt><dd><Link url={req.submissionUrl}>{req.system} ↗</Link></dd>
            </dl>
            <h4 className="checks-title">投稿检查清单</h4>
            <Checklist key={conf.key} req={req} checks={checks} onChecks={onChecks} />
            <p className="tiny muted">
              整理自官网 CFP，核对于 {req.verifiedAt}。每年规则会变，投稿前请以 CFP 原文为准。
            </p>
          </>
        ) : (
          <>
            <p className="muted small">
              这个会议的投稿要求还没整理，先用一份通用清单。可以打开会议官网查看 CFP，或在
              <code>src/data/requirements.json</code> 里补充。
            </p>
            <h4 className="checks-title">投稿检查清单</h4>
            <Checklist key={conf.key} req={req} checks={checks} onChecks={onChecks} />
          </>
        )}
      </section>

      {!failed && (
        <section>
          <h3>转投建议</h3>
          <Suggestions {...sugProps} lead="万一需要转投，这些会议方向相同、离截稿还有两周以上。" />
        </section>
      )}
    </aside>
    </>
  );
}

import { memo, type CSSProperties } from "react";
import type { Conference, MilestoneKind, TargetStatus } from "../types";
import { hasTbd } from "../lib/data";
import { splitMs } from "../lib/time";
import { type ColorSettings, SHORT_CATEGORY, colorOf, levelOf } from "../lib/settings";
import { STATUS_LABEL } from "../lib/widget";
import { roundAxis, targetOf } from "../lib/progress";
import { useNow } from "../hooks";
import { StarIcon } from "./StarIcon";

interface Props {
  conf: Conference;
  /** Minute-resolution time from the parent; live cards keep their own per-second clock. */
  now: number;
  settings: ColorSettings;
  starred: boolean;
  status?: TargetStatus;
  /** Rebuttal date the user typed (only used at the Rebuttal step). */
  rebuttalAt?: number;
  /** Checklist progress, shown as a small ring while preparing. */
  check?: { done: number; total: number };
  live?: boolean;
  selected?: boolean;
  onStar: (key: string) => void;
  onOpen: (key: string) => void;
}

const pad = (n: number) => String(n).padStart(2, "0");
const DAY = 86400_000;
const KIND_TEXT: Record<MilestoneKind, string> = { abstract: "摘要", full: "全文", rebuttal: "Rebuttal", decision: "出结果" };
const GOLD = "#c99a2e";

function Ring({ done, total, urgent }: { done: number; total: number; urgent: boolean }) {
  const r = 11;
  const len = 2 * Math.PI * r;
  const full = total > 0 && done >= total;
  return (
    <span className={`book-ring${full ? " full" : urgent ? " urgent" : ""}`} title={`检查清单 已完成 ${done}/${total}${urgent ? "，离截稿不到 3 天了" : ""}`}>
      <svg viewBox="0 0 28 28" width="28" height="28">
        <circle cx="14" cy="14" r={r} className="ring-bg" />
        <circle cx="14" cy="14" r={r} className="ring-fg" strokeDasharray={`${total ? (done / total) * len : 0} ${len}`} transform="rotate(-90 14 14)" />
      </svg>
      <b>{full ? "✓" : done}</b>
    </span>
  );
}

export const BookCard = memo(function BookCard({ conf, now, settings, starred, status, rebuttalAt, check, live, selected, onStar, onOpen }: Props) {
  const tick = useNow(live ? 1000 : null);
  const t = live ? tick : now;
  const st = starred ? status ?? null : null;
  const target = targetOf(conf, st ?? undefined, rebuttalAt, t);
  const remain = target ? target.at - t : null;
  const finished = st === "accepted" || st === "rejected";
  const level = levelOf(remain, !hasTbd(conf) || st === "rebuttal" || st === "submitted", settings);
  const color = st === "accepted" ? GOLD : colorOf(finished ? "passed" : level, settings);
  const p = remain !== null ? splitMs(remain) : null;
  const [value, unit] = !p ? [null, ""] : p.days > 0 ? [p.days, "天"] : p.hours > 0 ? [p.hours, "小时"] : [p.minutes, "分钟"];
  const axis = !finished && st !== "rebuttal" && st !== "dropped" ? roundAxis(conf, t) : {};
  const showAxis = !!(axis.abstract && axis.full);
  const showRing = !!check && check.total > 0 && remain !== null && (st === "preparing" || (starred && !st));
  const urgent = !!check && check.done < check.total && remain !== null && remain <= 3 * DAY && target?.kind !== "decision";

  let state = level === "tbd" ? "待公布" : "已截稿";
  if (st === "accepted") state = "已录用";
  else if (st === "rejected") state = "未录用";
  else if (st === "rebuttal") state = "填 Rebuttal 日期";
  else if (st === "submitted") state = "等待结果";

  return (
    <div
      className={`book lv-${level}${st ? ` is-${st}` : ""}${live ? " book-live" : ""}${selected ? " selected" : ""}`}
      style={{ "--c": color } as CSSProperties}
      onClick={() => onOpen(conf.key)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onOpen(conf.key)}
    >
      <div className="book-spine" />
      {st === "accepted" && <span className="book-seal" title="已录用">✓</span>}
      <button
        className={`book-star${starred ? " on" : ""}`}
        title={starred ? "从“我的”移除" : "收藏到“我的”"}
        onClick={(e) => {
          e.stopPropagation();
          onStar(conf.key);
        }}
      >
        <StarIcon filled={starred} />
      </button>
      <div className={`book-title${conf.title.length > 7 ? " long" : ""}`} title={conf.fullName}>{conf.title}</div>
      <div className="book-tags">
        <span className={`tag tag-rank-${conf.rank}`}>CCF-{conf.rank}</span>
        <span className="tag tag-cat">{SHORT_CATEGORY[conf.sub] ?? conf.sub}</span>
        {st && <span className={`tag tag-st st-${st}`}>{STATUS_LABEL[st]}</span>}
      </div>
      <div className="book-foot">
        {p && target && <div className="book-kind">距{KIND_TEXT[target.kind]}</div>}
        <div className="book-count">
          {p ? (
            <>
              <span className={`days${value !== null && value >= 100 ? " d3" : ""}`}>{value}</span>
              <span className="unit">{unit}</span>
            </>
          ) : (
            <span className={`state${st === "rebuttal" ? " small" : ""}`}>{state}</span>
          )}
          {showRing && <Ring done={check!.done} total={check!.total} urgent={urgent} />}
        </div>
        {live && p && <div className="book-clock">{pad(p.hours)}:{pad(p.minutes)}:{pad(p.seconds)}</div>}
        {st === "rejected" && <div className="book-hint">打开看看转投建议 →</div>}
        {showAxis && (
          <div className="book-axis">
            {([["abstract", "摘要"], ["full", "全文"]] as const).map(([k, label]) => {
              const m = axis[k]!;
              const passed = m.at !== null && m.at <= t;
              const isNext = target?.kind === k && target.at === m.at;
              return (
                <span key={k} className={`ax-dot${passed ? " done" : ""}${isNext ? " next" : ""}`}>
                  <i>{passed ? "✓" : ""}</i>{label}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});

import type { CSSProperties } from "react";
import { type ColorSettings, PASSED_COLOR, TBD_COLOR } from "../lib/settings";

export function Legend({ s, onEdit }: { s: ColorSettings; onEdit?: () => void }) {
  const items: [string, string][] = [
    [s.critical, `${s.criticalDays} 天内截稿，抓紧`],
    [s.warning, `${s.warningDays} 天内截稿，开始准备`],
    [s.normal, `还有 ${s.warningDays} 天以上`],
    [TBD_COLOR, "时间待公布"],
    [PASSED_COLOR, "本届已截稿"],
  ];
  return (
    <div className="legend">
      {items.map(([c, t]) => (
        <span key={t} className="legend-item" style={{ "--c": c } as CSSProperties}>
          <i />
          {t}
        </span>
      ))}
      {onEdit && (
        <button className="link-btn" onClick={onEdit}>
          自定义颜色
        </button>
      )}
    </div>
  );
}

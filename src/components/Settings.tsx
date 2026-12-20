import type { CSSProperties, ReactNode } from "react";
import { type ColorSettings, DEFAULT_SETTINGS } from "../lib/settings";
import { Legend } from "./Legend";

interface Props {
  s: ColorSettings;
  onChange: (s: ColorSettings) => void;
  children?: ReactNode;
}

export function Settings({ s, onChange, children }: Props) {
  const set = (patch: Partial<ColorSettings>) => {
    const next = { ...s, ...patch };
    if (next.criticalDays < 1) next.criticalDays = 1;
    if (next.warningDays <= next.criticalDays) next.warningDays = next.criticalDays + 1;
    onChange(next);
  };

  const row = ({ label, color, field, days, dayField }: {
    label: string; color: string; field: "critical" | "warning" | "normal";
    days?: number; dayField?: "criticalDays" | "warningDays";
  }) => (
    <div className="set-row" key={field} style={{ "--c": color } as CSSProperties}>
      <input type="color" value={color} onChange={(e) => set({ [field]: e.target.value })} aria-label={`${label}颜色`} />
      <div className="set-text">
        <div className="set-label">{label}</div>
        {dayField ? (
          <div className="set-days">
            剩余
            <input
              type="number"
              min={1}
              max={365}
              value={days}
              onChange={(e) => set({ [dayField]: Number(e.target.value) || 1 })}
            />
            天以内显示这个颜色
          </div>
        ) : (
          <div className="set-days">剩余超过 {s.warningDays} 天显示这个颜色</div>
        )}
      </div>
      <div className="set-swatch" />
    </div>
  );

  return (
    <div className="page settings">
      <h1>设置</h1>
      <p className="page-sub">卡片左侧的书脊颜色表示离截稿还有多久，可以按自己的习惯调整。</p>
      <div className="panel">
        {row({ label: "紧急", color: s.critical, field: "critical", days: s.criticalDays, dayField: "criticalDays" })}
        {row({ label: "临近", color: s.warning, field: "warning", days: s.warningDays, dayField: "warningDays" })}
        {row({ label: "充裕", color: s.normal, field: "normal" })}
        <div className="set-foot">
          <Legend s={s} />
          <button className="btn" onClick={() => onChange(DEFAULT_SETTINGS)}>恢复默认</button>
        </div>
      </div>
      {children}
    </div>
  );
}

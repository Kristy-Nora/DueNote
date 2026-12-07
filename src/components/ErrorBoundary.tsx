import { Component, type ReactNode } from "react";
import { clearAllLocal } from "../lib/store";
import { resetState } from "../lib/persist";

interface State { error: Error | null }

/** Last line of defence: show a friendly page with recovery options instead of a blank window. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <h1>出了点问题</h1>
        <p>界面遇到了意外错误。可以先重新加载；如果还不行，清除本地数据后会恢复默认（收藏和备注会被清空）。</p>
        <pre>{String(this.state.error.message || this.state.error)}</pre>
        <div className="crash-actions">
          <button className="btn" onClick={() => location.reload()}>重新加载</button>
          <button className="btn" onClick={() => { clearAllLocal(); resetState().finally(() => location.reload()); }}>清除本地数据并重启</button>
        </div>
      </div>
    );
  }
}

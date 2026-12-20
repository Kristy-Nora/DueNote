import { useCallback, useEffect, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { checkRelease, installRelease, releaseSummary, RELEASES_URL, type Release } from "../lib/releases";
import { isTauri } from "../lib/env";

export function useUpdates() {
  const [result, setResult] = useState<{ current: string; release: Release | null }>();
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [installError, setInstallError] = useState("");
  const installing = progress !== null;
  const pending = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const check = useCallback(async () => {
    if (pending.current || dialog.current?.open) return;
    pending.current = true;
    setChecking(true);
    setFailed(false);
    try {
      setResult(await checkRelease());
    } catch {
      // Keep a known update available even if a later check fails offline.
      setFailed(true);
    } finally {
      pending.current = false;
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    void check();
    const timer = window.setInterval(check, 6 * 3600_000);
    return () => window.clearInterval(timer);
  }, [check]);

  const release = result?.release;
  const show = async () => {
    setInstallError("");
    dialog.current?.showModal();
    if (!release || release.notes) return;
    const notes = await releaseSummary(release.tag);
    setResult((prev) => prev?.release === release ? { ...prev, release: { ...release, notes } } : prev);
  };
  const install = async () => {
    if (!release || pending.current) return;
    pending.current = true;
    setInstallError("");
    setProgress(-1);
    try {
      await installRelease(release.version, setProgress);
    } catch (error) {
      setInstallError(typeof error === "string" ? error : "更新失败，请稍后重试。");
    } finally {
      pending.current = false;
      setProgress(null);
    }
  };
  return {
    badge: release && (
      <button className="update-badge" disabled={checking} onClick={show} title={`查看新版本 ${release.version}`} aria-label={`查看新版本 ${release.version}`}>NEW</button>
    ),
    settings: isTauri() && (
      <section className="panel update-settings">
        <div>
          <strong>软件更新</strong>
          <div className="muted small" role="status">
            {result && `当前版本 ${result.current} · `}
            {checking ? "正在检查…" : failed ? "检查失败，请稍后重试" : release ? `发现新版本 ${release.version}` : result ? "已是最新版本" : ""}
          </div>
        </div>
        {release && <button className="btn" disabled={checking} onClick={show}>查看更新</button>}
        {!release && failed && <a href={RELEASES_URL} onClick={(e) => { e.preventDefault(); void openUrl(RELEASES_URL); }}>发布页 ↗</a>}
        <button className="btn" disabled={checking} onClick={check}>检查更新</button>
      </section>
    ),
    dialog: release && (
      <dialog className="release-dialog" ref={dialog} aria-labelledby="release-title"
        onCancel={(e) => { if (installing) e.preventDefault(); }} onKeyDown={(e) => e.stopPropagation()}>
        <h2 id="release-title">DueNote {release.version}</h2>
        <p className="muted small">当前版本 {result.current}</p>
        <div className="release-notes" aria-live="polite">{release.notes || "正在读取更新说明…"}</div>
        {installing ? (
          <div className="release-status small" role="status">
            {progress < 0 ? "正在获取更新包…" : progress === 100 ? "校验通过，正在保存数据并安装…" :
              progress === 0 ? "正在下载…" : `正在下载 ${progress}%`}
            <progress max="100" value={progress > 0 ? progress : undefined} aria-label="更新进度" />
          </div>
        ) : installError ? (
          <p className="release-status small" role="alert">{installError}</p>
        ) : (
          <p className="release-status muted small">更新完成后，DueNote 会自动重启。</p>
        )}
        <div className="release-actions">
          {!installing && <a className="small" href={release.url} onClick={(e) => {
            e.preventDefault();
            void openUrl(release.url).catch(() => window.open(release.url, "_blank"));
          }}>手动下载 ↗</a>}
          <button className="btn" disabled={installing} onClick={() => dialog.current?.close()}>稍后再说</button>
          <button className="btn download" disabled={installing || checking} onClick={install}>{installing ? "更新中…" : "更新"}</button>
        </div>
      </dialog>
    ),
  };
}

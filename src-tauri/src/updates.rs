use std::{sync::mpsc, time::Duration};
use tauri::{
    AppHandle, Emitter, Listener, Manager, WebviewWindow, async_runtime::Mutex, ipc::Channel,
};
use tauri_plugin_updater::{Error, UpdaterExt};

static INSTALLING: Mutex<()> = Mutex::const_new(());
const NO_PACKAGE: &str = "暂未找到适合这台电脑的更新包，请稍后重试或从发布页下载。";
const SAVE_FAILED: &str = "未能保存当前数据，已暂停更新。请稍后重试。";

// Each webview owns its own state file. Wait for both debounced writes before
// installing, since on Windows launching the installer immediately exits the app.
fn save_before_install(app: &AppHandle) -> Result<(), &'static str> {
    for label in [super::MAIN, super::WIDGET] {
        if app.get_webview_window(label).is_none() {
            continue;
        }
        let (tx, rx) = mpsc::channel();
        let id = app.once(format!("update:saved:{label}"), move |event| {
            let _ = tx.send(event.payload() == "true");
        });
        let saved = app.emit_to(label, "update:prepare", ()).is_ok()
            && matches!(rx.recv_timeout(Duration::from_secs(5)), Ok(true));
        app.unlisten(id);
        if !saved {
            return Err(SAVE_FAILED);
        }
    }
    Ok(())
}

fn check_package(expected: &str, version: &str, url: &str) -> Result<(), &'static str> {
    if expected != version {
        return Err("发布版本已变更，请重新检查更新。");
    }
    let prefix = format!("https://github.com/Kristy-Nora/DueNote/releases/download/v{version}/");
    if !url.starts_with(&prefix) {
        return Err("更新包来源不匹配，已停止更新。");
    }
    Ok(())
}

fn download_error(error: Error) -> &'static str {
    match error {
        Error::Minisign(_)
        | Error::Base64(_)
        | Error::SignatureUtf8(_)
        | Error::SignedVersionMismatch { .. }
        | Error::MissingSignedVersion => "更新包签名或版本校验失败，已停止更新。",
        _ => "下载失败，请检查网络后重试。",
    }
}

#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    window: WebviewWindow,
    version: String,
    on_progress: Channel<u8>,
) -> Result<(), &'static str> {
    if window.label() != super::MAIN || tauri::is_dev() {
        return Err("请在已安装的正式版中使用自动更新。");
    }
    let _guard = INSTALLING.try_lock().map_err(|_| "已有更新正在进行。")?;
    let key = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|config| config["pubkey"].as_str())
        .unwrap_or_default();
    if key.trim().is_empty() {
        return Err("当前版本未配置更新签名，请从发布页下载新版。");
    }

    // Only native code chooses the endpoint and verification key. Compare with
    // the version the user saw, in case a new release appeared in the meantime.
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|_| "自动更新配置不可用，请从发布页下载。")?;
    let update = updater
        .check()
        .await
        .map_err(|err| match err {
            Error::Reqwest(_) | Error::Network(_) => "获取更新信息失败，请检查网络后重试。",
            _ => NO_PACKAGE,
        })?
        .ok_or(NO_PACKAGE)?;
    check_package(&version, &update.version, update.download_url.as_str())?;

    let _ = on_progress.send(0);
    let mut downloaded = 0u64;
    let mut last = 0;
    let bytes = update
        .download(
            |chunk, total| {
                downloaded += chunk as u64;
                if let Some(size) = total.filter(|n| *n > 0) {
                    let percent = (downloaded * 100 / size).min(99) as u8;
                    if percent > last {
                        let _ = on_progress.send(percent);
                        last = percent;
                    }
                }
            },
            || {},
        )
        .await
        .map_err(download_error)?;

    // download() verifies the artifact and its signed version before returning.
    let _ = on_progress.send(100);
    tauri::async_runtime::spawn_blocking(move || {
        save_before_install(&app)?;
        update
            .install(bytes)
            .map_err(|_| "安装失败，请检查安装位置和写入权限，或从发布页下载。")?;
        app.restart()
    })
    .await
    .map_err(|_| "安装失败，请重试。")?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_accepts_the_displayed_version_from_our_release() {
        let url =
            "https://github.com/Kristy-Nora/DueNote/releases/download/v0.3.0/DueNote.app.tar.gz";
        assert!(check_package("0.3.0", "0.3.0", url).is_ok());
        assert!(check_package("0.2.1", "0.3.0", url).is_err());
        assert!(check_package("0.3.1", "0.3.1", url).is_err());
        assert!(check_package("0.3.0", "0.3.0", &url.replace("https:", "http:")).is_err());
        assert!(check_package("0.3.0", "0.3.0", &url.replace("Kristy-Nora", "other")).is_err());
    }
}

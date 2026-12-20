mod appearance;
mod updates;

use futures::stream::{self, StreamExt};
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
#[cfg(not(target_os = "macos"))]
use tauri::tray::{MouseButton, MouseButtonState, TrayIconEvent};
#[cfg(target_os = "macos")]
use tauri::{ActivationPolicy, Emitter};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

/// Merged data files published by the ccfddl website (one request, preferred).
const ALLCONF_URLS: [&str; 2] = [
    "https://ccfddl.github.io/conference/allconf.yml",
    "https://ccfddl.com/conference/allconf.yml",
];
const TREE_URL: &str = "https://api.github.com/repos/ccfddl/ccf-deadlines/git/trees/main?recursive=1";
const RAW_BASE: &str = "https://raw.githubusercontent.com/ccfddl/ccf-deadlines/main/";

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .user_agent("duenote-desktop")
        .build()
        .map_err(|e| e.to_string())
}

async fn get_text(c: &reqwest::Client, url: &str) -> Option<String> {
    let r = c.get(url).send().await.ok()?;
    if !r.status().is_success() {
        return None;
    }
    r.text().await.ok()
}

/// Download the latest ccfddl conference data and return it as one YAML list.
#[tauri::command]
async fn fetch_ccfddl() -> Result<String, String> {
    let c = client()?;

    for url in ALLCONF_URLS {
        if let Some(t) = get_text(&c, url).await {
            if t.contains("confs:") && t.contains("title:") {
                return Ok(t);
            }
        }
    }

    // Fallback: list the repository and fetch every conference file.
    let tree: serde_json::Value = c
        .get(TREE_URL)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let paths: Vec<String> = tree["tree"]
        .as_array()
        .ok_or("unexpected GitHub response")?
        .iter()
        .filter_map(|n| n["path"].as_str())
        .filter(|p| p.starts_with("conference/") && p.ends_with(".yml") && p.matches('/').count() == 2)
        .map(String::from)
        .collect();

    let texts: Vec<String> = stream::iter(paths)
        .map(|p| {
            let c = c.clone();
            async move { get_text(&c, &format!("{RAW_BASE}{p}")).await }
        })
        .buffer_unordered(16)
        .filter_map(|t| async move { t })
        .collect()
        .await;

    if texts.is_empty() {
        return Err("no conference data downloaded".into());
    }
    Ok(texts.join("\n"))
}

/// User data (favourites, progress, notes, todos...) lives in small JSON files in the app data
/// folder. Each window owns one file, so two windows never overwrite each other's data.
fn state_file(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    if name != "main" && name != "widget" {
        return Err("unknown state file".into());
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(format!("state-{name}.json")))
}

static SAVE_LOCK: Mutex<()> = Mutex::new(());

/// Read a state file; if it is missing or damaged, fall back to the backup copy.
#[tauri::command]
async fn load_state(app: AppHandle, name: String) -> Result<String, String> {
    let path = state_file(&app, &name)?;
    for f in [path.clone(), path.with_extension("json.bak")] {
        if let Ok(text) = fs::read_to_string(&f) {
            if serde_json::from_str::<serde_json::Value>(&text).is_ok() {
                return Ok(text);
            }
        }
    }
    Ok(String::new())
}

/// Write a state file safely: write a temp file, flush it to disk, keep the previous
/// version as a backup, then swap the new file in. A crash can never leave half a file.
#[tauri::command]
async fn save_state(app: AppHandle, name: String, data: String) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(&data).map_err(|e| e.to_string())?;
    let path = state_file(&app, &name)?;
    let _guard = SAVE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.tmp");
    {
        let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(data.as_bytes()).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    if path.exists() {
        let _ = fs::copy(&path, path.with_extension("json.bak"));
    }
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

/// Fetch a small JSON file (e.g. the shared conference requirements list) over HTTPS.
#[tauri::command]
async fn fetch_json(url: String) -> Result<String, String> {
    if !url.starts_with("https://") {
        return Err("only https URLs are allowed".into());
    }
    let c = client()?;
    let r = c.get(&url).send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    let text = r.text().await.map_err(|e| e.to_string())?;
    if text.len() > 2_000_000 {
        return Err("file too large".into());
    }
    serde_json::from_str::<serde_json::Value>(&text).map_err(|e| e.to_string())?;
    Ok(text)
}

/// Give the pages back to the operating system once the app goes quiet. WebView2 keeps a lot of
/// freed memory in its working set; trimming it is what makes the Task Manager figure drop while
/// the note keeps running. Pages that are still needed are faulted back in on the next use.
#[cfg(windows)]
fn trim_working_sets() {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::System::Threading::{
        GetCurrentProcess, GetCurrentProcessId, OpenProcess, SetProcessWorkingSetSize, PROCESS_QUERY_INFORMATION,
        PROCESS_SET_QUOTA,
    };

    // Passing -1 for both sizes asks Windows to trim the process back to what it is really using.
    const TRIM: usize = usize::MAX;

    unsafe {
        SetProcessWorkingSetSize(GetCurrentProcess(), TRIM, TRIM);

        let me = GetCurrentProcessId();
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE || snap.is_null() {
            return;
        }
        // (pid, parent pid) for every process, so we can find our webview children and grandchildren.
        let mut all: Vec<(u32, u32)> = Vec::new();
        let mut e: PROCESSENTRY32W = std::mem::zeroed();
        e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        if Process32FirstW(snap, &mut e) != 0 {
            loop {
                all.push((e.th32ProcessID, e.th32ParentProcessID));
                if Process32NextW(snap, &mut e) == 0 {
                    break;
                }
            }
        }
        CloseHandle(snap);

        let mut mine = vec![me];
        // Three passes is enough: the webview browser process, then its renderer and GPU children.
        for _ in 0..3 {
            for &(pid, parent) in &all {
                if pid != 0 && mine.contains(&parent) && !mine.contains(&pid) {
                    mine.push(pid);
                }
            }
        }
        for pid in mine.into_iter().filter(|&p| p != me) {
            let h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_INFORMATION, 0, pid);
            if !h.is_null() {
                SetProcessWorkingSetSize(h, TRIM, TRIM);
                CloseHandle(h);
            }
        }
    }
}

#[cfg(not(windows))]
fn trim_working_sets() {}

/// Trim a moment later, once the window that just closed has really gone away.
fn trim_soon() {
    std::thread::spawn(|| {
        std::thread::sleep(Duration::from_secs(2));
        trim_working_sets();
    });
}

/// While only the desktop note is on screen, hand memory back every few minutes.
fn idle_trimmer(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(300));
        if app.get_webview_window(MAIN).is_none() {
            trim_working_sets();
        }
    });
}

const MAIN: &str = "main";
const WIDGET: &str = "widget";
const APPEARANCE: &str = "appearance";

/// Run window work off the main thread: building a webview window from a synchronous
/// handler on the main thread deadlocks on Windows (the whole app freezes).
fn later(app: &AppHandle, f: impl FnOnce(&AppHandle) + Send + 'static) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move { f(&app) });
}

// On macOS only explicitly hiding the main window removes the Dock icon.
// Minimizing, losing focus or opening the appearance panel must not change it.
#[cfg(target_os = "macos")]
fn hide_main_window(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    window.hide()?;
    window
        .app_handle()
        .set_activation_policy(ActivationPolicy::Accessory)
}

/// Show the main window, re-creating it if it was closed to save memory.
fn show_main(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(ActivationPolicy::Regular);
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    if let Some(cfg) = app.config().app.windows.iter().find(|w| w.label == MAIN) {
        if let Ok(w) = WebviewWindowBuilder::from_config(app, cfg).and_then(|b| b.build()) {
            reveal_later(w);
        }
    }
}

/// The main window starts hidden and the page shows it once the splash screen is painted, so
/// the opening animation is never missed or replaced by a white flash. This is only a safety net.
fn reveal_later(w: tauri::WebviewWindow) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(4));
        // On macOS the user may already have hidden the live window during startup.
        if cfg!(target_os = "macos") && SPLASH_PLAYED.load(Ordering::SeqCst) {
            return;
        }
        if !w.is_visible().unwrap_or(true) {
            let _ = w.show();
            let _ = w.set_focus();
        }
    });
}

/// Keep the sticky note on the desktop layer: owned by the desktop window, it stays
/// below every app and survives "show desktop" (Win+D), like a wallpaper widget.
#[cfg(windows)]
fn pin_to_desktop(w: &tauri::WebviewWindow) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{FindWindowW, SetWindowLongPtrW, GWLP_HWNDPARENT};
    if let Ok(h) = w.hwnd() {
        let class: Vec<u16> = "Progman\0".encode_utf16().collect();
        unsafe {
            let progman = FindWindowW(class.as_ptr(), std::ptr::null());
            if !progman.is_null() {
                SetWindowLongPtrW(h.0 as _, GWLP_HWNDPARENT, progman as isize);
            }
        }
    }
}

fn open_widget_window(app: &AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(WIDGET) {
        let _ = w.show();
        return Ok(());
    }
    let w = WebviewWindowBuilder::new(app, WIDGET, WebviewUrl::App("widget.html".into()))
        .title("稿时贴")
        .accept_first_mouse(true)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .always_on_bottom(true)
        .resizable(true)
        .min_inner_size(200.0, 140.0)
        .max_inner_size(480.0, 640.0)
        .inner_size(260.0, 300.0)
        .visible(false)
        .focused(false)
        .build()
        .map_err(|e| e.to_string())?;
    #[cfg(windows)]
    pin_to_desktop(&w);
    #[cfg(target_os = "macos")]
    let _ = app.state::<WidgetMenuItem>().0.set_text("收起桌面便签");
    // The page shows itself once it has restored its saved position; this is only a safety net.
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(3));
        let _ = w.show();
    });
    Ok(())
}

/// Keep the main webview warm on macOS so Dock and widget clicks can reveal it immediately.
#[tauri::command]
async fn open_widget(app: AppHandle, hide_main: bool) -> Result<(), String> {
    open_widget_window(&app)?;
    if hide_main {
        if let Some(m) = app.get_webview_window(MAIN) {
            #[cfg(target_os = "macos")]
            hide_main_window(&m).map_err(|e| e.to_string())?;
            #[cfg(not(target_os = "macos"))]
            {
                let _ = m.close();
                trim_soon();
            }
        }
    }
    Ok(())
}

/// Measure the panel at the note's scale, even if it was created on another monitor.
fn place_appearance(note: &tauri::WebviewWindow, panel: &tauri::WebviewWindow) -> tauri::Result<()> {
    let Some(monitor) = note.current_monitor()? else {
        return panel.center();
    };
    let scale = monitor.scale_factor();
    let size = panel.outer_size()?.to_logical::<f64>(panel.scale_factor()?).to_physical(scale);
    let note_rect = tauri::PhysicalRect {
        position: note.outer_position()?,
        size: note.outer_size()?,
    };
    panel.set_position(appearance::position(
        monitor.work_area(), note_rect, size, (10.0 * scale).round() as i32,
    ))
}

#[tauri::command]
async fn open_appearance(app: AppHandle) -> Result<(), String> {
    let note = app.get_webview_window(WIDGET).ok_or("note closed")?;
    let panel = match app.get_webview_window(APPEARANCE) {
        Some(panel) => panel,
        None => {
            let builder = WebviewWindowBuilder::new(&app, APPEARANCE, WebviewUrl::App("widget.html".into()))
                .title("便签外观")
                .inner_size(344.0, 480.0)
                .resizable(false)
                .maximizable(false)
                .skip_taskbar(true)
                .visible(false);
            #[cfg(target_os = "macos")]
            let builder = builder.hidden_title(true);
            builder.build().map_err(|e| e.to_string())?
        }
    };
    if place_appearance(&note, &panel).is_err() {
        let _ = panel.center();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = note.set_always_on_bottom(false);
        let _ = note.set_focus();
    }
    let _ = panel.unminimize();
    panel.show().and_then(|_| panel.set_focus()).map_err(|e| e.to_string())
}

/// The opening animation plays once per run of the app. Reopening the main window later (from the
/// note, the tray, the Dock or a second double-click) shows it straight away.
static SPLASH_PLAYED: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn take_splash() -> bool {
    !SPLASH_PLAYED.swap(true, Ordering::SeqCst)
}

#[tauri::command]
async fn show_main_window(app: AppHandle) {
    show_main(&app);
}

/// Called by the pages when they go quiet (window hidden, note idle).
#[tauri::command]
async fn trim_memory() {
    trim_working_sets();
}

/// Put the note away. The app keeps running in the tray; the tray icon brings the note back.
#[tauri::command]
async fn close_widget(app: AppHandle) {
    if let Some(w) = app.get_webview_window(WIDGET) {
        let _ = w.close();
    }
}

#[cfg(target_os = "macos")]
struct WidgetMenuItem(MenuItem<tauri::Wry>);

fn handle_tray_action(app: &AppHandle, id: &str) {
    match id {
        "show" => later(app, show_main),
        "widget" => later(app, |app| {
            #[cfg(target_os = "macos")]
            if app.get_webview_window(WIDGET).is_some() {
                // Let the note save its own open flag, just like its close button.
                let _ = app.emit_to(WIDGET, "widget:close", ());
                return;
            }
            let _ = open_widget_window(app);
        }),
        "quit" => app.exit(0),
        _ => {}
    }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let title = if cfg!(target_os = "macos") { "显示桌面便签" } else { "贴到桌面" };
    let widget_item = MenuItem::with_id(app, "widget", title, true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "show", "打开主窗口", true, None::<&str>)?,
            &widget_item,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?,
        ],
    )?;
    #[cfg(target_os = "macos")]
    app.manage(WidgetMenuItem(widget_item));
    let tray = TrayIconBuilder::with_id("tray")
        .tooltip("稿时贴")
        .menu(&menu)
        .show_menu_on_left_click(cfg!(target_os = "macos"))
        .on_menu_event(|app, e| handle_tray_action(app, e.id.as_ref()));
    #[cfg(not(target_os = "macos"))]
    let tray = tray.on_tray_icon_event(|tray, e| {
        if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
            handle_tray_action(tray.app_handle(), "widget");
        }
    });
    let mut tray = tray;
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Keep WebView2 lean: one renderer, a small JS heap, and none of the browser extras
    // (PDF viewer, SmartScreen, autofill, background networking) that a sticky note never uses.
    #[cfg(windows)]
    // SAFETY: set before any webview exists, while the app is still single-threaded.
    unsafe {
        std::env::set_var(
            "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            "--renderer-process-limit=1 --js-flags=--max-old-space-size=64 \
             --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,AutofillServerCommunication \
             --disable-background-networking --disable-component-update --disable-sync --no-pings",
        );
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| later(app, show_main)))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            setup_tray(app.handle())?;
            idle_trimmer(app.handle());
            if let Some(w) = app.get_webview_window(MAIN) {
                reveal_later(w);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            fetch_ccfddl, fetch_json, open_widget, open_appearance, show_main_window, close_widget,
            load_state, save_state, trim_memory, take_splash, updates::install_update
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        // Closing windows never quits: the app stays in the tray until "退出" is chosen there.
        .run(|app, e| match e {
            tauri::RunEvent::ExitRequested { code: None, api, .. } => api.prevent_exit(),
            #[cfg(target_os = "macos")]
            tauri::RunEvent::WindowEvent {
                label, event: tauri::WindowEvent::CloseRequested { api, .. }, ..
            } if label == MAIN => {
                if let Some(w) = app.get_webview_window(MAIN) {
                    api.prevent_close();
                    let _ = hide_main_window(&w);
                }
            }
            tauri::RunEvent::WindowEvent { label, event: tauri::WindowEvent::Destroyed, .. } => {
                if label == WIDGET {
                    #[cfg(target_os = "macos")]
                    let _ = app.state::<WidgetMenuItem>().0.set_text("显示桌面便签");
                    later(app, |a| {
                        if let Some(panel) = a.get_webview_window(APPEARANCE) {
                            let _ = panel.close();
                        }
                    });
                }
                #[cfg(target_os = "macos")]
                if label == APPEARANCE {
                    if let Some(w) = app.get_webview_window(WIDGET) {
                        let _ = w.set_always_on_bottom(true);
                    }
                }
                trim_soon();
            }
            // macOS: clicking the Dock icon brings the main window back, even after it was closed.
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => later(app, show_main),
            _ => {}
        });
}

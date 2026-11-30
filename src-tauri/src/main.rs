#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    net::{SocketAddr, TcpStream},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    webview::{DownloadEvent, NewWindowResponse},
    Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

struct Backend(Mutex<Option<Child>>);
impl Backend {
    fn stop(&self) {
        let Ok(mut child) = self.0.lock() else { return };
        if let Some(mut process) = child.take() {
            unsafe {
                libc::kill(process.id() as i32, libc::SIGTERM);
            }
            let deadline = Instant::now() + Duration::from_secs(5);
            while Instant::now() < deadline {
                if process.try_wait().ok().flatten().is_some() {
                    return;
                }
                thread::sleep(Duration::from_millis(50));
            }
            let _ = process.kill();
            let _ = process.wait();
        }
    }
}

fn healthy(port: u16) -> bool {
    let address: SocketAddr = format!("127.0.0.1:{port}").parse().unwrap();
    let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(200)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(300)));
    if write!(
        stream,
        "GET /api/health HTTP/1.1\r\nHost: localhost:{port}\r\nConnection: close\r\n\r\n"
    )
    .is_err()
    {
        return false;
    }
    let mut response = String::new();
    let _ = stream.take(8192).read_to_string(&mut response);
    response.starts_with("HTTP/1.1 200") && response.contains("\"service\":\"whiteboard\"")
}

fn start_backend(app: &tauri::App, port: u16) -> Result<Option<Child>, Box<dyn std::error::Error>> {
    if healthy(port) {
        return Ok(None);
    }
    if TcpStream::connect(("127.0.0.1", port)).is_ok() {
        return Err(format!(
            "Port {port} is in use by another server. Stop it before opening Whiteboard."
        )
        .into());
    }
    let (node, runtime, app_root) = if cfg!(debug_assertions) {
        let project = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
        (
            project.join(concat!(
                "src-tauri/binaries/whiteboard-node-",
                env!("WHITEBOARD_TARGET")
            )),
            project.join("desktop-runtime"),
            project,
        )
    } else {
        let runtime = app.path().resource_dir()?.join("runtime");
        (
            std::env::current_exe()?
                .parent()
                .ok_or("Missing application directory")?
                .join("whiteboard-node"),
            runtime.clone(),
            runtime,
        )
    };
    let data_override = std::env::var_os("DATA_DIR");
    let data = data_override
        .as_ref()
        .map(PathBuf::from)
        .unwrap_or(app.path().app_data_dir()?.join("data"));
    let logs = app.path().app_log_dir()?;
    fs::create_dir_all(&logs)?;
    let log = OpenOptions::new()
        .create(true)
        .append(true)
        .open(logs.join("server.log"))?;
    let mut command = Command::new(node);
    command
        .arg(runtime.join("server.mjs"))
        .env("WHITEBOARD_APP_ROOT", app_root)
        .env("WHITEBOARD_PARENT_PID", std::process::id().to_string())
        .env("NODE_ENV", "production")
        .env("PORT", port.to_string())
        .env("DATA_DIR", data)
        .stdin(Stdio::null())
        .stdout(Stdio::from(log.try_clone()?))
        .stderr(Stdio::from(log));
    if data_override.is_none() {
        let info: serde_json::Value =
            serde_json::from_reader(File::open(runtime.join("build-info.json"))?)?;
        if let Some(legacy) = info["legacyDataDir"].as_str() {
            command.env("LEGACY_DATA_DIR", legacy);
        }
    }
    let mut child = command.spawn()?;
    let deadline = Instant::now() + Duration::from_secs(15);
    while Instant::now() < deadline {
        if let Some(status) = child.try_wait()? {
            return Err(format!(
                "The board server stopped ({status}). See {}",
                logs.join("server.log").display()
            )
            .into());
        }
        if healthy(port) {
            return Ok(Some(child));
        }
        thread::sleep(Duration::from_millis(100));
    }
    let _ = child.kill();
    let _ = child.wait();
    Err(format!(
        "The board server did not start. See {}",
        logs.join("server.log").display()
    )
    .into())
}

fn next_download(mut file: PathBuf) -> PathBuf {
    let original = file.clone();
    let mut count = 1;
    while file.exists() {
        let stem = original.file_stem().unwrap_or_default().to_string_lossy();
        let ext = original
            .extension()
            .map(|v| format!(".{}", v.to_string_lossy()))
            .unwrap_or_default();
        file = original.with_file_name(format!("{stem} ({count}){ext}"));
        count += 1;
    }
    file
}

fn run() -> tauri::Result<()> {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") { let _ = window.show(); let _ = window.unminimize(); let _ = window.set_focus(); }
        }))
        .setup(|app| {
            let port = std::env::var("WHITEBOARD_PORT").ok().and_then(|value| value.parse::<u16>().ok()).unwrap_or(4310);
            let process = start_backend(app, port)?;
            app.manage(Backend(Mutex::new(process)));
            let app_menu = SubmenuBuilder::new(app, "Whiteboard").about(None).separator().hide().hide_others().show_all().separator().quit().build()?;
            let open_boards = MenuItemBuilder::with_id("boards", "Open Whiteboard…").accelerator("CmdOrCtrl+O").build(app)?;
            let new_board = MenuItemBuilder::with_id("new", "New Whiteboard…").accelerator("CmdOrCtrl+N").build(app)?;
            let export = MenuItemBuilder::with_id("export", "Export…").accelerator("CmdOrCtrl+Shift+E").build(app)?;
            let file_menu = SubmenuBuilder::new(app, "File").item(&new_board).item(&open_boards).separator().item(&export).separator().close_window().build()?;
            let undo = MenuItemBuilder::with_id("undo", "Undo").accelerator("CmdOrCtrl+Z").build(app)?;
            let redo = MenuItemBuilder::with_id("redo", "Redo").accelerator("CmdOrCtrl+Shift+Z").build(app)?;
            let select = MenuItemBuilder::with_id("select-all", "Select All").accelerator("CmdOrCtrl+A").build(app)?;
            let edit_menu = SubmenuBuilder::new(app, "Edit").item(&undo).item(&redo).separator().cut().copy().paste().item(&select).build()?;
            let window_menu = SubmenuBuilder::new(app, "Window").minimize().maximize().build()?;
            app.set_menu(MenuBuilder::new(app).items(&[&app_menu, &file_menu, &edit_menu, &window_menu]).build()?)?;
            app.on_menu_event(|app, event| {
                let action = event.id().as_ref();
                if ["boards", "new", "export", "undo", "redo", "select-all"].contains(&action) {
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.eval(&format!("window.dispatchEvent(new CustomEvent('whiteboard:menu',{{detail:{}}}))", serde_json::to_string(action).unwrap()));
                    }
                }
            });
            let downloads = app.path().download_dir()?;
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(format!("http://localhost:{port}").parse().unwrap()))
                .title("Whiteboard").inner_size(1280.0, 860.0).min_inner_size(700.0, 500.0).center()
                .disable_drag_drop_handler()
                .on_navigation(move |url| url.host_str() == Some("localhost") && url.port_or_known_default() == Some(port))
                .on_new_window(move |url, _| {
                    if url.scheme() == "http" && url.host_str() == Some("localhost") && url.port_or_known_default() == Some(port) && url.path().starts_with("/files/") {
                        let _ = Command::new(if cfg!(target_os = "macos") { "/usr/bin/open" } else { "xdg-open" }).arg(url.as_str()).spawn();
                    }
                    NewWindowResponse::Deny
                })
                .on_download(move |_, event| {
                    if let DownloadEvent::Requested { destination, .. } = event {
                        if let Some(filename) = destination.file_name() { *destination = next_download(downloads.join(filename)); }
                    }
                    true
                })
                .on_document_title_changed(|window, title| { let _ = window.set_title(&title); })
                .build()?;
            let handle = window.clone();
            window.on_window_event(move |event| {
                if let WindowEvent::CloseRequested { api, .. } = event { api.prevent_close(); let _ = handle.hide(); }
            });
            Ok(())
        })
        .build(tauri::generate_context!())?;
    app.run(|app, event| match event {
        RunEvent::ExitRequested { .. } | RunEvent::Exit => {
            if let Some(backend) = app.try_state::<Backend>() {
                backend.stop();
            }
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
        _ => {}
    });
    Ok(())
}

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        #[cfg(target_os = "macos")]
        {
            let text = serde_json::to_string(&error.to_string()).unwrap();
            let _ = Command::new("/usr/bin/osascript")
                .args([
                    "-e",
                    &format!("display alert \"Whiteboard could not start\" message {text} as critical"),
                ])
                .status();
        }
        #[cfg(not(target_os = "macos"))]
        let _ = Command::new("zenity")
            .args(["--error", "--title=Whiteboard could not start", "--text"])
            .arg(error.to_string())
            .status();
    }
}

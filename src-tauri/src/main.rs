#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::Manager;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

const ADDR: &str = "127.0.0.1:3456";

struct ServerChild(Mutex<Option<Child>>);

fn is_studio_dir(d: &Path) -> bool {
    d.join("src").join("server.js").exists()
}

/// Find the studio folder from the exe location first (works from shortcuts / Start menu),
/// then from the working directory. The exe normally lives in <studio>/src-tauri/target/release/.
fn find_studio_dir() -> PathBuf {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        let mut cur = exe.parent().map(|p| p.to_path_buf());
        for _ in 0..5 {
            if let Some(d) = cur {
                candidates.push(d.clone());
                cur = d.parent().map(|p| p.to_path_buf());
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.clone());
        if let Some(p) = cwd.parent() {
            candidates.push(p.to_path_buf());
        }
    }
    candidates
        .into_iter()
        .find(|d| is_studio_dir(d))
        .unwrap_or_else(|| PathBuf::from("."))
}

/// True only if the thing on port 3456 is actually YumYum (answers /api/status), not some other app.
fn yumyum_is_running() -> bool {
    let Ok(mut s) = TcpStream::connect_timeout(&ADDR.parse().unwrap(), Duration::from_millis(400)) else {
        return false;
    };
    let _ = s.set_read_timeout(Some(Duration::from_millis(1500)));
    let req = "GET /api/exports HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n";
    if s.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut buf = String::new();
    let _ = s.read_to_string(&mut buf);
    buf.starts_with("HTTP/1.1 200") && buf.contains("exportDir")
}

fn wait_for_server(max_ms: u64) -> bool {
    let mut waited = 0;
    while waited < max_ms {
        if TcpStream::connect(ADDR).is_ok() {
            return true;
        }
        thread::sleep(Duration::from_millis(150));
        waited += 150;
    }
    false
}

/// Kill the node server and everything it spawned (agent CLIs, MCP servers, ffmpeg, browsers).
fn kill_tree(child: &mut Child) {
    #[cfg(windows)]
    {
        let _ = Command::new("taskkill")
            .args(["/PID", &child.id().to_string(), "/T", "/F"])
            .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
            .status();
    }
    let _ = child.kill();
}

fn main() {
    let studio_dir = find_studio_dir();

    let child = if yumyum_is_running() {
        None
    } else {
        let mut cmd = Command::new("node");
        cmd.arg("src/server.js").current_dir(&studio_dir);
        #[cfg(windows)]
        cmd.creation_flags(0x0800_0000); // no console window
        cmd.spawn().ok()
    };

    wait_for_server(20_000);

    tauri::Builder::default()
        .manage(ServerChild(Mutex::new(child)))
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("window.location.replace('http://127.0.0.1:3456')");
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                let state = window.state::<ServerChild>();
                if let Ok(mut guard) = state.0.lock() {
                    if let Some(mut c) = guard.take() {
                        kill_tree(&mut c);
                    }
                };
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running YumYum");
}

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::TcpStream;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::Manager;

struct ServerChild(Mutex<Option<Child>>);

fn wait_for_server(addr: &str, max_attempts: u32) {
    for _ in 0..max_attempts {
        if TcpStream::connect(addr).is_ok() {
            return;
        }
        thread::sleep(Duration::from_millis(150));
    }
}

fn main() {
    let studio_dir = std::env::current_dir()
        .ok()
        .and_then(|d| {
            if d.join("src").join("server.js").exists() {
                Some(d)
            } else {
                d.parent().map(|p| p.to_path_buf())
            }
        })
        .unwrap_or_else(|| std::path::PathBuf::from("."));

    let child = if TcpStream::connect("127.0.0.1:3456").is_err() {
        Command::new("node")
            .arg("src/server.js")
            .current_dir(&studio_dir)
            .spawn()
            .ok()
    } else {
        None
    };

    wait_for_server("127.0.0.1:3456", 40);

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
                        let _ = c.kill();
                    }
                };
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running YumYum");
}

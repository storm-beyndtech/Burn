//! Burn as a desktop app (ADR-012): the web build in a window of its own.

// A release build opens no console beside its window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("Burn could not open its window");
}

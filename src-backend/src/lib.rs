#[cfg_attr(mobile, tauri::mobile_entry_point)]
use crate::config::file_config;
mod config;
mod nyx_utils;


pub fn run() {
    tauri::Builder::default().setup(|_app| {
        file_config::startup_config();

        Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
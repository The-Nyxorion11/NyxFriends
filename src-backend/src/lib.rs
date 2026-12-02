#[cfg_attr(mobile, tauri::mobile_entry_point)]
use crate::config::file_config;

#[path = "connect-frontend/mod.rs"]
pub mod connect_frontend;
mod config;
mod nyx_utils;

pub fn run() {
    tauri::Builder::default()
        .setup(|_app| {
            file_config::startup_config();

            Ok(())
        })
        .invoke_handler(connect_frontend::handlers())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

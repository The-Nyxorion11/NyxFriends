pub mod commands;
pub mod domain;
pub mod error;
pub mod net;
pub mod state;

use tauri::Manager;
use tracing_subscriber::EnvFilter;

use state::AppState;

pub fn run() {
    init_tracing();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            commands::system::get_app_info,
            commands::system::get_system_info,
            commands::servers::list_servers,
            commands::servers::create_server,
            commands::servers::start_server,
            commands::servers::stop_server,
            commands::servers::delete_server,
            commands::servers::get_server_logs,
            commands::servers::send_server_command,
            commands::settings::get_settings,
            commands::settings::save_settings,
        ])
        .setup(|app| {
            tracing::info!(version = env!("CARGO_PKG_VERSION"), "NyxFriends is ready");

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("NyxFriends");
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run NyxFriends");
}

fn init_tracing() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("nyx_friends_lib=debug,tauri=info,info"));

    let _ = tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .try_init();
}

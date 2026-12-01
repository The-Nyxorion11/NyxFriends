#[cfg_attr(mobile, tauri::mobile_entry_point)]

use serde::Serialize;

#[derive(Serialize)]
struct ServerReport {
    server_name: String,
    status: String,
}

#[tauri::command]
fn get_server_report() -> Result<ServerReport, String> {
    Ok(ServerReport {
        server_name: "tachyon11.aternos.me".to_string(),
        status: "Offline".to_string(),
    })
}

pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
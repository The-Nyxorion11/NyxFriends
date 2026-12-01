use serde::Serialize;
use sysinfo::System;
use tauri::State;

use crate::{error::AppResult, state::AppState};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub tauri_version: String,
    pub platform: String,
    pub arch: String,
    pub debug: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub total_memory_mb: u64,
    pub available_memory_mb: u64,
    pub cpu_count: usize,
    pub os_name: String,
    pub os_version: String,
    pub java_detected: bool,
    pub java_version: Option<String>,
    pub servers_directory: String,
}

#[tauri::command]
pub fn get_app_info() -> AppInfo {
    AppInfo {
        name: "NyxFriends".into(),
        version: env!("CARGO_PKG_VERSION").into(),
        tauri_version: tauri::VERSION.into(),
        platform: std::env::consts::OS.into(),
        arch: std::env::consts::ARCH.into(),
        debug: cfg!(debug_assertions),
    }
}

#[tauri::command]
pub async fn get_system_info(state: State<'_, AppState>) -> AppResult<SystemInfo> {
    let servers_directory = state
        .settings
        .read()
        .map_err(|_| crate::error::AppError::State)?
        .servers_directory
        .clone();

    let mut system = System::new().map_err(|error| {
        crate::error::AppError::Internal(format!("Could not read system info: {error}"))
    })?;
    system.refresh_memory();

    let java_version = detect_java().await;

    Ok(SystemInfo {
        total_memory_mb: system.total_memory() / 1_048_576,
        available_memory_mb: system.available_memory() / 1_048_576,
        cpu_count: std::thread::available_parallelism()
            .map(|count| count.get())
            .unwrap_or(1),
        os_name: System::name().unwrap_or_else(|_| std::env::consts::OS.into()),
        os_version: System::long_os_version().unwrap_or_default(),
        java_detected: java_version.is_some(),
        java_version,
        servers_directory,
    })
}

async fn detect_java() -> Option<String> {
    let output = tokio::process::Command::new("java")
        .arg("-version")
        .output()
        .await
        .ok()?;

    let stderr = String::from_utf8_lossy(&output.stderr);
    let stdout = String::from_utf8_lossy(&output.stdout);

    stderr
        .lines()
        .chain(stdout.lines())
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(ToOwned::to_owned)
}

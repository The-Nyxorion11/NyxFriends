use std::cmp::Reverse;

use tauri::State;
use uuid::Uuid;

use crate::{
    domain::{CreateServerInput, LogEntry, ServerStatus, ServerSummary},
    error::{AppError, AppResult},
    state::AppState,
};

#[tauri::command]
pub fn list_servers(state: State<'_, AppState>) -> AppResult<Vec<ServerSummary>> {
    let servers = state.servers.read().map_err(|_| AppError::State)?;
    let mut list: Vec<ServerSummary> = servers.values().cloned().collect();
    list.sort_by_key(|server| Reverse(server.created_at));
    Ok(list)
}

#[tauri::command]
pub fn create_server(
    state: State<'_, AppState>,
    input: CreateServerInput,
) -> AppResult<ServerSummary> {
    input.validate()?;

    let mut servers = state.servers.write().map_err(|_| AppError::State)?;

    if let Some(existing) = servers.values().find(|server| server.port == input.port) {
        return Err(AppError::Validation(format!(
            "Port {} is already used by \"{}\".",
            input.port, existing.name
        )));
    }

    let summary = input.into_summary();
    servers.insert(summary.id, summary.clone());

    tracing::info!(server = %summary.id, name = %summary.name, "Created server scaffold");
    Ok(summary)
}

#[tauri::command]
pub fn start_server(state: State<'_, AppState>, id: String) -> AppResult<ServerSummary> {
    update_status(&state, &id, |status| match status {
        ServerStatus::Running => Err(AppError::Validation(
            "This server is already running.".into(),
        )),
        ServerStatus::Starting | ServerStatus::Stopping => Err(AppError::Validation(
            "This server is already changing state. Try again in a moment.".into(),
        )),
        _ => Ok(ServerStatus::Running),
    })
}

#[tauri::command]
pub fn stop_server(state: State<'_, AppState>, id: String) -> AppResult<ServerSummary> {
    update_status(&state, &id, |status| match status {
        ServerStatus::Stopped => Err(AppError::Validation(
            "This server is already stopped.".into(),
        )),
        ServerStatus::Starting | ServerStatus::Stopping => Err(AppError::Validation(
            "This server is already changing state. Try again in a moment.".into(),
        )),
        _ => Ok(ServerStatus::Stopped),
    })
}

#[tauri::command]
pub fn delete_server(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let uuid = parse_id(&id)?;
    let mut servers = state.servers.write().map_err(|_| AppError::State)?;

    servers
        .remove(&uuid)
        .map(|_| ())
        .ok_or(AppError::NotFound(id))
}

#[tauri::command]
pub fn get_server_logs(state: State<'_, AppState>, id: String) -> AppResult<Vec<LogEntry>> {
    let uuid = parse_id(&id)?;
    let servers = state.servers.read().map_err(|_| AppError::State)?;

    if !servers.contains_key(&uuid) {
        return Err(AppError::NotFound(id));
    }

    // TODO(backend): read the rolling log buffer for this server.
    Ok(Vec::new())
}

#[tauri::command]
pub fn send_server_command(
    state: State<'_, AppState>,
    id: String,
    command: String,
) -> AppResult<()> {
    let uuid = parse_id(&id)?;
    let servers = state.servers.read().map_err(|_| AppError::State)?;

    if !servers.contains_key(&uuid) {
        return Err(AppError::NotFound(id));
    }

    if command.trim().is_empty() {
        return Err(AppError::Validation("Command cannot be empty.".into()));
    }

    // TODO(backend): forward the command to the server process stdin.
    Err(AppError::NotImplemented("server console input"))
}

fn parse_id(id: &str) -> AppResult<Uuid> {
    Uuid::parse_str(id).map_err(|_| AppError::Validation("Invalid server id.".into()))
}

fn update_status(
    state: &State<'_, AppState>,
    id: &str,
    transition: impl FnOnce(ServerStatus) -> AppResult<ServerStatus>,
) -> AppResult<ServerSummary> {
    let uuid = parse_id(id)?;
    let mut servers = state.servers.write().map_err(|_| AppError::State)?;

    let server = servers
        .get_mut(&uuid)
        .ok_or_else(|| AppError::NotFound(id.to_string()))?;

    server.status = transition(server.status)?;

    Ok(server.clone())
}

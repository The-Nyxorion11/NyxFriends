use tauri::State;

use crate::{
    domain::AppSettings,
    error::{AppError, AppResult},
    state::AppState,
};

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> AppResult<AppSettings> {
    state
        .settings
        .read()
        .map(|settings| settings.clone())
        .map_err(|_| AppError::State)
}

#[tauri::command]
pub fn save_settings(state: State<'_, AppState>, settings: AppSettings) -> AppResult<AppSettings> {
    settings.validate()?;

    let mut current = state.settings.write().map_err(|_| AppError::State)?;
    *current = settings.clone();

    tracing::info!("Settings updated");
    Ok(settings)
}

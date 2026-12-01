use std::{collections::HashMap, sync::RwLock};

use uuid::Uuid;

use crate::domain::{AppSettings, ServerSummary};

/// Shared application state managed by Tauri.
///
/// NOTE: This is an in-memory scaffold that unblocks frontend development.
/// The backend owner should replace the server map with a persisted repository
/// and real process orchestration.
pub struct AppState {
    pub servers: RwLock<HashMap<Uuid, ServerSummary>>,
    pub settings: RwLock<AppSettings>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            servers: RwLock::new(HashMap::new()),
            settings: RwLock::new(AppSettings::default()),
        }
    }
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}

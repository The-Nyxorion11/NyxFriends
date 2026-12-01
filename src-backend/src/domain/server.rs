use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ServerType {
    Vanilla,
    Paper,
    Fabric,
    Forge,
    NeoForge,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ServerStatus {
    Stopped,
    Starting,
    Running,
    Stopping,
    Crashed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerSummary {
    pub id: Uuid,
    pub name: String,
    pub server_type: ServerType,
    pub version: String,
    pub status: ServerStatus,
    pub port: u16,
    pub memory_mb: u64,
    pub players_online: u32,
    pub max_players: u32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateServerInput {
    pub name: String,
    pub server_type: ServerType,
    pub version: String,
    pub memory_mb: u64,
    pub port: u16,
    pub max_players: u32,
    pub accept_eula: bool,
}

impl CreateServerInput {
    pub fn validate(&self) -> AppResult<()> {
        let name = self.name.trim();

        if name.is_empty() {
            return Err(AppError::Validation("Server name is required.".into()));
        }

        if name.chars().count() > 48 {
            return Err(AppError::Validation(
                "Server name must be 48 characters or fewer.".into(),
            ));
        }

        if self.version.trim().is_empty() {
            return Err(AppError::Validation(
                "A Minecraft version is required.".into(),
            ));
        }

        if !(512..=32_768).contains(&self.memory_mb) {
            return Err(AppError::Validation(
                "Memory must be between 512 MB and 32 GB.".into(),
            ));
        }

        if self.port < 1024 {
            return Err(AppError::Validation(
                "Ports below 1024 require administrator privileges. Choose a port from 1024 to 65535."
                    .into(),
            ));
        }

        if !(1..=1_000).contains(&self.max_players) {
            return Err(AppError::Validation(
                "Max players must be between 1 and 1000.".into(),
            ));
        }

        if !self.accept_eula {
            return Err(AppError::Validation(
                "The Minecraft EULA must be accepted before creating a server.".into(),
            ));
        }

        Ok(())
    }

    pub fn into_summary(self) -> ServerSummary {
        ServerSummary {
            id: Uuid::new_v4(),
            name: self.name.trim().to_string(),
            server_type: self.server_type,
            version: self.version,
            status: ServerStatus::Stopped,
            port: self.port,
            memory_mb: self.memory_mb,
            players_online: 0,
            max_players: self.max_players,
            created_at: Utc::now(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LogLevel {
    Debug,
    Info,
    Warn,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    pub timestamp: DateTime<Utc>,
    pub level: LogLevel,
    pub message: String,
}

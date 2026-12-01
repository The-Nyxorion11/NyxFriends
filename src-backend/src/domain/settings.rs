use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TunnelProvider {
    #[default]
    None,
    Playit,
    Ngrok,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub java_path: String,
    pub servers_directory: String,
    pub default_memory_mb: u64,
    pub default_port: u16,
    pub accept_eula: bool,
    pub check_updates: bool,
    pub minimize_to_tray: bool,
    pub launch_on_startup: bool,
    pub tunnel_provider: TunnelProvider,
    pub public_address: Option<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            java_path: "java".into(),
            servers_directory: default_servers_directory(),
            default_memory_mb: 4096,
            default_port: 25565,
            accept_eula: false,
            check_updates: true,
            minimize_to_tray: false,
            launch_on_startup: false,
            tunnel_provider: TunnelProvider::None,
            public_address: None,
        }
    }
}

impl AppSettings {
    pub fn validate(&self) -> AppResult<()> {
        if self.java_path.trim().is_empty() {
            return Err(AppError::Validation(
                "Java executable path cannot be empty.".into(),
            ));
        }

        if self.servers_directory.trim().is_empty() {
            return Err(AppError::Validation(
                "A servers directory is required.".into(),
            ));
        }

        if !(512..=32_768).contains(&self.default_memory_mb) {
            return Err(AppError::Validation(
                "Default memory must be between 512 MB and 32 GB.".into(),
            ));
        }

        if self.default_port < 1024 {
            return Err(AppError::Validation(
                "The default port must be between 1024 and 65535.".into(),
            ));
        }

        Ok(())
    }
}

pub fn default_servers_directory() -> String {
    directories::ProjectDirs::from("com", "nyxfriends", "NyxFriends")
        .map(|dirs| dirs.data_dir().join("servers"))
        .map(|path| path.to_string_lossy().into_owned())
        .unwrap_or_else(|| "servers".into())
}

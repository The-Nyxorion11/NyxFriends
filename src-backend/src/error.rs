use serde::Serialize;

/// Errors that can cross the Tauri IPC boundary.
///
/// Tauri requires command errors to implement `Serialize`. We serialize a
/// stable `{ kind, message }` shape so the frontend can branch on `kind`
/// without parsing human-readable strings.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{0}")]
    Validation(String),

    #[error("This feature is not available yet: {0}")]
    NotImplemented(&'static str),

    #[error("Server not found: {0}")]
    NotFound(String),

    #[error("Internal state is unavailable. Try restarting NyxFriends.")]
    State,

    #[error("{0}")]
    Internal(String),

    #[error(transparent)]
    Io(#[from] std::io::Error),

    #[error(transparent)]
    Serialization(#[from] serde_json::Error),
}

impl AppError {
    fn kind(&self) -> &'static str {
        match self {
            Self::Validation(_) => "validation",
            Self::NotImplemented(_) => "not_implemented",
            Self::NotFound(_) => "not_found",
            Self::State => "state",
            Self::Internal(_) => "internal",
            Self::Io(_) => "io",
            Self::Serialization(_) => "serialization",
        }
    }
}

#[derive(Serialize)]
struct SerializedError<'a> {
    kind: &'a str,
    message: String,
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        SerializedError {
            kind: self.kind(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}

pub type AppResult<T> = Result<T, AppError>;

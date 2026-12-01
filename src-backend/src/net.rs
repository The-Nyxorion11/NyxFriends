use std::time::Duration;

/// Shared HTTP client for downloading server jars, loader metadata and mods.
///
/// Keeping one client around lets the backend reuse connections when it
/// resolves versions or streams several files during server creation.
pub fn http_client() -> reqwest::Result<reqwest::Client> {
    reqwest::Client::builder()
        .user_agent(concat!("NyxFriends/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(300))
        .build()
}

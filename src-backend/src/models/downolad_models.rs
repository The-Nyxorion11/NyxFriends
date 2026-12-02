#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ServerSoftware {
    Paper,
    Vanilla,
    Purpur,
    Fabric,
    NeoForge,
    Forge,
    Quilt,
}

#[derive(Debug, Clone)]
pub struct ArtifactInfo {
    pub software: ServerSoftware,
    pub version: String,
    pub file_name: String,
    pub download_url: String,
    pub is_installer: bool,
}

pub fn build_http_client() -> Result<Client, BoxError> {
    let client = Client::builder()
        .user_agent("NyxServerManager/0.1 (contact@example.com)")
        .build()?;
    Ok(client)
}
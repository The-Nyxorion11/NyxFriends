use crate::models::download_models::ArtifactInfo;
use futures_util::StreamExt;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::error::Error;
use std::path::{Path, PathBuf};
use tokio::fs::{self, File};
use tokio::io::AsyncWriteExt;

/// READ/CREATE  downolad file 
pub async fn download_artifact(
    client: &Client,
    info: &ArtifactInfo,
    dest_dir: &Path,
) -> Result<PathBuf, BoxError> {
    fs::create_dir_all(dest_dir).await?;
    let target_path = dest_dir.join(&info.file_name);

    let resp = client.get(&info.download_url).send().await?.error_for_status()?;
    let mut file = File::create(&target_path).await?;
    let mut stream = resp.bytes_stream();

    while let Some(chunk) = stream.next().await {
        let bytes = chunk?;
        file.write_all(&bytes).await?;
    }
    file.flush().await?;
    Ok(target_path)
}

/// UPDATE remplaze older files for new updates 
pub async fn update_artifact(
    client: &Client,
    old_file: Option<&Path>,
    new_info: &ArtifactInfo,
    dest_dir: &Path,
) -> Result<PathBuf, BoxError> {
    if let Some(prev) = old_file {
        if fs::try_exists(prev).await? {
            fs::remove_file(prev).await?;
        }
    }
    download_artifact(client, new_info, dest_dir).await
}

/// DELETE delete file from system
pub async fn delete_artifact(path: &Path) -> Result<(), BoxError> {
    if fs::try_exists(path).await? {
        fs::remove_file(path).await?;
    }
    Ok(())
}
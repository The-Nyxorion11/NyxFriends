use serde::Deserialize;
use std::collections::HashMap;
use apis;

#[derive(Deserialize)]
struct PaperProjectResp {
    versions: Vec<String>,
}

#[derive(Deserialize)]
struct PaperBuildsResp {
    builds: Vec<u32>,
}

#[derive(Deserialize)]
struct PaperBuildDetail {
    downloads: PaperDownloads,
}

#[derive(Deserialize)]
struct PaperDownloads {
    application: PaperApplicationDownload,
}

#[derive(Deserialize)]
struct PaperApplicationDownload {
    name: String,
}

pub async fn paper_list_versions(client: &Client) -> Result<Vec<String>, BoxError> {
    let url = paper_url;
    let data: PaperProjectResp = client.get(url).send().await?.error_for_status()?.json().await?;
    Ok(data.versions)
}

pub async fn paper_get_latest(client: &Client, mc_version: &str) -> Result<ArtifactInfo, BoxError> {
    let builds_url = format!("https://api.papermc.io/v2/projects/paper/versions/{}", mc_version);
    let builds: PaperBuildsResp = client.get(&builds_url).send().await?.error_for_status()?.json().await?;
    let latest_build = *builds.builds.last().ok_or("No hay builds para Paper en esa versión")?;

    let detail_url = format!("{}/builds/{}", builds_url, latest_build);
    let detail: PaperBuildDetail = client.get(&detail_url).send().await?.error_for_status()?.json().await?;
    let file_name = detail.downloads.application.name;

    Ok(ArtifactInfo {
        software: ServerSoftware::Paper,
        version: format!("{}-build-{}", mc_version, latest_build),
        file_name: file_name.clone(),
        download_url: format!("{}/builds/{}/downloads/{}", builds_url, latest_build, file_name),
        is_installer: false,
    })
}
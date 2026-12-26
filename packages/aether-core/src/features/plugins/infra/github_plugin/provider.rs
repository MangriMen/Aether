use std::sync::Arc;

use async_trait::async_trait;
use reqwest_middleware::ClientWithMiddleware;

use super::fetcher::GitHubPluginFetcher;
use crate::features::plugins::app::PluginProvider;
use crate::features::plugins::domain::{
    PluginProviderError, PluginSourceType, ProviderFailure, ProviderPluginPreview,
    ProviderReleaseInfo, ProviderUpdateInfo,
};

/// Concrete provider for GitHub-sourced plugins.
///
/// Wraps `GitHubPluginFetcher` and implements the `PluginProvider` trait,
/// translating GitHub-specific types into generic provider types.
pub struct GithubProvider {
    fetcher: GitHubPluginFetcher,
}

impl GithubProvider {
    pub fn new(client: Arc<ClientWithMiddleware>) -> Self {
        Self {
            fetcher: GitHubPluginFetcher::new(client),
        }
    }
}

#[async_trait]
impl PluginProvider for GithubProvider {
    fn source_type(&self) -> PluginSourceType {
        PluginSourceType::GitHub
    }

    fn display_name(&self) -> String {
        "GitHub".to_owned()
    }

    fn parse_identifier(&self, raw: &str) -> Result<String, PluginProviderError> {
        let (owner, repo) = GitHubPluginFetcher::parse_github_url(raw).ok_or_else(|| {
            PluginProviderError::ProviderFetchError {
                source_type: PluginSourceType::GitHub,
                reason: ProviderFailure::InvalidUrl {
                    url: raw.to_owned(),
                },
            }
        })?;
        Ok(format!("{owner}/{repo}"))
    }

    /// GitHub ignores the case of owner and repository names.
    fn is_same_identifier(&self, a: &str, b: &str) -> bool {
        a.eq_ignore_ascii_case(b)
    }

    async fn fetch_preview(
        &self,
        identifier: &str,
    ) -> Result<ProviderPluginPreview, PluginProviderError> {
        let (owner, repo) = split_identifier(identifier);
        let preview = self.fetcher.preview_plugin(owner, repo).await?;

        Ok(ProviderPluginPreview {
            owner: preview.owner,
            repo: preview.repo,
            releases: preview
                .releases
                .into_iter()
                .map(|r| ProviderReleaseInfo {
                    tag_name: r.tag_name,
                    version: r.version,
                    is_prerelease: r.is_prerelease,
                    published_at: r.published_at,
                    html_url: r.html_url,
                    download_url: r.zip_download_url,
                })
                .collect(),
        })
    }

    async fn fetch_latest_version(
        &self,
        identifier: &str,
        current_tag: &str,
        current_version: &str,
    ) -> Result<ProviderUpdateInfo, PluginProviderError> {
        let (owner, repo) = split_identifier(identifier);
        let info = self
            .fetcher
            .check_for_updates(owner, repo, current_tag, current_version, 20)
            .await?;

        Ok(ProviderUpdateInfo {
            current_version: info.current_version,
            current_tag: info.current_tag,
            latest_version: info.latest_version,
            latest_tag: info.latest_tag,
            has_update: info.has_update,
            all_releases: info
                .all_releases
                .into_iter()
                .map(|r| ProviderReleaseInfo {
                    tag_name: r.tag_name,
                    version: r.version,
                    is_prerelease: r.is_prerelease,
                    published_at: r.published_at,
                    html_url: r.html_url,
                    download_url: r.zip_download_url,
                })
                .collect(),
        })
    }

    async fn download_plugin(
        &self,
        download_url: &str,
        dest: &mut tokio::fs::File,
    ) -> Result<u64, PluginProviderError> {
        self.fetcher.download_asset(download_url, dest).await
    }
}

/// Splits an "owner/repo" string into (&owner, &repo).
fn split_identifier(identifier: &str) -> (&str, &str) {
    if let Some((owner, repo)) = identifier.split_once('/') {
        (owner, repo)
    } else {
        (identifier, identifier)
    }
}

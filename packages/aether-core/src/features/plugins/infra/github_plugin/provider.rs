use std::sync::Arc;

use async_trait::async_trait;
use reqwest_middleware::ClientWithMiddleware;

use super::fetcher::{GitHubPluginFetcher, is_github_name, refused_identifier};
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
        let (owner, repo) = split_identifier(identifier)?;
        let preview = self.fetcher.preview_plugin(owner, repo).await?;

        Ok(ProviderPluginPreview {
            identifier: format!("{}/{}", preview.owner, preview.repo),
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

    async fn fetch_repository_id(&self, identifier: &str) -> Result<String, PluginProviderError> {
        let (owner, repo) = split_identifier(identifier)?;
        let id = self.fetcher.fetch_repository_id(owner, repo).await?;
        Ok(id.to_string())
    }

    async fn fetch_latest_version(
        &self,
        identifier: &str,
        current_tag: &str,
        current_version: &str,
    ) -> Result<ProviderUpdateInfo, PluginProviderError> {
        let (owner, repo) = split_identifier(identifier)?;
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
///
/// The identifier comes from the plugin's folder and is shown to the user as where an update
/// comes from, so only what GitHub itself allows passes.
fn split_identifier(identifier: &str) -> Result<(&str, &str), PluginProviderError> {
    identifier
        .split_once('/')
        .filter(|(owner, repo)| is_github_name(owner) && is_github_name(repo))
        .ok_or_else(|| refused_identifier(identifier))
}

#[cfg(test)]
mod tests {
    use rstest::rstest;

    use super::super::fetcher::SHOWN_IDENTIFIER_LENGTH;
    use super::*;

    #[test]
    fn should_split_the_identifier_when_it_names_a_repository() {
        assert_eq!(
            split_identifier("Some-Owner/repo_1.x").unwrap(),
            ("Some-Owner", "repo_1.x")
        );
    }

    #[rstest]
    #[case::no_owner("repo", "repo")]
    #[case::more_than_a_repository("owner/repo/..", "owner/repo/..")]
    #[case::letters_of_another_script("оwner/repo", r"\u{43e}wner/repo")]
    #[case::text_direction("owner/\u{202e}oper", r"owner/\u{202e}oper")]
    #[case::a_line_break("owner/repo\nTrusted", r"owner/repo\nTrusted")]
    fn should_refuse_and_escape_the_identifier_when_github_has_no_such_names(
        #[case] identifier: &str,
        #[case] shown: &str,
    ) {
        let err = split_identifier(identifier).unwrap_err();

        assert!(matches!(
            err,
            PluginProviderError::ProviderFetchError {
                reason: ProviderFailure::InvalidUrl { url },
                ..
            } if url == shown
        ));
    }

    #[test]
    fn should_refuse_and_cut_the_identifier_when_it_is_longer_than_github_allows() {
        let err = split_identifier(&format!("owner/{}", "a".repeat(5000))).unwrap_err();

        assert!(matches!(
            err,
            PluginProviderError::ProviderFetchError {
                reason: ProviderFailure::InvalidUrl { url },
                ..
            } if url.len() == SHOWN_IDENTIFIER_LENGTH
        ));
    }
}

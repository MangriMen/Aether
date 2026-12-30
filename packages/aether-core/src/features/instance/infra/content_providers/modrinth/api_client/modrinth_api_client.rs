use std::{collections::HashMap, sync::Arc};

use reqwest::header::{CONTENT_TYPE, HeaderValue};

use crate::features::instance::ContentProviderRejection;
use crate::shared::hash::HashAlgorithm;
use crate::shared::request_client::{Method, Request, RequestClient, RequestClientExt, Retries};

use super::models::{
    CategoryResponse, FileVersionResponse, Lenient, OrganizationResponse, ProjectMetadataResponse,
    ProjectResponse, ProjectSearchParams, ProjectSearchResponse, ProjectVersionResponse,
    ProjectVersionsRequest, TeamMemberResponse, VersionDependenciesResponse, VersionFilesRequest,
    VersionMetadataResponse,
};

pub(crate) struct ModrinthApiClient<RC> {
    base_url: String,
    /// The base of version 3 of the API, for the few routes version 2 lacks.
    v3_base_url: String,
    base_headers: Option<reqwest::header::HeaderMap>,
    request_client: Arc<RC>,
}

impl<RC: RequestClient> ModrinthApiClient<RC> {
    pub(crate) fn new(
        base_url: String,
        v3_base_url: String,
        base_headers: Option<reqwest::header::HeaderMap>,
        request_client: Arc<RC>,
    ) -> Self {
        Self {
            base_url,
            v3_base_url,
            base_headers,
            request_client,
        }
    }

    fn prepare_request(&self, path: &str, query: Option<String>) -> Request {
        self.prepare_request_at(&self.base_url, path, query)
    }

    fn prepare_request_at(&self, base: &str, path: &str, query: Option<String>) -> Request {
        let base = base.trim_end_matches('/');
        let path = path.trim_start_matches('/');

        let url = match query {
            Some(q) => format!("{base}/{path}?{q}"),
            None => format!("{base}/{path}"),
        };

        let mut request = Request::get(&url);
        if let Some(headers) = &self.base_headers {
            request = request.with_headers(headers.clone());
        }
        request
    }

    async fn fetch<T: serde::de::DeserializeOwned>(
        &self,
        request: Request,
    ) -> Result<T, ContentProviderRejection> {
        self.request_client
            .fetch_json_with_progress(request, None)
            .await
            .map_err(|err| ContentProviderRejection::Request(Arc::new(err)))
    }

    pub(crate) async fn search(
        &self,
        params: &ProjectSearchParams,
    ) -> Result<ProjectSearchResponse, ContentProviderRejection> {
        let query = serde_qs::to_string(params).map_err(invalid_request)?;
        let request = self
            .prepare_request("search", Some(query))
            .with_retries(Retries::Brief);
        self.fetch(request).await
    }

    /// The categories of every project type.
    ///
    /// Strict: the answer is cached for long, and a category of a shape not expected would be
    /// missing from the filters all that time.
    pub(crate) async fn get_categories(
        &self,
    ) -> Result<Vec<CategoryResponse>, ContentProviderRejection> {
        let request = self
            .prepare_request("tag/category", None)
            .with_retries(Retries::Brief);
        self.fetch(request).await
    }

    pub(crate) async fn get_project(
        &self,
        id: &str,
        retries: Retries,
    ) -> Result<ProjectResponse, ContentProviderRejection> {
        let path = format!("project/{id}");
        let request = self.prepare_request(&path, None).with_retries(retries);
        self.fetch(request).await
    }

    /// The projects of `ids` (ids or slugs) in one request, in no particular order. An id
    /// Modrinth does not know is left out, and so is an entry of a shape not expected.
    pub(crate) async fn get_projects_metadata(
        &self,
        ids: &[String],
    ) -> Result<Vec<ProjectMetadataResponse>, ContentProviderRejection> {
        let request = self.prepare_request("projects", Some(ids_query(ids)?));
        let entries: Vec<Lenient<ProjectMetadataResponse>> = self.fetch(request).await?;
        Ok(entries.into_iter().filter_map(Lenient::parsed).collect())
    }

    /// The members of the teams of `ids` in one request, one list per team, in no particular
    /// order. A team Modrinth does not know is left out.
    ///
    /// Strict: a member of a shape not expected fails the request, since an owner missing from
    /// the answer would leave a project without author.
    pub(crate) async fn get_teams(
        &self,
        ids: &[String],
    ) -> Result<Vec<Vec<TeamMemberResponse>>, ContentProviderRejection> {
        let request = self.prepare_request_at(&self.v3_base_url, "teams", Some(ids_query(ids)?));
        self.fetch(request).await
    }

    /// The organizations of `ids` in one request, in no particular order. An organization
    /// Modrinth does not know is left out. Strict as [`Self::get_teams`] is.
    pub(crate) async fn get_organizations(
        &self,
        ids: &[String],
    ) -> Result<Vec<OrganizationResponse>, ContentProviderRejection> {
        let request =
            self.prepare_request_at(&self.v3_base_url, "organizations", Some(ids_query(ids)?));
        self.fetch(request).await
    }

    /// The versions of `ids` in one request, in no particular order. An id Modrinth does not
    /// know is left out, and so is an entry of a shape not expected.
    pub(crate) async fn get_versions_metadata(
        &self,
        ids: &[String],
    ) -> Result<Vec<VersionMetadataResponse>, ContentProviderRejection> {
        let request = self.prepare_request("versions", Some(ids_query(ids)?));
        let entries: Vec<Lenient<VersionMetadataResponse>> = self.fetch(request).await?;
        Ok(entries.into_iter().filter_map(Lenient::parsed).collect())
    }

    /// What the versions of `ids` depend on, as [`Self::get_versions_metadata`] otherwise, but
    /// given up on soon: a question on screen waits for it, and no install does.
    pub(crate) async fn get_versions_dependencies(
        &self,
        ids: &[String],
    ) -> Result<Vec<VersionDependenciesResponse>, ContentProviderRejection> {
        let request = self
            .prepare_request("versions", Some(ids_query(ids)?))
            .with_retries(Retries::Brief);
        let entries: Vec<Lenient<VersionDependenciesResponse>> = self.fetch(request).await?;
        Ok(entries.into_iter().filter_map(Lenient::parsed).collect())
    }

    /// The versions the files with these sha1 digests are of, by the digest, in one request: they
    /// go in its body, which has no limit such as a URL has. A digest Modrinth does not know is
    /// left out, and so is an entry of a shape not expected.
    pub(crate) async fn get_versions_of_files(
        &self,
        sha1s: &[&str],
    ) -> Result<HashMap<String, FileVersionResponse>, ContentProviderRejection> {
        let body = VersionFilesRequest {
            hashes: sha1s,
            algorithm: HashAlgorithm::Sha1.name(),
        };
        let body = serde_json::to_vec(&body).map_err(invalid_request)?;
        let mut request = self.prepare_request("version_files", None).with_body(body);
        request.method = Method::Post;
        request
            .headers
            .get_or_insert_default()
            .insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));

        let entries: HashMap<String, Lenient<FileVersionResponse>> = self.fetch(request).await?;
        Ok(entries
            .into_iter()
            .filter_map(|(sha1, version)| Some((sha1, version.parsed()?)))
            .collect())
    }

    pub(crate) async fn get_project_version(
        &self,
        id: &str,
        retries: Retries,
    ) -> Result<ProjectVersionResponse, ContentProviderRejection> {
        let path = format!("version/{id}");
        let request = self.prepare_request(&path, None).with_retries(retries);
        self.fetch(request).await
    }

    pub(crate) async fn get_project_versions(
        &self,
        id: &str,
        params: &ProjectVersionsRequest,
        retries: Retries,
    ) -> Result<Vec<ProjectVersionResponse>, ContentProviderRejection> {
        let query = serde_qs::to_string(params).map_err(invalid_request)?;
        let path = format!("project/{id}/version");
        let request = self
            .prepare_request(&path, Some(query))
            .with_retries(retries);
        self.fetch(request).await
    }
}

fn invalid_request(
    err: impl std::error::Error + Send + Sync + 'static,
) -> ContentProviderRejection {
    ContentProviderRejection::InvalidRequest(Arc::new(err))
}

/// The `ids=[...]` query of the routes that take many ids at once.
fn ids_query(ids: &[String]) -> Result<String, ContentProviderRejection> {
    let ids = serde_json::to_string(ids).map_err(invalid_request)?;
    Ok(url::form_urlencoded::Serializer::new(String::new())
        .append_pair("ids", &ids)
        .finish())
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::Ordering;

    use tokio::time::{Duration, Instant};

    use super::*;
    use crate::features::instance::infra::content_providers::modrinth::api_client::SearchIndex;
    use crate::shared::{
        fetch::ApiSemaphore,
        request_client::{
            RequestError,
            infra::{ReqwestClient, offline_client, retry_middleware, tests::NoopProgress},
        },
    };

    #[tokio::test(start_paused = true)]
    async fn should_give_up_a_search_soon_and_a_download_late_when_offline() {
        let (client, attempts) = offline_client();
        let client = Arc::new(ReqwestClient::for_metadata(
            Arc::new(NoopProgress),
            client,
            Arc::new(ApiSemaphore::default()),
        ));
        let api = ModrinthApiClient::new(
            "http://localhost".to_owned(),
            "http://localhost".to_owned(),
            None,
            client.clone(),
        );
        let params = ProjectSearchParams {
            index: SearchIndex::Relevance,
            offset: 0,
            limit: 1,
            facets: Vec::new(),
            query: None,
        };

        let started = Instant::now();
        assert!(api.search(&params).await.is_err());

        assert_eq!(attempts.swap(0, Ordering::Relaxed), 3);
        assert!(started.elapsed() > Duration::from_secs(4));
        assert!(started.elapsed() < Duration::from_secs(6));

        let dir = tempfile::tempdir().unwrap();
        let started = Instant::now();
        let download = client
            .download_to_file(
                Request::get("http://localhost/file"),
                &dir.path().join("file"),
                1,
                None,
            )
            .await;

        assert!(download.is_err());
        assert_eq!(attempts.load(Ordering::Relaxed), 6);
        assert!(started.elapsed() >= Duration::from_secs(30));

        // A network that says nothing: the connection is taken and never answered.
        let silent = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", silent.local_addr().unwrap());
        let client = ReqwestClient::for_metadata(
            Arc::new(NoopProgress),
            Arc::new(
                reqwest_middleware::ClientBuilder::new(reqwest::Client::new())
                    .with(retry_middleware())
                    .build(),
            ),
            Arc::new(ApiSemaphore::default()),
        );

        let started = Instant::now();
        // The outer limit makes a request that is never given up fail the test, not hang it.
        let answer = tokio::time::timeout(
            Duration::from_secs(60),
            client.fetch_bytes(Request::get(url).with_retries(Retries::Brief)),
        )
        .await
        .expect("the brief request was not given up");

        assert!(
            matches!(answer, Err(RequestError::Unanswered { .. })),
            "{answer:?}"
        );
        assert_eq!(started.elapsed().as_secs(), 10);
    }
}

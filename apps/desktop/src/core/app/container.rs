use std::collections::HashMap;
use std::sync::Arc;

use aether_core::core::app::{
    AetherContainer, AetherContainerParams, MinecraftParams, PluginParams, StorageParams,
};
use aether_core::features::auth::infra::SqliteCredentialsStorage;
use aether_core::features::events::ProgressServiceImpl;
use aether_core::features::events::SharedEventEmitter;
use aether_core::features::events::infra::InMemoryProgressBarStorage;
use aether_core::features::events::{CacheEvent, EventEmitterExt, PluginEvent};
use aether_core::features::file_watcher::infra::NotifyFileWatcher;
use aether_core::features::instance;
use aether_core::features::instance::infra::{
    CONTENT_METADATA_NAMESPACES, EventEmittingInstanceStorage, FsContentFileService,
    FsContentIconCache, FsInstanceFileService, FsPackCopyService, InstanceEventHandler,
    InstanceWatcherServiceImpl, LegacyInstanceScanner, MODRINTH_CATEGORIES_NAMESPACE,
    ModrinthContentProvider, MrpackCacheCleaner, SqliteDeliveredFileStorage,
    SqliteInstanceGroupStorage, SqliteInstanceStorage, SqlitePackStorage,
    SqlitePinnedInstanceStorage, UniversalContentMetadataCache, icon_redirect_policy, mrpack_dir,
};
use aether_core::features::instance::{
    ContentIconHousekeeping, ContentProvider, Importer, PluginId, Updater,
};
use aether_core::features::java::infra::{
    AzulJreProvider, FsJavaInstallationService, MemoryJavaInstallationTracker, SqliteJavaStorage,
};
use aether_core::features::minecraft::infra::{
    AssetsService, CachedMetadataStorage, ClientService, ForgeProcessor, LibrariesService,
    LoggingService, MinecraftDownloadResolver, MinecraftDownloadService, ModrinthMetadataStorage,
    minecraft_metadata_namespaces,
};
use aether_core::features::plugins::infra::{
    ExtismPluginLoader, FsPluginSettingsStorage, FsPluginSourceStorage, FsPluginStorage,
    FsPluginVerificationStorage, GithubProvider, PluginInfrastructureListener,
    SqlitePluginConsentStorage, SqlitePluginInstallStorage, SqliteWritableFolderStorage,
    ZipPluginExtractor,
};
use aether_core::features::plugins::{
    LoadConfigType, PluginLoader, PluginLoaderRegistry, PluginProvider, PluginProviderFactory,
    PluginRegistry,
};
use aether_core::features::process::infra::{
    InMemoryProcessStorage, OsProcessProbe, SqliteProcessRecordStorage,
};
use aether_core::features::settings::CacheKind;
use aether_core::features::settings::LocationInfo;
use aether_core::features::settings::Settings;
use aether_core::features::settings::SettingsStorage;
use aether_core::features::settings::infra::{
    SqliteDefaultInstanceSettingsStorage, SqliteSettingsStorage,
};
use aether_core::shared::cache::AssetsStorage;
use aether_core::shared::cache::infra::{FileCache, FsAssetsStorage, SqliteCache};
use aether_core::shared::capability::CapabilityRegistry;
use aether_core::shared::capability::infra::MemoryCapabilityRegistry;
use aether_core::shared::fetch::{ApiSemaphore, FetchSemaphore};
use aether_core::shared::housekeeping::{CacheCleaner, Housekeeping, spawn_housekeeping};
use aether_core::shared::limits::{ContentInstallLimits, PluginSandboxLimits};
use aether_core::shared::request_client::infra::{
    ReqwestClient, retry_middleware, with_default_timeouts,
};
use log::info;
use reqwest_middleware::ClientWithMiddleware;
use sqlx::SqlitePool;

use super::busy_events::spawn_busy_events;
use super::java_events::spawn_java_events;
use super::ordered_events::ordered_sink;

type PBarStorage = InMemoryProgressBarStorage;
type ProgressServiceType = ProgressServiceImpl<PBarStorage>;

/// Build the complete `AetherContainer` with all concrete dependencies wired up.
///
/// This is the Composition Root for the desktop application. It creates every
/// infrastructure adapter (`SQLite`, filesystem, `HTTP`, etc.) and assembles the
/// full dependency graph before returning an `Arc<AetherContainer>` ready for use.
/// The legacy data is imported before it is called.
#[expect(
    clippy::too_many_lines,
    reason = "the composition root wires every service in one place"
)]
pub async fn build_container(
    location_info: Arc<LocationInfo>,
    event_emitter: SharedEventEmitter,
    pool: SqlitePool,
) -> anyhow::Result<Arc<AetherContainer>> {
    // Before any plan runs: what an install interrupted by a crash left in the temp directory.
    instance::remove_plan_leftovers(&location_info.temp_dir()).await;

    // ── Settings bootstrap ──────────────────────────────────────────
    let settings_storage_sqlite = Arc::new(SqliteSettingsStorage::new(pool.clone()));
    let settings = if let Ok(s) = settings_storage_sqlite.get().await {
        s
    } else {
        let default = Settings::default();
        let _ = settings_storage_sqlite.upsert(default.clone()).await;
        default
    };
    let max_downloads = settings.max_concurrent_downloads().get();
    let fetch_semaphore = Arc::new(FetchSemaphore(tokio::sync::Semaphore::new(max_downloads)));

    // ── Limits ──────────────────────────────────────────────────────
    // The one place to change what an install or a plugin may bring in or use. The plugin
    // archive extractor's own limits are `ZipPluginExtractorConstants`, set where it is built.
    let content_limits = ContentInstallLimits::default();
    let sandbox_limits = PluginSandboxLimits::default();

    // ── HTTP client ─────────────────────────────────────────────────
    // Timeouts and retries are the same for every client; only the redirect policy differs.
    let build_http_client = |builder: reqwest::ClientBuilder| -> Arc<ClientWithMiddleware> {
        let builder = builder
            // A `Referer` set on one redirect hop is carried to the next, even to plain `http`.
            .referer(false)
            .tcp_keepalive(Some(std::time::Duration::from_secs(10)));
        let client = with_default_timeouts(builder)
            .build()
            .expect("Failed to build reqwest client");
        Arc::new(
            reqwest_middleware::ClientBuilder::new(client)
                .with(retry_middleware())
                .build(),
        )
    };
    let reqwest_client = build_http_client(reqwest::Client::builder());
    // Icon URLs may come from a plugin, so no redirect may lead them off the public internet.
    let icon_reqwest_client =
        build_http_client(reqwest::Client::builder().redirect(icon_redirect_policy()));

    // ── Progress & HTTP wrapper ─────────────────────────────────────
    let progress_bar_storage: Arc<PBarStorage> = Arc::new(InMemoryProgressBarStorage::default());
    let progress_service: Arc<ProgressServiceType> = Arc::new(ProgressServiceImpl::new(
        event_emitter.clone(),
        progress_bar_storage.clone(),
    ));
    // Two clients over the shared connection pool, each with its own queue, so that a long line of
    // file downloads never holds a metadata request back; see `ApiSemaphore`. A service that
    // does both takes both.
    let download_client: Arc<ReqwestClient<ProgressServiceType>> =
        Arc::new(ReqwestClient::for_downloads(
            progress_service.clone(),
            reqwest_client.clone(),
            fetch_semaphore.clone(),
        ));
    let metadata_client: Arc<ReqwestClient<ProgressServiceType>> =
        Arc::new(ReqwestClient::for_metadata(
            progress_service.clone(),
            reqwest_client.clone(),
            Arc::new(ApiSemaphore::default()),
        ));

    // ── Storage implementations ─────────────────────────────────────
    let credentials_storage: Arc<dyn aether_core::features::auth::CredentialsStorage> =
        Arc::new(SqliteCredentialsStorage::new(pool.clone()));

    let settings_storage: Arc<dyn aether_core::features::settings::SettingsStorage> =
        settings_storage_sqlite.clone();
    let default_instance_settings_storage: Arc<
        dyn aether_core::features::settings::DefaultInstanceSettingsStorage,
    > = Arc::new(SqliteDefaultInstanceSettingsStorage::new(pool.clone()));

    let process_storage: Arc<dyn aether_core::features::process::ProcessStorage> =
        Arc::new(InMemoryProcessStorage::default());

    let instance_storage: Arc<dyn aether_core::features::instance::InstanceStorage> =
        Arc::new(EventEmittingInstanceStorage::new(
            event_emitter.clone(),
            SqliteInstanceStorage::new(pool.clone()),
        ));
    let pack_storage: Arc<dyn aether_core::features::instance::PackStorage> =
        Arc::new(SqlitePackStorage::new(pool.clone()));
    let content_metadata_cache: Arc<dyn aether_core::features::instance::ContentMetadataCache> =
        Arc::new(UniversalContentMetadataCache::new(SqliteCache::new(
            pool.clone(),
        )));
    let icon_client: Arc<ReqwestClient<ProgressServiceType>> =
        Arc::new(ReqwestClient::for_downloads(
            progress_service.clone(),
            icon_reqwest_client,
            fetch_semaphore.clone(),
        ));
    let fs_content_icon_cache = Arc::new(FsContentIconCache::new(
        icon_client,
        &location_info.assets_cache_dir(),
    ));
    let content_icon_cache: Arc<dyn aether_core::features::instance::ContentIconCache> =
        fs_content_icon_cache.clone();
    // Only these namespaces are what the app fetches again; a new namespace is not wiped by the
    // clear button until it is listed here.
    let sqlite_cache = Arc::new(
        SqliteCache::new(pool.clone()).with_clearable_namespaces(
            CONTENT_METADATA_NAMESPACES
                .into_iter()
                .chain(minecraft_metadata_namespaces())
                .chain([MODRINTH_CATEGORIES_NAMESPACE]),
        ),
    );
    // In the background, as they read whole folders and tables. Their thresholds are their own.
    let housekeeping: Vec<Arc<dyn Housekeeping>> = vec![
        sqlite_cache.clone(),
        Arc::new(ContentIconHousekeeping::new(
            instance_storage.clone(),
            pack_storage.clone(),
            content_metadata_cache.clone(),
            content_icon_cache.clone(),
        )),
    ];
    let on_housekeeping_removed: Arc<dyn Fn() + Send + Sync> = {
        let event_emitter = event_emitter.clone();
        Arc::new(move || {
            let event_emitter = event_emitter.clone();
            tokio::spawn(async move { event_emitter.emit_safe(CacheEvent::Changed).await });
        })
    };
    spawn_housekeeping(housekeeping, &on_housekeeping_removed);
    // What the user may empty by hand: everything the app can fetch again.
    let cache_cleaners: Vec<(CacheKind, Arc<dyn CacheCleaner>)> = vec![
        (CacheKind::Metadata, sqlite_cache),
        (CacheKind::Icons, fs_content_icon_cache),
        (
            CacheKind::ModpackArchives,
            Arc::new(MrpackCacheCleaner::new(mrpack_dir(
                &location_info.cache_dir(),
            ))),
        ),
    ];
    let content_file_service: Arc<dyn aether_core::features::instance::ContentFileService> =
        Arc::new(FsContentFileService::new(location_info.clone()));
    let fs_instance_file_service = Arc::new(FsInstanceFileService::new(
        location_info.clone(),
        sandbox_limits.max_instance_file_bytes,
    ));
    // Nothing is being removed yet, so whatever an earlier run left in the trash can go.
    fs_instance_file_service.sweep_removed().await;
    let instance_file_service: Arc<dyn aether_core::features::instance::InstanceFileService> =
        fs_instance_file_service;

    let java_storage: Arc<dyn aether_core::features::java::JavaStorage> =
        Arc::new(SqliteJavaStorage::new(pool.clone()));
    let java_installation_service: Arc<dyn aether_core::features::java::JavaInstallationService> =
        Arc::new(FsJavaInstallationService);
    let java_installation_tracker: Arc<dyn aether_core::features::java::JavaInstallationTracker> =
        Arc::new(MemoryJavaInstallationTracker::default());
    let jre_provider: Arc<dyn aether_core::features::java::JreProvider> =
        Arc::new(AzulJreProvider::new(
            progress_service.clone(),
            metadata_client.clone(),
            download_client.clone(),
        ));

    let metadata_storage: Arc<dyn aether_core::features::minecraft::MetadataStorage> =
        Arc::new(CachedMetadataStorage::new(
            SqliteCache::new(pool.clone()),
            ModrinthMetadataStorage::new(metadata_client.clone()),
        ));

    // ── Minecraft download chain ────────────────────────────────────
    let minecraft_cache = Arc::new(FileCache::new(MinecraftDownloadResolver::new(
        location_info.clone(),
    )));

    let client_svc = ClientService::new(download_client.clone(), minecraft_cache.clone());
    let assets_svc = AssetsService::new(
        metadata_client.clone(),
        download_client.clone(),
        location_info.clone(),
        minecraft_cache.clone(),
    );
    let libraries_svc = LibrariesService::new(download_client.clone(), location_info.clone());
    let logging_svc = LoggingService::new(download_client.clone(), location_info.clone());
    let minecraft_downloader: Arc<dyn aether_core::features::minecraft::MinecraftDownloader> =
        Arc::new(MinecraftDownloadService::new(
            client_svc,
            assets_svc,
            libraries_svc,
            logging_svc,
            metadata_client.clone(),
            progress_service.clone(),
            minecraft_cache.clone(),
        ));
    let forge_processor: Arc<dyn aether_core::features::minecraft::ModLoaderProcessor> = Arc::new(
        ForgeProcessor::new(progress_service.clone(), location_info.clone()),
    );

    // ── Plugin infrastructure ───────────────────────────────────────
    let command_approver: Arc<dyn aether_core::features::plugins::CommandApprover> = Arc::new(
        aether_core::features::plugins::PendingCommandApprovals::new(event_emitter.clone()),
    );
    let plugin_registry = Arc::new(
        PluginRegistry::new(event_emitter.clone()).with_command_approver(command_approver.clone()),
    );
    let plugin_verification_storage: Arc<
        dyn aether_core::features::plugins::PluginVerificationStorage,
    > = Arc::new(FsPluginVerificationStorage::new(location_info.clone()));
    let extism_loader = Arc::new(ExtismPluginLoader::new(
        location_info.clone(),
        plugin_verification_storage.clone(),
        sandbox_limits,
    ));
    let plugin_loader_registry = Arc::new(PluginLoaderRegistry::new(HashMap::from([(
        LoadConfigType::Extism,
        extism_loader.clone() as Arc<dyn PluginLoader>,
    )])));
    let plugin_storage: Arc<dyn aether_core::features::plugins::PluginStorage> =
        Arc::new(FsPluginStorage::new(
            location_info.clone(),
            plugin_verification_storage.clone(),
            None,
        ));
    let plugin_source_storage: Arc<dyn aether_core::features::plugins::PluginSourceStorage> =
        Arc::new(FsPluginSourceStorage::new(location_info.clone()));
    let plugin_settings_storage = Arc::new(FsPluginSettingsStorage::new(location_info.clone()));
    let plugin_provider_factory =
        Arc::new(PluginProviderFactory::new(vec![
            Box::new(GithubProvider::new(reqwest_client.clone())) as Box<dyn PluginProvider>,
        ]));
    let plugin_extractor: Arc<dyn aether_core::features::plugins::PluginExtractor> =
        Arc::new(ZipPluginExtractor::default());

    // ── Instance watcher ────────────────────────────────────────────
    let instance_watcher_service: Arc<dyn aether_core::features::instance::InstanceWatcherService> = {
        let event_handler = Arc::new(InstanceEventHandler::new(
            event_emitter.clone(),
            &location_info,
        ));
        let watcher = NotifyFileWatcher::new(event_handler)
            .map_err(|e| anyhow::anyhow!("File watcher: {e}"))?;
        Arc::new(InstanceWatcherServiceImpl::new(
            Arc::new(watcher),
            location_info.clone(),
        ))
    };

    // ── Capability registries ───────────────────────────────────────
    let importers_registry: Arc<dyn CapabilityRegistry<Arc<dyn Importer>>> =
        Arc::new(MemoryCapabilityRegistry::new("importer"));
    let updaters_registry: Arc<dyn CapabilityRegistry<Arc<dyn Updater>>> =
        Arc::new(MemoryCapabilityRegistry::new("updater"));
    let content_provider_registry: Arc<dyn CapabilityRegistry<Arc<dyn ContentProvider>>> =
        Arc::new(MemoryCapabilityRegistry::new("content_provider"));

    // ── Assets storage ──────────────────────────────────────────────
    let file_cache_assets = Arc::new(FileCache::new(
        aether_core::shared::cache::infra::AssetsResolver::new(location_info.clone()),
    ));
    let assets_storage: Arc<dyn AssetsStorage> = Arc::new(FsAssetsStorage::new(file_cache_assets));

    // The previous run may have died mid-install; do it before the UI can list instances.
    match aether_core::features::instance::reset_stuck_install_stages(instance_storage.as_ref())
        .await
    {
        Ok(0) => {}
        Ok(reset) => log::info!("Reset {reset} instance(s) left mid-install"),
        Err(err) => log::warn!("Failed to reset stuck install stages: {err}"),
    }

    // ── Assemble container ──────────────────────────────────────────
    let container = AetherContainer::new(AetherContainerParams {
        storage: StorageParams {
            credentials_storage,
            settings_storage,
            default_instance_settings_storage,
            process_storage,
            process_record_storage: Arc::new(SqliteProcessRecordStorage::new(pool.clone())),
            instance_storage: instance_storage.clone(),
            broken_instances: Arc::new(SqliteInstanceStorage::new(pool.clone())),
            pinned_instance_storage: Arc::new(SqlitePinnedInstanceStorage::new(pool.clone())),
            instance_group_storage: Arc::new(SqliteInstanceGroupStorage::new(pool.clone())),
            legacy_instances: Arc::new(LegacyInstanceScanner::new(location_info.clone())),
            pack_storage,
            delivered_file_storage: Arc::new(SqliteDeliveredFileStorage::new(pool.clone())),
            content_file_service,
            pack_copy_service: Arc::new(FsPackCopyService::new(location_info.clone())),
            content_metadata_cache,
            content_icon_cache,
            instance_file_service,
            java_storage,
            java_installation_service,
            java_installation_tracker: java_installation_tracker.clone(),
            jre_provider,
            metadata_storage,
            assets_storage,
            cache_cleaners,
        },
        minecraft: MinecraftParams {
            minecraft_downloader,
            mod_loader_processor: forge_processor,
        },
        plugins: PluginParams {
            registry: plugin_registry.clone(),
            loader_registry: plugin_loader_registry,
            storage: plugin_storage,
            source_storage: plugin_source_storage,
            verification_storage: plugin_verification_storage,
            settings_on_disk: plugin_settings_storage.clone(),
            settings_editor: plugin_settings_storage,
            consent_storage: Arc::new(SqlitePluginConsentStorage::new(pool.clone())),
            install_storage: Arc::new(SqlitePluginInstallStorage::new(pool.clone())),
            writable_folder_storage: Arc::new(SqliteWritableFolderStorage::new(pool.clone())),
            provider_factory: plugin_provider_factory,
            extractor: plugin_extractor,
            command_approver,
        },
        event_emitter: event_emitter.clone(),
        progress_bar_storage,
        progress_service: progress_service
            as Arc<dyn aether_core::features::events::ProgressService>,
        location_info: location_info.clone(),
        process_probe: Arc::new(OsProcessProbe::new()),
        fetch_semaphore,
        request_client: download_client.clone(),
        instance_watcher_service: instance_watcher_service.clone(),
        importers_registry: importers_registry.clone(),
        updaters_registry: updaters_registry.clone(),
        content_provider_registry: content_provider_registry.clone(),
        content_limits,
        sandbox_limits,
    });

    // ── Post-construction wiring ────────────────────────────────────
    extism_loader.set_container(&container);
    spawn_busy_events(&container.activity_gate(), event_emitter.clone());
    spawn_java_events(&java_installation_tracker, event_emitter.clone());

    instance_watcher_service
        .watch_instances()
        .await
        .map_err(|e| anyhow::anyhow!("Instance watcher: {e}"))?;

    // Register ModrinthContentProvider
    {
        let provider = Arc::new(ModrinthContentProvider::new(
            location_info.clone(),
            None,
            metadata_client.clone(),
            download_client.clone(),
            SqliteCache::new(pool.clone()),
            content_limits.max_mrpack_bytes,
        ));
        let meta = provider.metadata();
        let _ = content_provider_registry
            .add(
                PluginId::from_static(ModrinthContentProvider::ID),
                meta.id.clone(),
                provider,
            )
            .await;
    }

    // Set up plugin infrastructure listener
    let plugin_infra_listener = Arc::new(PluginInfrastructureListener::new(
        plugin_registry,
        importers_registry,
        updaters_registry,
        content_provider_registry,
        location_info.clone(),
    ));
    event_emitter.on::<PluginEvent, _>(ordered_sink({
        let listener = plugin_infra_listener.clone();
        move |event| {
            let listener = listener.clone();
            async move { listener.on_plugin_event(event).await }
        }
    }));

    info!("AetherContainer initialized via Composition Root");
    Ok(container)
}

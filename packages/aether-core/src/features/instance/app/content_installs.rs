use std::{
    collections::HashMap,
    sync::{Arc, Mutex, MutexGuard, PoisonError},
};

use async_trait::async_trait;
use uuid::Uuid;

use crate::features::{
    events::{ContentInstallEvent, EventEmitterExt, SharedEventEmitter},
    instance::{
        ContentId, ContentInstall, ContentInstallOutcome, ContentInstallParams,
        InstallContentUseCasePort, InstanceError, InstanceId, ProviderId,
    },
};

/// The content installs in progress, so that a page opened in their middle learns of them and the
/// same install is not run twice.
#[derive(Default)]
pub struct ContentInstalls {
    installs: Mutex<HashMap<Uuid, ContentInstall>>,
}

/// A content install, in the registry until dropped.
#[must_use = "the install is out of the registry as soon as this is dropped"]
pub struct RegisteredContentInstall {
    registry: Arc<ContentInstalls>,
    pub install: ContentInstall,
}

impl ContentInstalls {
    fn installs(&self) -> MutexGuard<'_, HashMap<Uuid, ContentInstall>> {
        self.installs.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Registers an install. `None` when the same content of the same provider is being installed
    /// into the same place already.
    pub fn register(
        self: &Arc<Self>,
        provider_id: ProviderId,
        content_id: ContentId,
        instance_id: Option<InstanceId>,
    ) -> Option<RegisteredContentInstall> {
        let mut installs = self.installs();
        let duplicate = installs.values().any(|other| {
            other.instance_id == instance_id
                && other.provider_id == provider_id
                && other.content_id == content_id
        });
        if duplicate {
            return None;
        }

        let install = ContentInstall {
            install_id: Uuid::new_v4(),
            provider_id,
            content_id,
            instance_id,
        };
        installs.insert(install.install_id, install.clone());
        Some(RegisteredContentInstall {
            registry: Arc::clone(self),
            install,
        })
    }

    /// The installs in progress.
    pub fn list(&self) -> Vec<ContentInstall> {
        self.installs().values().cloned().collect()
    }
}

impl Drop for RegisteredContentInstall {
    fn drop(&mut self) {
        self.registry.installs().remove(&self.install.install_id);
    }
}

/// Keeps an install in the registry while it runs, and tells of its start and its end.
pub struct TrackedContentInstall {
    inner: Arc<dyn InstallContentUseCasePort>,
    installs: Arc<ContentInstalls>,
    event_emitter: SharedEventEmitter,
}

impl TrackedContentInstall {
    pub fn new(
        inner: Arc<dyn InstallContentUseCasePort>,
        installs: Arc<ContentInstalls>,
        event_emitter: SharedEventEmitter,
    ) -> Self {
        Self {
            inner,
            installs,
            event_emitter,
        }
    }
}

#[async_trait]
impl InstallContentUseCasePort for TrackedContentInstall {
    async fn execute(
        &self,
        install_params: ContentInstallParams,
    ) -> Result<ContentInstallOutcome, InstanceError> {
        let (base, target) = match &install_params {
            ContentInstallParams::Atomic(p) => (&p.base, Some(p.instance_id.clone())),
            ContentInstallParams::Modpack(p) => (&p.base, None),
        };
        let Some(registered) =
            self.installs
                .register(base.provider_id.clone(), base.content_id.clone(), target)
        else {
            return Err(InstanceError::ContentAlreadyInstalling {
                content_id: base.content_id.to_string(),
            });
        };

        let install = registered.install.clone();
        self.event_emitter
            .emit_safe(ContentInstallEvent::Started(install.clone()))
            .await;

        let result = self.inner.execute(install_params).await;

        // Before the end is told: a page that asks for the list on that must not find it.
        drop(registered);
        let outcome = result.as_ref().cloned().unwrap_or_default();
        self.event_emitter
            .emit_safe(ContentInstallEvent::Finished {
                install,
                missing_dependencies: outcome.missing_dependencies,
                disabled_dependencies: outcome.disabled_dependencies,
            })
            .await;

        result
    }
}

#[cfg(test)]
mod tests {
    use tokio::sync::{Semaphore, mpsc};

    use super::*;
    use crate::features::{
        events::{Event, EventEmitter, EventError},
        instance::{
            AtomicInstallParams, BaseContentParams, ContentDependency, ContentDependencyStatus,
            ContentType,
        },
        minecraft::GameVersion,
    };

    /// Each call tells `started` it has begun, then waits for a permit of `release`.
    struct Waiting {
        started: mpsc::UnboundedSender<()>,
        release: Semaphore,
        fail: bool,
    }

    #[async_trait]
    impl InstallContentUseCasePort for Waiting {
        async fn execute(
            &self,
            _: ContentInstallParams,
        ) -> Result<ContentInstallOutcome, InstanceError> {
            self.started.send(()).unwrap();
            self.release.acquire().await.unwrap().forget();
            if self.fail {
                Err(InstanceError::Cancelled)
            } else {
                Ok(ContentInstallOutcome {
                    missing_dependencies: vec![library(ContentDependencyStatus::Missing)],
                    disabled_dependencies: vec![library(ContentDependencyStatus::Disabled)],
                    ..ContentInstallOutcome::default()
                })
            }
        }
    }

    /// What every install that does not fail tells of.
    fn library(status: ContentDependencyStatus) -> ContentDependency {
        ContentDependency {
            content_id: Some(ContentId::try_from("library").unwrap()),
            version_id: None,
            file_name: None,
            content_path: None,
            status,
        }
    }

    /// Records every event with what the registry held when it was emitted.
    struct Recording {
        installs: Arc<ContentInstalls>,
        events: Mutex<Vec<(ContentInstallEvent, Vec<ContentInstall>)>>,
    }

    #[async_trait]
    impl EventEmitter<Event> for Recording {
        async fn emit(&self, event: Event) -> Result<(), EventError> {
            let event = ContentInstallEvent::try_from(event).unwrap();
            self.events
                .lock()
                .unwrap()
                .push((event, self.installs.list()));
            Ok(())
        }

        fn listen(&self, _handler: Box<dyn Fn(Event) + Send + Sync + 'static>) {}
    }

    struct Fixture {
        installs: Arc<ContentInstalls>,
        inner: Arc<Waiting>,
        emitter: Arc<Recording>,
        started: mpsc::UnboundedReceiver<()>,
    }

    impl Fixture {
        fn new(fail: bool) -> Self {
            let installs = Arc::new(ContentInstalls::default());
            let (started_tx, started) = mpsc::unbounded_channel();
            Self {
                inner: Arc::new(Waiting {
                    started: started_tx,
                    release: Semaphore::new(0),
                    fail,
                }),
                emitter: Arc::new(Recording {
                    installs: installs.clone(),
                    events: Mutex::default(),
                }),
                installs,
                started,
            }
        }

        fn use_case(&self) -> TrackedContentInstall {
            TrackedContentInstall::new(
                self.inner.clone(),
                self.installs.clone(),
                self.emitter.clone(),
            )
        }

        fn spawn(
            &self,
            instance: &str,
        ) -> tokio::task::JoinHandle<Result<ContentInstallOutcome, InstanceError>> {
            let use_case = self.use_case();
            let params = params(instance);
            tokio::spawn(async move { use_case.execute(params).await })
        }

        fn events(&self) -> Vec<(ContentInstallEvent, Vec<ContentInstall>)> {
            self.emitter.events.lock().unwrap().clone()
        }
    }

    fn params(instance: &str) -> ContentInstallParams {
        ContentInstallParams::Atomic(AtomicInstallParams {
            base: BaseContentParams {
                content_id: ContentId::try_from("sodium").unwrap(),
                content_version: None,
                provider_id: ProviderId::from_parts("plugin", "provider").unwrap(),
            },
            instance_id: InstanceId::try_from(instance).unwrap(),
            game_version: GameVersion::from_static("1.21.1"),
            loader: None,
            content_type: ContentType::Mod,
            content_name: None,
            skip_dependencies: false,
        })
    }

    #[tokio::test]
    async fn should_run_one_of_two_identical_installs_when_called_at_once() {
        let mut fixture = Fixture::new(false);

        let first = fixture.spawn("one");
        fixture.started.recv().await.unwrap();
        let second = fixture.use_case().execute(params("one")).await;

        assert!(matches!(
            second,
            Err(InstanceError::ContentAlreadyInstalling { content_id }) if content_id == "sodium"
        ));
        assert!(fixture.started.try_recv().is_err());
        assert_eq!(fixture.events().len(), 1);

        fixture.inner.release.add_permits(1);
        first.await.unwrap().unwrap();
        assert_eq!(fixture.events().len(), 2);
    }

    #[tokio::test]
    async fn should_allow_the_same_content_when_it_goes_into_another_instance() {
        let mut fixture = Fixture::new(false);

        let first = fixture.spawn("one");
        let second = fixture.spawn("two");
        fixture.started.recv().await.unwrap();
        fixture.started.recv().await.unwrap();
        assert_eq!(fixture.installs.list().len(), 2);

        fixture.inner.release.add_permits(2);
        first.await.unwrap().unwrap();
        second.await.unwrap().unwrap();
    }

    #[tokio::test]
    async fn should_drop_the_entry_when_the_install_fails() {
        let mut fixture = Fixture::new(true);

        let task = fixture.spawn("one");
        fixture.started.recv().await.unwrap();
        assert_eq!(fixture.installs.list().len(), 1);

        fixture.inner.release.add_permits(1);
        assert!(task.await.unwrap().is_err());
        assert!(fixture.installs.list().is_empty());
    }

    #[tokio::test]
    async fn should_drop_the_entry_when_the_future_is_dropped() {
        let mut fixture = Fixture::new(false);

        let task = fixture.spawn("one");
        fixture.started.recv().await.unwrap();
        assert_eq!(fixture.installs.list().len(), 1);

        task.abort();
        assert!(task.await.unwrap_err().is_cancelled());
        assert!(fixture.installs.list().is_empty());
    }

    #[tokio::test]
    async fn should_have_no_entry_when_the_end_is_told() {
        let fixture = Fixture::new(false);
        fixture.inner.release.add_permits(1);

        fixture.use_case().execute(params("one")).await.unwrap();

        let events = fixture.events();
        let [
            (ContentInstallEvent::Started(started), at_start),
            (
                ContentInstallEvent::Finished {
                    install: finished,
                    missing_dependencies,
                    disabled_dependencies,
                },
                at_end,
            ),
        ] = events.as_slice()
        else {
            panic!("expected a start and an end, got {events:?}");
        };
        assert_eq!(at_start, std::slice::from_ref(started));
        assert_eq!(finished, started);
        assert_eq!(
            missing_dependencies.as_slice(),
            [library(ContentDependencyStatus::Missing)]
        );
        assert_eq!(
            disabled_dependencies.as_slice(),
            [library(ContentDependencyStatus::Disabled)]
        );
        assert!(at_end.is_empty());
    }
}

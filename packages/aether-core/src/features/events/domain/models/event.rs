use crate::features::events::{
    CacheEvent, ContentInstallEvent, GameLogEvent, InstanceEvent, JavaEvent, PackGameWaitingEvent,
    PackOptionalFilesEvent, PackUpdateFailedEvent, PluginEvent, ProcessEvent, ProgressEvent,
    WarningEvent,
};

// Progress events are throttled and short-lived, so their size is not worth a box on every match.
#[derive(Debug, Clone)]
pub enum Event {
    Instance(InstanceEvent),
    Process(ProcessEvent),
    Progress(ProgressEvent),
    Plugin(PluginEvent),
    Warning(WarningEvent),
    Cache(CacheEvent),
    GameLog(GameLogEvent),
    Java(JavaEvent),
    ContentInstall(ContentInstallEvent),
    PackGameWaiting(PackGameWaitingEvent),
    PackUpdateFailed(PackUpdateFailedEvent),
    PackOptionalFiles(PackOptionalFilesEvent),
}

impl From<PackOptionalFilesEvent> for Event {
    fn from(value: PackOptionalFilesEvent) -> Self {
        Self::PackOptionalFiles(value)
    }
}

impl From<PackUpdateFailedEvent> for Event {
    fn from(value: PackUpdateFailedEvent) -> Self {
        Self::PackUpdateFailed(value)
    }
}

impl From<PackGameWaitingEvent> for Event {
    fn from(value: PackGameWaitingEvent) -> Self {
        Self::PackGameWaiting(value)
    }
}

impl From<ContentInstallEvent> for Event {
    fn from(value: ContentInstallEvent) -> Self {
        Self::ContentInstall(value)
    }
}

impl TryFrom<Event> for ContentInstallEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::ContentInstall(p) => Ok(p),
            _ => Err(()),
        }
    }
}

impl From<JavaEvent> for Event {
    fn from(value: JavaEvent) -> Self {
        Self::Java(value)
    }
}

impl TryFrom<Event> for JavaEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::Java(p) => Ok(p),
            _ => Err(()),
        }
    }
}

impl From<CacheEvent> for Event {
    fn from(value: CacheEvent) -> Self {
        Self::Cache(value)
    }
}

impl TryFrom<Event> for CacheEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::Cache(p) => Ok(p),
            _ => Err(()),
        }
    }
}

impl From<InstanceEvent> for Event {
    fn from(value: InstanceEvent) -> Self {
        Self::Instance(value)
    }
}

impl TryFrom<Event> for InstanceEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::Instance(p) => Ok(p),
            _ => Err(()),
        }
    }
}

impl From<PluginEvent> for Event {
    fn from(value: PluginEvent) -> Self {
        Self::Plugin(value)
    }
}

impl TryFrom<Event> for PluginEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::Plugin(p) => Ok(p),
            _ => Err(()),
        }
    }
}

impl From<ProcessEvent> for Event {
    fn from(value: ProcessEvent) -> Self {
        Self::Process(value)
    }
}

impl TryFrom<Event> for ProcessEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::Process(p) => Ok(p),
            _ => Err(()),
        }
    }
}

impl From<WarningEvent> for Event {
    fn from(value: WarningEvent) -> Self {
        Self::Warning(value)
    }
}

impl TryFrom<Event> for WarningEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::Warning(p) => Ok(p),
            _ => Err(()),
        }
    }
}

impl From<ProgressEvent> for Event {
    fn from(value: ProgressEvent) -> Self {
        Self::Progress(value)
    }
}

impl TryFrom<Event> for ProgressEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::Progress(p) => Ok(p),
            _ => Err(()),
        }
    }
}

impl From<GameLogEvent> for Event {
    fn from(value: GameLogEvent) -> Self {
        Self::GameLog(value)
    }
}

impl TryFrom<Event> for GameLogEvent {
    type Error = ();

    fn try_from(value: Event) -> Result<Self, Self::Error> {
        match value {
            Event::GameLog(p) => Ok(p),
            _ => Err(()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::events::{
        InstanceEventType, ProcessEventType, ProgressEventType, ProgressStatus,
    };
    use crate::features::instance::InstanceId;
    use uuid::Uuid;

    fn make_instance_event() -> InstanceEvent {
        InstanceEvent {
            event: InstanceEventType::Created,
            instance_id: InstanceId::try_from("test-id").unwrap(),
        }
    }

    fn make_plugin_event() -> PluginEvent {
        PluginEvent::Edit {
            plugin_id: crate::shared::capability::PluginId::from_static("test-plugin"),
        }
    }

    fn make_process_event() -> ProcessEvent {
        ProcessEvent {
            instance_id: InstanceId::try_from("test-id").unwrap(),
            process_id: Uuid::new_v4(),
            event: ProcessEventType::Launched,
            message: "started".into(),
            exit_code: None,
            crashed: false,
            adopted: false,
        }
    }

    fn make_progress_event() -> ProgressEvent {
        ProgressEvent {
            progress_bar_id: Uuid::new_v4(),
            fraction: Some(0.5),
            event: ProgressEventType::PackFileDownload {
                instance_path: "/path".into(),
                pack_name: "pack".into(),
                icon: None,
                pack_version: "1.0".into(),
            },
            stage: crate::features::events::ProgressStage::Downloading,
            status: ProgressStatus::Running,
            parent_id: None,
            mirror_of: None,
            bytes_done: None,
            bytes_total: None,
            speed: None,
            cancel: None,
        }
    }

    fn make_warning_event() -> WarningEvent {
        WarningEvent::InstanceIconNotImported {
            cause: std::sync::Arc::new(crate::shared::cache::AssetError::NotAnImage),
        }
    }

    #[test]
    fn should_roundtrip_instance_event_when_converted_through_event() {
        let original = make_instance_event();
        let event: Event = original.clone().into();
        let recovered: InstanceEvent = event.try_into().unwrap();
        assert_eq!(recovered.instance_id, original.instance_id);
    }

    #[test]
    fn should_roundtrip_plugin_event_when_converted_through_event() {
        let original = make_plugin_event();
        let event: Event = original.clone().into();
        let recovered: PluginEvent = event.try_into().unwrap();
        assert!(matches!(recovered, PluginEvent::Edit { .. }));
    }

    #[test]
    fn should_roundtrip_process_event_when_converted_through_event() {
        let original = make_process_event();
        let event: Event = original.clone().into();
        let recovered: ProcessEvent = event.try_into().unwrap();
        assert_eq!(recovered.instance_id, original.instance_id);
    }

    #[test]
    fn should_roundtrip_progress_event_when_converted_through_event() {
        let original = make_progress_event();
        let event: Event = original.clone().into();
        let recovered: ProgressEvent = event.try_into().unwrap();
        assert_eq!(recovered.fraction, original.fraction);
    }

    #[test]
    fn should_roundtrip_warning_event_when_converted_through_event() {
        let original = make_warning_event();
        let event: Event = original.clone().into();
        let recovered: WarningEvent = event.try_into().unwrap();
        let (
            WarningEvent::InstanceIconNotImported { cause: recovered },
            WarningEvent::InstanceIconNotImported { cause: original },
        ) = (recovered, original)
        else {
            panic!("the warning changed its kind");
        };
        assert!(std::sync::Arc::ptr_eq(&recovered, &original));
    }

    #[test]
    fn should_fail_to_convert_event_when_it_is_another_variant() {
        let event: Event = make_instance_event().into();
        assert!(PluginEvent::try_from(event).is_err());
    }
}

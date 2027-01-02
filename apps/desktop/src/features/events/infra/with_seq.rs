use crate::features::{
    events::infra::{CacheEventDto, ProgressEventDto, WarningEventDto},
    game_log::infra::GameLogEventDto,
    instance::infra::{
        ContentInstallEventDto, InstanceEventDto, PackGameWaitingEventDto,
        PackOptionalFilesEventDto, PackUpdateFailedEventDto,
    },
    java::JavaEventDto,
    plugins::infra::PluginEventDto,
    process::infra::ProcessEventDto,
};

/// An event DTO that carries its place in the order the backend sent events
/// ([`TauriEventEmitter`](super::TauriEventEmitter)).
pub trait WithSeq: Sized {
    fn with_seq(self, seq: u32) -> Self;
}

macro_rules! impl_with_seq {
    ($($dto:ty),+) => {
        $(impl WithSeq for $dto {
            fn with_seq(mut self, seq: u32) -> Self {
                self.seq = seq;
                self
            }
        })+
    };
}

impl_with_seq!(
    CacheEventDto,
    ContentInstallEventDto,
    GameLogEventDto,
    InstanceEventDto,
    JavaEventDto,
    PackGameWaitingEventDto,
    PackOptionalFilesEventDto,
    PackUpdateFailedEventDto,
    PluginEventDto,
    ProcessEventDto,
    ProgressEventDto,
    WarningEventDto
);

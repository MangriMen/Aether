use std::sync::Arc;

use aether_core::features::events::{EventEmitterExt, JavaEvent, SharedEventEmitter};
use aether_core::features::java::JavaInstallationTracker;

/// Tells the UI whenever a Java install starts or ends, so it does not have to ask.
///
/// The task holds only the watch, not the tracker, so it ends when the tracker is dropped.
pub fn spawn_java_events(
    tracker: &Arc<dyn JavaInstallationTracker>,
    event_emitter: SharedEventEmitter,
) {
    let mut changes = tracker.watch_changes();
    tokio::spawn(async move {
        while changes.changed().await.is_ok() {
            event_emitter
                .emit_safe(JavaEvent::InstallationsChanged)
                .await;
        }
    });
}

#[cfg(test)]
mod tests {
    use aether_core::features::events::Event;
    use aether_core::features::java::infra::MemoryJavaInstallationTracker;
    use tokio::sync::mpsc;

    use super::super::test_support::{ChannelEmitter, next_event};
    use super::*;

    async fn expect_change(receiver: &mut mpsc::UnboundedReceiver<Event>) {
        let event = next_event(receiver).await;
        assert!(
            matches!(event, Event::Java(JavaEvent::InstallationsChanged)),
            "unexpected event: {event:?}"
        );
    }

    #[tokio::test]
    async fn should_emit_when_an_install_starts_and_ends() {
        let (sender, mut receiver) = mpsc::unbounded_channel();
        let tracker: Arc<dyn JavaInstallationTracker> =
            Arc::new(MemoryJavaInstallationTracker::default());
        spawn_java_events(&tracker, Arc::new(ChannelEmitter(sender)));

        let guard = tracker.lock(21).await;
        expect_change(&mut receiver).await;

        drop(guard);
        expect_change(&mut receiver).await;
    }
}

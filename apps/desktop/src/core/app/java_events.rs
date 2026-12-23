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
    use std::time::Duration;

    use aether_core::features::events::{Event, EventEmitter, EventError};
    use aether_core::features::java::infra::MemoryJavaInstallationTracker;
    use tokio::sync::mpsc;

    use super::*;

    struct ChannelEmitter(mpsc::UnboundedSender<Event>);

    #[async_trait::async_trait]
    impl EventEmitter<Event> for ChannelEmitter {
        async fn emit(&self, event: Event) -> Result<(), EventError> {
            let _ = self.0.send(event);
            Ok(())
        }

        fn listen(&self, _handler: Box<dyn Fn(Event) + Send + Sync + 'static>) {}
    }

    async fn expect_change(receiver: &mut mpsc::UnboundedReceiver<Event>) {
        let event = tokio::time::timeout(Duration::from_secs(5), receiver.recv())
            .await
            .expect("an event arrives")
            .expect("the emitter lives");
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

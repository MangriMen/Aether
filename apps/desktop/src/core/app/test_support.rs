use std::time::Duration;

use aether_core::features::events::{Event, EventEmitter, EventError};
use tokio::sync::mpsc;

/// Hands every event to the test.
pub struct ChannelEmitter(pub mpsc::UnboundedSender<Event>);

#[async_trait::async_trait]
impl EventEmitter<Event> for ChannelEmitter {
    async fn emit(&self, event: Event) -> Result<(), EventError> {
        let _ = self.0.send(event);
        Ok(())
    }

    fn listen(&self, _handler: Box<dyn Fn(Event) + Send + Sync + 'static>) {}
}

pub async fn next_event(receiver: &mut mpsc::UnboundedReceiver<Event>) -> Event {
    tokio::time::timeout(Duration::from_secs(5), receiver.recv())
        .await
        .expect("an event arrives")
        .expect("the emitter lives")
}

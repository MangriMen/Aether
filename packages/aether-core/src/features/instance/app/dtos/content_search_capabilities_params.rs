use crate::features::instance::{ContentType, ProviderId};

#[derive(Debug, Clone)]
pub struct ContentSearchCapabilitiesParams {
    pub provider_id: ProviderId,
    pub content_type: ContentType,
}

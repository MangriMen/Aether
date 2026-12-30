use crate::{
    features::minecraft::MinecraftDomainError,
    shared::{io::domain::IoError, request_client::RequestError},
};

impl From<IoError> for MinecraftDomainError {
    fn from(value: IoError) -> Self {
        MinecraftDomainError::StorageFailure(value)
    }
}

impl From<RequestError> for MinecraftDomainError {
    fn from(value: RequestError) -> Self {
        if value.is_server_unavailable() {
            return Self::Network(value);
        }
        Self::StorageFailure(IoError::from(std::io::Error::new(
            std::io::ErrorKind::NetworkUnreachable,
            value,
        )))
    }
}

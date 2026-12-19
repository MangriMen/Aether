mod sqlite_java_storage;

pub use sqlite_java_storage::SqliteJavaStorage;

impl From<sqlx::Error> for crate::features::java::JavaDomainError {
    fn from(err: sqlx::Error) -> Self {
        Self::Storage(err.into())
    }
}

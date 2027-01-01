mod sql_instance;
mod sql_pack_info;
mod sqlite_delivered_file_storage;
mod sqlite_instance_group_storage;
mod sqlite_instance_storage;
mod sqlite_pack_storage;
mod sqlite_pinned_instance_storage;

pub use sqlite_delivered_file_storage::SqliteDeliveredFileStorage;
pub use sqlite_instance_group_storage::SqliteInstanceGroupStorage;
pub use sqlite_instance_storage::SqliteInstanceStorage;
pub use sqlite_pack_storage::SqlitePackStorage;
pub use sqlite_pinned_instance_storage::SqlitePinnedInstanceStorage;

impl From<sqlx::Error> for crate::features::instance::StorageError {
    fn from(err: sqlx::Error) -> Self {
        Self::Database(err.into())
    }
}

#[cfg(test)]
mod tests {
    use crate::features::instance::{InstanceError, StorageError};

    #[test]
    fn should_keep_a_database_failure_as_its_category() {
        let err = InstanceError::storage(sqlx::Error::RowNotFound);

        assert!(matches!(
            err,
            InstanceError::Storage(StorageError::Database(_))
        ));
    }
}

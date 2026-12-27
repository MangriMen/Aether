//! Changing the files of an instance, and their copies, so that a failure can undo it.

use std::path::{Path, PathBuf};

use crate::features::instance::{
    ContentFileService, InstanceError, InstanceId, PackCopy, PackCopyService, app::install_path,
    domain::ContentPath,
};

/// One change made to the files of an instance, by the exact path on disk (`.disabled`
/// included).
enum FileChange {
    /// A file was put where there was none.
    Created { install_path: String },
    /// What was at the path was moved to `backup` before being written over or removed.
    MovedAside {
        install_path: String,
        backup: PathBuf,
    },
    /// A copy was put where there was none.
    CopyStored { copy: PackCopy },
    /// The copy that was there was moved to `backup`.
    CopyTakenAside {
        copy: PackCopy,
        backup: PathBuf,
        disabled: bool,
    },
}

impl FileChange {
    /// What undoing the change is, for the log: a file moved aside names its backup together
    /// with the path it goes back to, so that the only copy of it can be matched with its place
    /// by hand when putting it back failed.
    fn restore_description(&self) -> String {
        match self {
            Self::Created { install_path } => {
                format!("take out the new \"{install_path}\"")
            }
            Self::MovedAside {
                install_path,
                backup,
            } => format!(
                "put \"{install_path}\" back from its backup \"{}\"",
                backup.display()
            ),
            Self::CopyStored { copy } => {
                format!("take out the new copy of \"{}\"", copy.path)
            }
            Self::CopyTakenAside { copy, backup, .. } => format!(
                "put the copy of \"{}\" back from its backup \"{}\"",
                copy.path,
                backup.display()
            ),
        }
    }
}

/// The changes [`InstanceFiles`] made, for it to undo.
pub(super) struct FileChanges {
    /// Where the files moved aside wait. Kept when they could not all be put back.
    pub(super) backup_dir: PathBuf,
    /// In the order made; undone in reverse, so a path changed twice ends up as it first was.
    made: Vec<FileChange>,
}

impl FileChanges {
    /// `backup_dir` is the caller's to create before the first change, and to remove.
    pub(super) const fn new(backup_dir: PathBuf) -> Self {
        Self {
            backup_dir,
            made: Vec::new(),
        }
    }

    /// Where the next file moved aside goes.
    fn next_backup(&self) -> PathBuf {
        self.backup_dir.join(self.made.len().to_string())
    }
}

/// The files of one instance and their copies, every change to which is noted in a
/// [`FileChanges`].
pub(super) struct InstanceFiles<'a> {
    pub(super) instance_id: &'a InstanceId,
    pub(super) content_file_service: &'a dyn ContentFileService,
    pub(super) pack_copies: &'a dyn PackCopyService,
}

impl InstanceFiles<'_> {
    /// Move what is at `install_path` aside before it is written over or removed. `false` —
    /// nothing was there.
    pub(super) async fn move_aside(
        &self,
        install_path: &str,
        changes: &mut FileChanges,
    ) -> Result<bool, InstanceError> {
        let backup = changes.next_backup();
        self.move_aside_to(install_path, backup, changes).await
    }

    /// [`Self::move_aside`] to a place of the caller's choice, which may outlive the run.
    async fn move_aside_to(
        &self,
        install_path: &str,
        backup: PathBuf,
        changes: &mut FileChanges,
    ) -> Result<bool, InstanceError> {
        let moved = self
            .content_file_service
            .move_content_file_out(self.instance_id, install_path, &backup)
            .await?;
        if moved {
            changes.made.push(FileChange::MovedAside {
                install_path: install_path.to_owned(),
                backup,
            });
        }
        Ok(moved)
    }

    /// Whether a file is at the disabled name of `path`.
    pub(super) async fn has_disabled_file(
        &self,
        path: &ContentPath,
    ) -> Result<bool, InstanceError> {
        let disabled_path = ContentPath::parse(&install_path(path, true))?;
        Ok(self
            .content_file_service
            .locate_content_file(self.instance_id, &disabled_path)
            .await?
            .is_some_and(|located| !located.disabled))
    }

    /// Move a staged file to `install_path`, what was there moved aside first.
    pub(super) async fn put_file(
        &self,
        install_path: &str,
        staged: &Path,
        changes: &mut FileChanges,
    ) -> Result<(), InstanceError> {
        let replaced = self.move_aside(install_path, changes).await?;
        self.content_file_service
            .install_content_file(self.instance_id, install_path, staged)
            .await?;
        if !replaced {
            changes.made.push(FileChange::Created {
                install_path: install_path.to_owned(),
            });
        }
        Ok(())
    }

    /// Keep the file at `from` as the copy, over the one that is there.
    pub(super) async fn store_copy(
        &self,
        copy: PackCopy,
        from: &Path,
        disabled: bool,
        changes: &mut FileChanges,
    ) -> Result<(), InstanceError> {
        self.take_copy_aside(&copy, changes).await?;
        self.pack_copies
            .store_copy(self.instance_id, &copy, from, disabled)
            .await?;
        changes.made.push(FileChange::CopyStored { copy });
        Ok(())
    }

    /// Move the file of the copy's path, `disabled` or not, out of the instance to be the copy,
    /// over the one that is there. It is the backup [`Self::undo`] puts back too, so that a run
    /// killed halfway leaves it under its name.
    pub(super) async fn move_to_copy(
        &self,
        copy: &PackCopy,
        disabled: bool,
        changes: &mut FileChanges,
    ) -> Result<(), InstanceError> {
        self.take_copy_aside(copy, changes).await?;
        let place = self
            .pack_copies
            .prepare_place(self.instance_id, copy, disabled)
            .await?;
        self.move_aside_to(&install_path(&copy.path, disabled), place, changes)
            .await
            .map(drop)
    }

    /// Move the copy to the backups, and tell where it is there. `None` — there is no such copy.
    pub(super) async fn take_copy_aside(
        &self,
        copy: &PackCopy,
        changes: &mut FileChanges,
    ) -> Result<Option<PathBuf>, InstanceError> {
        let backup = changes.next_backup();
        let Some(disabled) = self
            .pack_copies
            .take_copy_out(self.instance_id, copy, &backup)
            .await?
        else {
            return Ok(None);
        };
        changes.made.push(FileChange::CopyTakenAside {
            copy: copy.clone(),
            backup: backup.clone(),
            disabled,
        });
        Ok(Some(backup))
    }

    /// Put the files and the copies back as they were. Goes on past a step that fails, telling
    /// `failed` what it was: what could not be put back stays in the backups.
    pub(super) async fn undo(
        &self,
        changes: &FileChanges,
        failed: impl Fn(&str, &InstanceError) + Send + Sync,
    ) {
        for (index, change) in changes.made.iter().enumerate().rev() {
            let taken_out = changes.backup_dir.join(format!("created-{index}"));
            let restored = match change {
                // Moved out rather than removed: a removal falls back to the `.disabled`
                // variant, which may be the user's file.
                FileChange::Created { install_path } => self
                    .content_file_service
                    .move_content_file_out(self.instance_id, install_path, &taken_out)
                    .await
                    .map(drop),
                FileChange::MovedAside {
                    install_path,
                    backup,
                } => {
                    self.content_file_service
                        .install_content_file(self.instance_id, install_path, backup)
                        .await
                }
                FileChange::CopyStored { copy } => self
                    .pack_copies
                    .take_copy_out(self.instance_id, copy, &taken_out)
                    .await
                    .map(drop),
                // Not over a copy that is there: it is the user's file, moved there by the run
                // and not moved back, the only one of its kind.
                FileChange::CopyTakenAside {
                    copy,
                    backup,
                    disabled,
                } => {
                    self.pack_copies
                        .restore_copy(self.instance_id, copy, backup, *disabled)
                        .await
                }
            };
            if let Err(err) = restored {
                failed(&change.restore_description(), &err);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn should_name_the_backup_and_the_path_when_describing_a_file_moved_aside() {
        let change = FileChange::MovedAside {
            install_path: "mods/a.jar".into(),
            backup: PathBuf::from("temp")
                .join("install-plan-1-backup")
                .join("3"),
        };

        let description = change.restore_description();

        assert!(description.contains("\"mods/a.jar\""), "{description}");
        assert!(
            description.contains(
                &PathBuf::from("temp")
                    .join("install-plan-1-backup")
                    .join("3")
                    .display()
                    .to_string()
            ),
            "{description}"
        );
    }

    #[test]
    fn should_name_only_the_path_when_describing_a_created_file() {
        let change = FileChange::Created {
            install_path: "mods/b.jar".into(),
        };

        assert_eq!(
            change.restore_description(),
            "take out the new \"mods/b.jar\""
        );
    }
}

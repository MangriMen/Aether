//! Delivering a pack without losing what the user changed in its files.
//!
//! The files a pack ships besides its content (configs, `options.txt`, scripts) are edited by the
//! user, and by the game on its own. What the pack put at their paths is remembered
//! ([`DeliveredFileStorage`](crate::features::instance::DeliveredFileStorage)), so each file is
//! compared three ways: what the pack delivered, what is on disk, what the pack brings now
//! ([`decide`]). The version that does not end up in the instance is kept as a [`PackCopy`].
//!
//! Only a run that delivers the pack of the instance does this: any other plan says nothing of
//! the pack's files, and must not touch what is remembered of them.

use std::{
    collections::{HashMap, HashSet, hash_map::Entry},
    path::Path,
};

use super::{
    FileToWrite, InstallPlanExecutor, Undo,
    dropped_files::DroppedOutcome,
    installed_state::{
        enabled_path, in_content_folder, install_path, is_installed_by, override_key,
    },
    sha1_of,
};
use crate::{
    features::instance::{
        ContentPath, InstanceError, InstanceId, KnownPackFile, PackCopy, PackCopySide, PackFile,
        PackFileDelivery, PendingPack, PlanOrigin,
    },
    shared::hash::FileHash,
};

/// The folder of the worlds in an instance.
const WORLDS_FOLDER_NAME: &str = "saves";

/// The files that are the user's own as soon as the game has run: the settings of the game and
/// the list of servers. Without a known version of the pack's they are not taken for untouched.
pub(super) const PERSONAL_FILES: [&str; 2] = ["options.txt", "servers.dat"];

/// What to do with the pack's file for a path.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Decision {
    /// Put it in: there is no file, or one the user has not changed.
    Write,
    /// The file is there already.
    AlreadyThere,
    /// Keep the user's file. `offer`: the pack has something else to say than it had, so its
    /// version is kept for the user to choose.
    Keep { offer: bool },
    /// Put it in, and keep the user's file for them to choose: whether it is an edited one is
    /// not known.
    Replace,
}

/// Decide by what the pack put at the path before (`known`), the file `on_disk` and the pack's
/// `new` one. `reinstall` — the user asked for the version that is installed already, which they
/// do to get the pack's files back: those they changed are offered all.
fn decide(
    known: Option<&KnownPackFile>,
    on_disk: Option<&FileHash>,
    new: &FileHash,
    is_personal: bool,
    reinstall: bool,
) -> Decision {
    let Some(on_disk) = on_disk else {
        return Decision::Write;
    };
    if on_disk == new {
        return Decision::AlreadyThere;
    }
    if known.is_some_and(|known| known.holds(on_disk)) {
        return Decision::Write;
    }

    match known {
        // With a pending file the copy, if there is one, may be of that one.
        Some(KnownPackFile {
            delivered: Some(delivered),
            pending,
            ..
        }) => Decision::Keep {
            offer: delivered != new || reinstall || !pending.is_empty(),
        },
        _ if is_personal => Decision::Keep { offer: true },
        _ => Decision::Replace,
    }
}

/// Whether the file is one the user may edit: any but the content itself, an archive in a content
/// folder, which is replaced as a whole.
pub(super) fn is_editable(path: &ContentPath) -> bool {
    let is_archive = Path::new(&override_key(path))
        .extension()
        .is_some_and(|extension| {
            extension.eq_ignore_ascii_case("jar") || extension.eq_ignore_ascii_case("zip")
        });
    !(is_archive && in_content_folder(path))
}

/// The key of the folder of the world a file is in, for one that is in a world.
fn world_of(path_key: &str) -> Option<&str> {
    if !is_in_saves(path_key) {
        return None;
    }
    let (folder, rest) = path_key.split_once('/')?;
    let (world, _) = rest.split_once('/')?;
    Some(&path_key[..=folder.len() + world.len()])
}

pub(super) fn is_in_saves(path_key: &str) -> bool {
    path_key
        .split_once('/')
        .is_some_and(|(folder, _)| folder.eq_ignore_ascii_case(WORLDS_FOLDER_NAME))
}

fn is_in_one_of(worlds: &HashSet<String>, path_key: &str) -> bool {
    world_of(path_key).is_some_and(|world| worlds.contains(world))
}

/// Whether there is a file in `dir`, however deep. A run that was rolled back leaves the empty
/// folders of the world it was putting in, which are no world. What cannot be read counts as one.
fn holds_a_file(dir: &Path) -> bool {
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(err) => return err.kind() != std::io::ErrorKind::NotFound,
    };
    entries.into_iter().any(|entry| match entry {
        Ok(entry) => {
            !entry.file_type().is_ok_and(|kind| kind.is_dir()) || holds_a_file(&entry.path())
        }
        Err(_) => true,
    })
}

/// What a run knows of the editable files of the pack it delivers.
pub(super) struct Delivery {
    pub(super) known: HashMap<String, KnownPackFile>,
    /// The worlds that were there before the run. Not one file of them is touched: of the files
    /// of two worlds no world comes out.
    kept_worlds: HashSet<String>,
    is_reinstall: bool,
    /// The files delivered, but for those of the kept worlds.
    files: Vec<PackFileDelivery>,
    /// The paths where the user's file was kept: a copy of the pack's there still stands.
    kept: HashSet<String>,
    /// How many files the run kept as a copy, the user's or the pack's.
    pub(super) copies_kept: usize,
}

impl InstallPlanExecutor {
    /// Remember the editable ones of the `brought` files of `pack`, before anything is recorded
    /// or written: `records` are those from before the run.
    ///
    /// A pack installed before its files were remembered is known by its record, for a file that
    /// has one.
    pub(super) async fn begin_delivery(
        &self,
        instance_id: &InstanceId,
        pack: &PendingPack,
        origin: &PlanOrigin,
        records: &HashMap<ContentPath, PackFile>,
        brought: &[(&ContentPath, &FileHash)],
        undo: &mut Undo,
    ) -> Result<Delivery, InstanceError> {
        let mut known = self.delivered_files.known_files(instance_id).await?;
        let mut bases = HashMap::new();
        for (path, record) in records {
            if !is_editable(path) || !is_installed_by(record, origin) {
                continue;
            }
            // With anything remembered the record tells less: an interrupted run may have
            // written it for a file it did not get to.
            if let Entry::Vacant(unknown) = known.entry(override_key(path)) {
                bases.insert(unknown.key().clone(), record.hash.clone());
                unknown.insert(KnownPackFile {
                    delivered: Some(record.hash.clone()),
                    pending: Vec::new(),
                    dropped: false,
                });
            }
        }

        let mut files: Vec<PackFileDelivery> = brought
            .iter()
            .filter(|(path, _)| is_editable(path))
            .map(|(path, sha1)| {
                let path_key = override_key(path);
                PackFileDelivery {
                    base: bases.get(&path_key).cloned(),
                    path_key,
                    sha1: (*sha1).clone(),
                }
            })
            .collect();

        let kept_worlds = self.worlds_to_keep(instance_id, &known, &files).await;
        files.retain(|file| !is_in_one_of(&kept_worlds, &file.path_key));

        let is_reinstall = match &pack.version {
            Some(version) => self
                .instance_storage
                .get(instance_id)
                .await?
                .pack_info
                .is_some_and(|pack_info| pack_info.version_id == version.as_str()),
            None => false,
        };

        // Those of the files the pack dropped too: their records are removed before the files are
        // settled, and a run cut short, or a file it cannot take out, must not be forgotten.
        let brought_keys: HashSet<&str> = files.iter().map(|file| file.path_key.as_str()).collect();
        let dropped_bases = bases
            .iter()
            .filter(|(path_key, _)| !brought_keys.contains(path_key.as_str()))
            .map(|(path_key, base)| PackFileDelivery {
                path_key: path_key.clone(),
                sha1: base.clone(),
                base: Some(base.clone()),
            });
        let remembered: Vec<PackFileDelivery> =
            files.iter().cloned().chain(dropped_bases).collect();
        self.delivered_files
            .begin_delivery(instance_id, &remembered)
            .await?;
        // One known before may be in the instance since an interrupted run.
        undo.pending_files = files
            .iter()
            .filter(|file| {
                !known
                    .get(&file.path_key)
                    .is_some_and(|known| known.holds(&file.sha1))
            })
            .cloned()
            .collect();

        Ok(Delivery {
            known,
            kept_worlds,
            is_reinstall,
            files,
            kept: HashSet::new(),
            copies_kept: 0,
        })
    }

    /// Forget the worlds deliveries were cut short in, for an instance with no pack pending: the
    /// user did without the rest of that pack, or got another version, and plays them by now.
    pub(super) async fn forget_unfinished_worlds(
        &self,
        instance_id: &InstanceId,
    ) -> Result<(), InstanceError> {
        let unfinished: Vec<PackFileDelivery> = self
            .delivered_files
            .known_files(instance_id)
            .await?
            .into_iter()
            .filter(|(path_key, _)| world_of(path_key).is_some())
            .flat_map(|(path_key, file)| {
                file.pending.into_iter().map(move |sha1| PackFileDelivery {
                    path_key: path_key.clone(),
                    sha1,
                    base: None,
                })
            })
            .collect();
        if unfinished.is_empty() {
            return Ok(());
        }
        self.delivered_files
            .forget_pending(instance_id, &unfinished)
            .await
    }

    /// Of the worlds the pack brings or brought, those the instance has. One that an interrupted
    /// delivery was putting in is not there yet, though its folder may be: it is gone on with. Its
    /// pending files tell so: a run that was rolled back leaves none, and those of a delivery
    /// nobody went on with are forgotten ([`Self::forget_unfinished_worlds`]).
    async fn worlds_to_keep(
        &self,
        instance_id: &InstanceId,
        known: &HashMap<String, KnownPackFile>,
        files: &[PackFileDelivery],
    ) -> HashSet<String> {
        let interrupted: HashSet<&str> = known
            .iter()
            .filter(|(_, file)| !file.pending.is_empty())
            .filter_map(|(path_key, _)| world_of(path_key))
            .collect();
        let worlds: HashSet<&str> = files
            .iter()
            .map(|file| &file.path_key)
            .chain(known.keys())
            .filter_map(|path_key| world_of(path_key))
            .filter(|world| !interrupted.contains(world))
            .collect();

        let instance_dir = self.location_info.instance_dir(instance_id);
        let mut kept = HashSet::new();
        for world in worlds {
            let dir = instance_dir.join(world);
            // One that cannot be looked at is taken as there.
            if tokio::task::spawn_blocking(move || holds_a_file(&dir))
                .await
                .unwrap_or(true)
            {
                tracing::info!("\"{world}\" of \"{instance_id}\" is there already: it is kept");
                kept.insert(world.to_owned());
            }
        }
        kept
    }

    /// Put the pack's `file` in, or keep the user's ([`decide`]). The file on disk is looked at
    /// only now: the user, and a plugin, may write it while the run goes on.
    pub(super) async fn deliver_editable(
        &self,
        instance_id: &InstanceId,
        delivery: &mut Delivery,
        file: &FileToWrite,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        let path_key = override_key(&file.path);
        if is_in_one_of(&delivery.kept_worlds, &path_key) {
            return Ok(());
        }

        let path = enabled_path(&file.path);
        let located = self
            .content_file_service
            .locate_content_file(instance_id, &path)
            .await?;
        let on_disk = match &located {
            Some(located) => Some(sha1_of(&located.path, None).await?),
            None => None,
        };
        let install_path = match &located {
            Some(located) => install_path(&path, located.disabled),
            None => file.install_path.clone(),
        };

        let decision = decide(
            delivery.known.get(&path_key),
            on_disk.as_ref(),
            &file.sha1,
            PERSONAL_FILES.contains(&path_key.as_str()),
            delivery.is_reinstall,
        );
        let files = self.files_of(instance_id);
        match decision {
            Decision::Write => {
                files
                    .put_file(&install_path, &file.staged, &mut undo.files)
                    .await?;
            }
            Decision::AlreadyThere => {}
            Decision::Keep { offer } => {
                tracing::info!("\"{install_path}\" of \"{instance_id}\" was changed: it is kept");
                delivery.kept.insert(path_key);
                if offer {
                    // It goes in as the kept file is now, or else as the pack ships it.
                    let disabled = located
                        .as_ref()
                        .map_or(path != file.path, |located| located.disabled);
                    let copy = PackCopy {
                        side: PackCopySide::Pack,
                        path,
                    };
                    files
                        .store_copy(copy, &file.staged, disabled, &mut undo.files)
                        .await?;
                    delivery.copies_kept += 1;
                }
            }
            Decision::Replace => {
                tracing::info!(
                    "\"{install_path}\" of \"{instance_id}\" may have been changed: it is \
                     replaced, and kept as a copy"
                );
                let disabled = located.is_some_and(|located| located.disabled);
                files
                    .move_to_copy(&users_copy(path), disabled, &mut undo.files)
                    .await?;
                delivery.copies_kept += 1;
                files
                    .put_file(&install_path, &file.staged, &mut undo.files)
                    .await?;
            }
        }
        Ok(())
    }

    /// Take out a file of another plan which the delivery replaces with its content, or one the
    /// pack still names and no longer selects for this instance: one the user changed is kept as a
    /// copy, and one of a world stays. Those whose path the pack no longer names are
    /// [`Self::drop_unshipped`]'s.
    pub(super) async fn remove_dropped_editable(
        &self,
        instance_id: &InstanceId,
        delivery: &mut Delivery,
        path: &ContentPath,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        let path_key = override_key(path);
        // Delivered: the pack ships it disabled now, or enabled, and it was put in where it is.
        let is_delivered = delivery.files.iter().any(|file| file.path_key == path_key);
        if is_delivered
            || is_in_one_of(&delivery.kept_worlds, &path_key)
            || PERSONAL_FILES.contains(&path_key.as_str())
        {
            return Ok(());
        }
        let Some(located) = self
            .content_file_service
            .locate_content_file(instance_id, path)
            .await?
        else {
            return Ok(());
        };
        let install_path = install_path(path, located.disabled);

        let on_disk = sha1_of(&located.path, None).await?;
        let is_untouched = delivery
            .known
            .get(&path_key)
            .is_some_and(|known| known.holds(&on_disk));
        let files = self.files_of(instance_id);
        if is_untouched {
            files.move_aside(&install_path, &mut undo.files).await?;
        } else if located.disabled && enabled_path(path) != *path {
            // `.disabled` twice, by hand: no copy has such a name, so it stays.
        } else {
            // The record of a file the pack ships disabled names it so, a copy never does.
            let copy = users_copy(enabled_path(path));
            let disabled = located.disabled || copy.path != *path;
            files.move_to_copy(&copy, disabled, &mut undo.files).await?;
            delivery.copies_kept += 1;
        }
        Ok(())
    }

    /// Settle a delivery whose files are all in: drop the copies of the pack's files that are no
    /// longer a choice, and remember what was delivered and what became of the `dropped`.
    pub(super) async fn finish_delivery(
        &self,
        instance_id: &InstanceId,
        delivery: &Delivery,
        dropped: &DroppedOutcome,
        undo: &mut Undo,
    ) -> Result<(), InstanceError> {
        for copy in self.pack_copies.list_copies(instance_id).await? {
            if copy.side == PackCopySide::Pack && !delivery.kept.contains(&override_key(&copy.path))
            {
                // It goes with the backups once the run is through.
                self.files_of(instance_id)
                    .take_copy_aside(&copy, &mut undo.files)
                    .await?;
            }
        }
        self.delivered_files
            .finish_delivery(instance_id, &delivery.files, &dropped.files)
            .await?;
        // Only now that nothing can fail: a rollback would need the folders.
        self.remove_folders_emptied_by(instance_id, dropped).await;
        Ok(())
    }
}

const fn users_copy(path: ContentPath) -> PackCopy {
    PackCopy {
        side: PackCopySide::Mine,
        path,
    }
}

#[cfg(test)]
mod tests {
    use rstest::rstest;

    use super::*;
    use crate::shared::hash::HashAlgorithm;

    fn hash(digit: char) -> FileHash {
        FileHash::new(HashAlgorithm::Sha1, digit.to_string().repeat(40)).unwrap()
    }

    fn known(delivered: Option<char>, pending: &[char]) -> KnownPackFile {
        KnownPackFile {
            delivered: delivered.map(hash),
            pending: pending.iter().copied().map(hash).collect(),
            dropped: false,
        }
    }

    // `1`, `2`, `3` are versions of the pack, `a` is the user's edit; the pack brings `2`.
    #[rstest]
    #[case::no_file(known(Some('1'), &[]), None, Decision::Write)]
    #[case::the_new_file(known(None, &[]), Some('2'), Decision::AlreadyThere)]
    #[case::untouched(known(Some('1'), &[]), Some('1'), Decision::Write)]
    #[case::of_an_interrupted_delivery(known(Some('1'), &['3']), Some('3'), Decision::Write)]
    #[case::edited_and_the_pack_changed_it(
        known(Some('1'), &[]), Some('a'), Decision::Keep { offer: true }
    )]
    #[case::edited_and_the_pack_did_not(
        known(Some('2'), &[]), Some('a'), Decision::Keep { offer: false }
    )]
    // The copy that is there may be of `3`.
    #[case::edited_and_an_interrupted_delivery_changed_it(
        known(Some('2'), &['3']), Some('a'), Decision::Keep { offer: true }
    )]
    #[case::not_known(known(None, &[]), Some('a'), Decision::Replace)]
    // Killed before it got to the file: that `2` was on its way tells nothing of what is there.
    #[case::not_known_after_an_interrupted_delivery(
        known(None, &['2']), Some('a'), Decision::Replace
    )]
    fn should_decide_by_the_three_versions_when_updating(
        #[case] known: KnownPackFile,
        #[case] on_disk: Option<char>,
        #[case] expected: Decision,
    ) {
        let on_disk = on_disk.map(hash);

        let decision = decide(Some(&known), on_disk.as_ref(), &hash('2'), false, false);

        assert_eq!(decision, expected);
    }

    #[test]
    fn should_keep_a_personal_file_when_the_packs_is_not_known() {
        let decision = decide(None, Some(&hash('a')), &hash('2'), true, false);

        assert_eq!(decision, Decision::Keep { offer: true });
    }

    #[test]
    fn should_offer_the_packs_file_when_it_is_installed_again() {
        let known = known(Some('2'), &[]);

        let decision = decide(Some(&known), Some(&hash('a')), &hash('2'), false, true);

        assert_eq!(decision, Decision::Keep { offer: true });
    }

    #[rstest]
    #[case("mods/a.jar", false)]
    #[case("mods/a.jar.disabled", false)]
    #[case("shaderpacks/a.zip", false)]
    #[case("shaderpacks/a.zip.txt", true)]
    #[case("mods/sub/a.jar", true)]
    #[case("config/a.zip", true)]
    #[case("options.txt", true)]
    fn should_tell_editable_files_from_content(#[case] path: &str, #[case] expected: bool) {
        assert_eq!(is_editable(&ContentPath::parse(path).unwrap()), expected);
    }

    #[rstest]
    #[case("saves/World/region/r.0.0.mca", Some("saves/World"))]
    #[case("saves/World/level.dat", Some("saves/World"))]
    #[case("saves/readme.txt", None)]
    #[case("config/saves/a/b", None)]
    fn should_name_the_world_of_a_file(#[case] path: &str, #[case] expected: Option<&str>) {
        assert_eq!(world_of(path), expected);
    }
}

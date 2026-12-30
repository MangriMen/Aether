-- Why a file is in the instance: 'requested' by the user, or a 'dependency' the launcher
-- installed along with a mod. NULL where nothing tells: a file recorded before this was kept,
-- found on disk, or brought by a pack.
ALTER TABLE pack_files ADD COLUMN install_reason TEXT;

-- What the pack of an instance put at the paths of the files the user may edit (configs, scripts),
-- so that an update tells an edited file from an untouched one.
--
-- One row per path is `delivered`: the file of the last pack that went in whole. The others are
-- of deliveries that did not finish, whose files may be in the instance.
CREATE TABLE pack_delivered_files (
  instance_id TEXT NOT NULL,
  -- The path as the file system compares it, without `.disabled`.
  path_key TEXT NOT NULL,
  hash TEXT NOT NULL,
  delivered BOOLEAN NOT NULL,
  PRIMARY KEY(instance_id, path_key, hash),
  -- Not `packs`: a pack of nothing but such files has no row there.
  FOREIGN KEY(instance_id) REFERENCES instances(id) ON DELETE CASCADE
);

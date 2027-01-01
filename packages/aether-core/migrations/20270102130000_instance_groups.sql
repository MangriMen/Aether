-- The groups the user sorts instances into. An instance may be in several of them.
-- Removing an instance or a group removes only the membership. A later migration that
-- rebuilds `instances` (DROP) has to keep these rows: the cascade would take them.
CREATE TABLE instance_groups (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  -- The name as names are told apart: trimmed, in lower case. SQLite folds only ASCII.
  name_key TEXT NOT NULL UNIQUE,
  -- Not unique: it would be in the way of a reorder.
  position INTEGER NOT NULL
);

CREATE TABLE instance_group_members (
  group_id TEXT NOT NULL,
  instance_id TEXT NOT NULL,
  PRIMARY KEY(group_id, instance_id),
  FOREIGN KEY(group_id) REFERENCES instance_groups(id) ON DELETE CASCADE,
  FOREIGN KEY(instance_id) REFERENCES instances(id) ON DELETE CASCADE
);

CREATE INDEX idx_instance_group_members_instance ON instance_group_members(instance_id);

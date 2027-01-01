-- The instance the user keeps at the top of the home page: one at most, which `slot` enforces.
-- It goes with the row of its instance. A later migration that rebuilds `instances` with DROP
-- TABLE would delete it by that cascade.
CREATE TABLE pinned_instance (
  slot INTEGER PRIMARY KEY NOT NULL CHECK (slot = 1),
  instance_id TEXT NOT NULL,
  FOREIGN KEY(instance_id) REFERENCES instances(id) ON DELETE CASCADE
);

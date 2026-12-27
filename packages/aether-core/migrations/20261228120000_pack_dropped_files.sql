-- A file the pack of an instance no longer has, which stays as the user changed it: its
-- delivered row remains, so that the file is still known as edited if the pack brings it back.
ALTER TABLE pack_delivered_files ADD COLUMN dropped BOOLEAN NOT NULL DEFAULT 0;

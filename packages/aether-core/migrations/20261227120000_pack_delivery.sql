-- A pack still to be delivered into its instance, and the version it was being delivered in.
ALTER TABLE instance_pack_info ADD COLUMN delivery_pending BOOLEAN NOT NULL DEFAULT 0;
ALTER TABLE instance_pack_info ADD COLUMN pending_version_id TEXT;

-- Whether the pack of an instance that is not installed went in whole was not kept until now, so
-- each of them counts as not delivered.
UPDATE instance_pack_info
SET delivery_pending = 1, pending_version_id = version_id
WHERE instance_id IN (SELECT id FROM instances WHERE trim(install_stage, '"') <> 'installed');

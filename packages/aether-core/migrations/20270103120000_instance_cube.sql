-- The number the cube of the instance is drawn from, 0 to 4294967295. NULL: it is drawn from the
-- id, as for every instance that is older than this column.
ALTER TABLE instances ADD COLUMN cube_seed INTEGER;

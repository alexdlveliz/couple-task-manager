CREATE TABLE bucket_list_revision (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  revision INTEGER NOT NULL
);
INSERT INTO bucket_list_revision VALUES (1, 0);

CREATE TABLE bucket_list_entries (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  category TEXT NOT NULL CHECK (category IN ('viajes', 'comida', 'lugares', 'planes', 'compras')),
  description TEXT,
  budget TEXT,
  links TEXT NOT NULL CHECK (json_valid(links) AND json_type(links) = 'array'),
  created_at TEXT NOT NULL,
  completed_at TEXT
);

-- Keep only retired identifiers so a delayed create cannot restore a deleted idea.
CREATE TABLE bucket_list_retired_ids (id TEXT PRIMARY KEY NOT NULL);

CREATE TRIGGER bucket_list_insert AFTER INSERT ON bucket_list_entries
BEGIN
  UPDATE bucket_list_revision SET revision = revision + 1 WHERE singleton = 1;
END;

CREATE TRIGGER bucket_list_update AFTER UPDATE ON bucket_list_entries
BEGIN
  UPDATE bucket_list_revision SET revision = revision + 1 WHERE singleton = 1;
END;

CREATE TRIGGER bucket_list_delete AFTER DELETE ON bucket_list_entries
BEGIN
  INSERT INTO bucket_list_retired_ids VALUES (OLD.id);
  UPDATE bucket_list_revision SET revision = revision + 1 WHERE singleton = 1;
END;

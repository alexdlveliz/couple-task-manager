CREATE TABLE shopping_revision (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
INSERT INTO shopping_revision (singleton) VALUES (1);

CREATE TABLE shopping_collections (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('list', 'template')),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND name = trim(name)),
  name_version INTEGER NOT NULL DEFAULT 1 CHECK (name_version > 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE INDEX shopping_collections_kind_id ON shopping_collections (kind, id);

CREATE TABLE shopping_items (
  id TEXT PRIMARY KEY NOT NULL,
  collection_id TEXT NOT NULL REFERENCES shopping_collections(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND name = trim(name)),
  quantity TEXT,
  measure TEXT CHECK (measure IS NULL OR measure IN ('Unidades','Gramos','Kilogramos','Libras','Mililitros','Litros','Galones','Otro')),
  custom_measure TEXT,
  note TEXT,
  checked INTEGER CHECK (checked IS NULL OR checked IN (0, 1)),
  detail_version INTEGER NOT NULL DEFAULT 1 CHECK (detail_version > 0),
  CHECK ((measure = 'Otro' AND custom_measure IS NOT NULL AND length(trim(custom_measure)) > 0) OR (measure IS NOT 'Otro' AND custom_measure IS NULL))
);
CREATE INDEX shopping_items_collection_checked ON shopping_items (collection_id, checked);
CREATE TRIGGER shopping_item_kind_insert BEFORE INSERT ON shopping_items
WHEN NOT EXISTS (SELECT 1 FROM shopping_collections WHERE id = NEW.collection_id AND ((kind = 'list' AND NEW.checked IS NOT NULL) OR (kind = 'template' AND NEW.checked IS NULL)))
BEGIN SELECT RAISE(ABORT, 'invalid shopping item kind'); END;
CREATE TRIGGER shopping_item_kind_update BEFORE UPDATE OF collection_id, checked ON shopping_items
WHEN NOT EXISTS (SELECT 1 FROM shopping_collections WHERE id = NEW.collection_id AND ((kind = 'list' AND NEW.checked IS NOT NULL) OR (kind = 'template' AND NEW.checked IS NULL)))
BEGIN SELECT RAISE(ABORT, 'invalid shopping item kind'); END;

CREATE TRIGGER shopping_collection_insert AFTER INSERT ON shopping_collections BEGIN
  UPDATE shopping_revision SET revision = revision + 1 WHERE singleton = 1;
END;
CREATE TRIGGER shopping_collection_rename AFTER UPDATE OF name ON shopping_collections BEGIN
  UPDATE shopping_revision SET revision = revision + 1 WHERE singleton = 1;
END;
CREATE TRIGGER shopping_collection_delete AFTER DELETE ON shopping_collections BEGIN
  UPDATE shopping_revision SET revision = revision + 1 WHERE singleton = 1;
END;
CREATE TRIGGER shopping_item_insert AFTER INSERT ON shopping_items BEGIN
  UPDATE shopping_collections SET version = version + 1 WHERE id = NEW.collection_id;
  UPDATE shopping_revision SET revision = revision + 1 WHERE singleton = 1;
END;
CREATE TRIGGER shopping_item_update AFTER UPDATE ON shopping_items BEGIN
  UPDATE shopping_collections SET version = version + 1 WHERE id = NEW.collection_id;
  UPDATE shopping_revision SET revision = revision + 1 WHERE singleton = 1;
END;
CREATE TRIGGER shopping_item_delete AFTER DELETE ON shopping_items
WHEN EXISTS (SELECT 1 FROM shopping_collections WHERE id = OLD.collection_id)
BEGIN
  UPDATE shopping_collections SET version = version + 1 WHERE id = OLD.collection_id;
  UPDATE shopping_revision SET revision = revision + 1 WHERE singleton = 1;
END;

CREATE TABLE event_series (
  id TEXT PRIMARY KEY NOT NULL,
  creator_uid TEXT NOT NULL REFERENCES partners(uid),
  visibility TEXT NOT NULL CHECK (visibility IN ('shared', 'private')),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT,
  start_local TEXT NOT NULL CHECK (length(start_local) > 0),
  time_zone TEXT NOT NULL CHECK (length(time_zone) > 0),
  start_instant TEXT NOT NULL CHECK (length(start_instant) > 0),
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0 AND duration_ms <= 9007199254740991),
  recurrence TEXT CHECK (recurrence IS NULL OR (json_valid(recurrence) AND json_type(recurrence) = 'object')),
  dst_policy TEXT CHECK (dst_policy IS NULL OR (json_valid(dst_policy) AND json_type(dst_policy) = 'object')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version BETWEEN 1 AND 9007199254740991),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX event_series_creator ON event_series(creator_uid, visibility);

CREATE TRIGGER event_series_enabled_creator BEFORE INSERT ON event_series
WHEN NOT EXISTS (SELECT 1 FROM partners WHERE uid = NEW.creator_uid AND enabled = 1)
BEGIN
  SELECT RAISE(ABORT, 'event creator is not enabled');
END;

CREATE TABLE event_exceptions (
  series_id TEXT NOT NULL REFERENCES event_series(id) ON DELETE CASCADE,
  original_start TEXT NOT NULL CHECK (length(original_start) > 0),
  state TEXT NOT NULL CHECK (state IN ('cancelled', 'override')),
  override_data TEXT CHECK (override_data IS NULL OR (json_valid(override_data) AND json_type(override_data) = 'object')),
  effective_start_instant TEXT,
  PRIMARY KEY (series_id, original_start),
  CHECK ((state = 'cancelled' AND override_data IS NULL AND effective_start_instant IS NULL)
    OR (state = 'override' AND override_data IS NOT NULL AND effective_start_instant IS NOT NULL))
);

CREATE INDEX event_exceptions_effective_start ON event_exceptions(effective_start_instant);

CREATE TABLE event_viewer_revisions (
  partner_uid TEXT PRIMARY KEY NOT NULL REFERENCES partners(uid) ON DELETE CASCADE,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision BETWEEN 0 AND 9007199254740991)
);

-- Update both the old and new audience in the same transaction as the edit.
CREATE TRIGGER event_series_revision_update AFTER UPDATE ON event_series
BEGIN
  INSERT INTO event_viewer_revisions (partner_uid, revision)
    SELECT uid, 1 FROM partners
    WHERE uid = OLD.creator_uid OR OLD.visibility = 'shared' OR NEW.visibility = 'shared'
    ON CONFLICT(partner_uid) DO UPDATE SET revision = revision + 1;
END;

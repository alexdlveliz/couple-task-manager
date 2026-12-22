CREATE TABLE event_reminder_cursors (
  series_id TEXT PRIMARY KEY NOT NULL REFERENCES event_series(id) ON DELETE CASCADE,
  series_version INTEGER NOT NULL,
  projected_until TEXT NOT NULL
);
CREATE INDEX event_reminder_cursors_due ON event_reminder_cursors(projected_until, series_id);

INSERT INTO event_reminder_cursors SELECT id, version, updated_at FROM event_series;
CREATE TRIGGER event_reminder_cursor_insert AFTER INSERT ON event_series BEGIN
  INSERT INTO event_reminder_cursors VALUES (NEW.id, NEW.version, NEW.updated_at);
END;
CREATE TRIGGER event_reminder_cursor_update AFTER UPDATE ON event_series BEGIN
  INSERT INTO event_reminder_cursors VALUES (NEW.id, NEW.version, NEW.updated_at)
  ON CONFLICT(series_id) DO UPDATE SET series_version=NEW.version, projected_until=NEW.updated_at;
END;

CREATE TABLE event_reminder_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  series_id TEXT NOT NULL REFERENCES event_series(id) ON DELETE CASCADE,
  series_version INTEGER NOT NULL,
  original_start TEXT NOT NULL,
  point TEXT NOT NULL CHECK (point IN ('advance', 'start')),
  recipient_uid TEXT NOT NULL REFERENCES partners(uid),
  target_at TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  fanned_out_at TEXT,
  UNIQUE (series_id, series_version, original_start, point, recipient_uid)
);

CREATE INDEX event_reminder_jobs_target ON event_reminder_jobs(fanned_out_at, target_at, id);

CREATE TABLE event_reminder_deliveries (
  job_id TEXT NOT NULL REFERENCES event_reminder_jobs(id) ON DELETE CASCADE,
  registration_id TEXT NOT NULL REFERENCES notification_registrations(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'leased', 'accepted', 'abandoned')),
  next_attempt_at TEXT NOT NULL,
  lease_expires_at TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  accepted_at TEXT,
  last_error TEXT,
  PRIMARY KEY (job_id, registration_id)
);

CREATE INDEX event_reminder_deliveries_due ON event_reminder_deliveries(state, next_attempt_at, lease_expires_at);

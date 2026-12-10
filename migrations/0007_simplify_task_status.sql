-- D1 applies this file atomically. The existing revision checks reject overflow
-- before any task status is converted.
UPDATE board_metadata
SET revision = revision + 1,
    slot_1_revision = slot_1_revision + EXISTS (
      SELECT 1 FROM tasks
      WHERE status IN ('in_progress', 'blocked')
        AND (visibility = 'shared' OR creator_uid = (SELECT uid FROM partners WHERE slot = 1))
    ),
    slot_2_revision = slot_2_revision + EXISTS (
      SELECT 1 FROM tasks
      WHERE status IN ('in_progress', 'blocked')
        AND (visibility = 'shared' OR creator_uid = (SELECT uid FROM partners WHERE slot = 2))
    )
WHERE id = 1 AND EXISTS (
  SELECT 1 FROM tasks WHERE status IN ('in_progress', 'blocked')
);

UPDATE tasks SET status = 'todo' WHERE status IN ('in_progress', 'blocked');

CREATE TRIGGER tasks_status_insert BEFORE INSERT ON tasks
WHEN NEW.status NOT IN ('todo', 'completed')
BEGIN
  SELECT RAISE(ABORT, 'invalid task status');
END;

CREATE TRIGGER tasks_status_update BEFORE UPDATE OF status ON tasks
WHEN NEW.status NOT IN ('todo', 'completed')
BEGIN
  SELECT RAISE(ABORT, 'invalid task status');
END;

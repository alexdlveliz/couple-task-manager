-- Convert existing schedules from their original local calendar to UTC.
-- The original instant determines the one-day weekday and ending-date shift.
DELETE FROM event_exceptions WHERE series_id IN (SELECT id FROM event_series WHERE recurrence IS NOT NULL);
DELETE FROM event_reminder_jobs;
-- One-time events can have an exception through the API; preserve its identity
-- and any moved instant while converting its representation to UTC.
UPDATE event_exceptions
SET original_start = (SELECT rtrim(rtrim(strftime('%Y-%m-%dT%H:%M:%f', start_instant), '0'), '.') FROM event_series WHERE id=series_id),
    override_data = CASE WHEN override_data IS NULL THEN NULL ELSE
      json_set(override_data,
        '$.originalStart', (SELECT rtrim(rtrim(strftime('%Y-%m-%dT%H:%M:%f', start_instant), '0'), '.') FROM event_series WHERE id=series_id),
        '$.startLocal', strftime('%Y-%m-%dT%H:%M:%f', json_extract(override_data, '$.startInstant')),
        '$.timeZone', 'UTC') END
WHERE series_id IN (SELECT id FROM event_series WHERE recurrence IS NULL);
UPDATE event_series
SET recurrence = CASE WHEN recurrence IS NULL THEN NULL ELSE
  json_set(
    CASE WHEN json_type(recurrence, '$.weekdays') = 'array' THEN
      json_set(recurrence, '$.weekdays', json((SELECT json_group_array(day) FROM (
        SELECT ((CAST(value AS INTEGER)-1 + CAST(julianday(substr(event_series.start_instant,1,10))-julianday(substr(event_series.start_local,1,10)) AS INTEGER)+7)%7)+1 AS day
        FROM json_each(event_series.recurrence, '$.weekdays') ORDER BY day
      )))) ELSE recurrence END,
    '$.ending', json(CASE WHEN json_extract(recurrence, '$.ending.type') = 'until' THEN
      json_set(json_extract(recurrence, '$.ending'), '$.untilDate', date(json_extract(recurrence, '$.ending.untilDate'), printf('%+d days', CAST(julianday(substr(start_instant,1,10))-julianday(substr(start_local,1,10)) AS INTEGER))))
      ELSE json_extract(recurrence, '$.ending') END)
  ) END,
  start_local = strftime('%Y-%m-%dT%H:%M:%f', start_instant),
  time_zone = 'UTC',
  dst_policy = CASE WHEN recurrence IS NULL THEN NULL ELSE '{"gap":"forward","overlap":"earlier"}' END,
  version = version + 1,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
-- The normal series projector skips overrides, so restore their future jobs.
INSERT OR IGNORE INTO event_reminder_jobs
  (id, series_id, series_version, original_start, point, recipient_uid, target_at, generated_at)
SELECT lower(hex(randomblob(16))), e.id, e.version, x.original_start, points.point, p.uid,
  CASE points.point WHEN 'advance' THEN strftime('%Y-%m-%dT%H:%M:%fZ', x.effective_start_instant, '-1 day')
    ELSE strftime('%Y-%m-%dT%H:%M:%fZ', x.effective_start_instant) END,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM event_exceptions x JOIN event_series e ON e.id=x.series_id
JOIN partners p ON p.enabled=1 AND (json_extract(x.override_data, '$.visibility')='shared' OR p.uid=e.creator_uid)
JOIN (SELECT 'advance' AS point UNION ALL SELECT 'start') points
WHERE x.state='override' AND
  julianday(x.effective_start_instant) - CASE points.point WHEN 'advance' THEN 1 ELSE 0 END > julianday('now');
-- Exceptions can have an audience wider than their parent series.
INSERT INTO event_viewer_revisions(partner_uid, revision)
SELECT uid, 1 FROM partners WHERE true
ON CONFLICT(partner_uid) DO UPDATE SET revision = revision + 1;

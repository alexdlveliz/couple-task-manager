CREATE TABLE shopping_streams (
  partner_uid TEXT NOT NULL,
  stream_id TEXT NOT NULL,
  last_sequence INTEGER NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
  last_outcome TEXT CHECK (last_outcome IS NULL OR last_outcome IN ('applied', 'missing')),
  PRIMARY KEY (partner_uid, stream_id)
);

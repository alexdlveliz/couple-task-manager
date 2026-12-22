-- Identifies the winning optimistic mutation inside a D1 batch.
ALTER TABLE event_series ADD COLUMN mutation_token TEXT;

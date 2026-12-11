ALTER TABLE equipment ADD COLUMN collection_status TEXT NOT NULL DEFAULT 'current'
  CHECK (collection_status IN ('current', 'former'));

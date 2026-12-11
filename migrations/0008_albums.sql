CREATE TABLE albums (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT
);

ALTER TABLE photos ADD COLUMN album_id TEXT REFERENCES albums(id) ON DELETE RESTRICT;
ALTER TABLE photos ADD COLUMN album_position INTEGER NOT NULL DEFAULT 0;

INSERT INTO albums (id, slug, category_id, title, status, created_at, published_at)
SELECT id, slug, category_id, title, CASE WHEN status = 'published' THEN 'published' ELSE 'draft' END,
  created_at, published_at
FROM photos;

UPDATE photos SET album_id = id;

CREATE INDEX albums_category ON albums (category_id);
CREATE INDEX photos_album_position ON photos (album_id, album_position, id);

-- Keep uploads from the previous Worker associated during a rolling deploy.
CREATE TRIGGER photos_adopt_legacy_upload AFTER INSERT ON photos
WHEN NEW.album_id IS NULL
BEGIN
  INSERT INTO albums (id, slug, category_id, title, status, created_at, published_at)
  VALUES (NEW.id, NEW.slug, NEW.category_id, NEW.title,
    CASE WHEN NEW.status = 'published' THEN 'published' ELSE 'draft' END, NEW.created_at, NEW.published_at);
  UPDATE photos SET album_id = NEW.id WHERE id = NEW.id;
END;

CREATE VIEW public_photos AS
SELECT p.* FROM photos p JOIN albums a ON a.id = p.album_id
WHERE p.status = 'published' AND a.status = 'published';

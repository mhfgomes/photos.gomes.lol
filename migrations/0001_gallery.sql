CREATE TABLE categories (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  name TEXT UNIQUE NOT NULL COLLATE NOCASE
);

INSERT INTO categories (id, slug, name) VALUES
  ('portraits', 'retratos', 'Retratos'),
  ('landscapes', 'paisagens', 'Paisagens'),
  ('animals', 'animais', 'Animais');

CREATE TABLE photos (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  alt TEXT NOT NULL DEFAULT '',
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  camera TEXT NOT NULL DEFAULT '',
  lens TEXT NOT NULL DEFAULT '',
  aperture TEXT NOT NULL DEFAULT '',
  focal_length TEXT NOT NULL DEFAULT '',
  shutter TEXT NOT NULL DEFAULT '',
  iso TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'deleting')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT
);

CREATE INDEX photos_gallery ON photos (status, published_at DESC, id);
CREATE INDEX photos_category ON photos (category_id);

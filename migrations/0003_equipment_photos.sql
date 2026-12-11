ALTER TABLE equipment ADD COLUMN deleting INTEGER NOT NULL DEFAULT 0 CHECK (deleting IN (0, 1));

CREATE TABLE equipment_images (
  id TEXT PRIMARY KEY NOT NULL,
  equipment_id TEXT NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  alt TEXT NOT NULL DEFAULT '',
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleting INTEGER NOT NULL DEFAULT 0 CHECK (deleting IN (0, 1))
);

CREATE INDEX equipment_images_by_equipment ON equipment_images (equipment_id, created_at, id);

CREATE TABLE equipment_gallery_photos (
  equipment_id TEXT NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  photo_id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  PRIMARY KEY (equipment_id, photo_id)
);

CREATE INDEX equipment_gallery_photos_by_photo ON equipment_gallery_photos (photo_id);

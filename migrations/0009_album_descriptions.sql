-- Preserve the existing text on the album created for each legacy photo.
UPDATE albums AS a
SET description = p.caption
FROM photos AS p
WHERE a.id = p.id AND a.description = '' AND trim(p.caption) != '';

-- A previous Worker may still accept uploads while the new version is being deployed.
DROP TRIGGER photos_adopt_legacy_upload;

CREATE TRIGGER photos_adopt_legacy_upload AFTER INSERT ON photos
WHEN NEW.album_id IS NULL
BEGIN
  INSERT INTO albums (id, slug, category_id, title, description, status, created_at, published_at)
  VALUES (NEW.id, NEW.slug, NEW.category_id, NEW.title, NEW.caption,
    CASE WHEN NEW.status = 'published' THEN 'published' ELSE 'draft' END, NEW.created_at, NEW.published_at);
  UPDATE photos SET album_id = NEW.id WHERE id = NEW.id;
END;

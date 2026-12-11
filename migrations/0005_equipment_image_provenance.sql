ALTER TABLE equipment_images ADD COLUMN provenance TEXT NOT NULL DEFAULT 'own'
  CHECK (provenance IN ('own', 'illustrative', 'third_party'));
ALTER TABLE equipment_images ADD COLUMN credit TEXT NOT NULL DEFAULT '';
ALTER TABLE equipment_images ADD COLUMN source_url TEXT NOT NULL DEFAULT '';

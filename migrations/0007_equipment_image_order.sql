-- Ordem manual das fotos de cada equipamento. A primeira é a capa.
ALTER TABLE equipment_images ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

WITH positions AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY equipment_id ORDER BY created_at, id) - 1 AS position
  FROM equipment_images
)
UPDATE equipment_images SET sort_order = (SELECT position FROM positions WHERE positions.id = equipment_images.id);

CREATE INDEX equipment_images_by_order ON equipment_images (equipment_id, deleting, sort_order);

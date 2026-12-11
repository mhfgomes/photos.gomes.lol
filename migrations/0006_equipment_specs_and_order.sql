ALTER TABLE equipment ADD COLUMN specs TEXT NOT NULL DEFAULT '[]'
  CHECK (json_valid(specs) AND json_type(specs) = 'array');
ALTER TABLE equipment ADD COLUMN spec_source_url TEXT NOT NULL DEFAULT '';
ALTER TABLE equipment ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

WITH positions AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY kind ORDER BY name, id) - 1 AS position
  FROM equipment
)
UPDATE equipment SET sort_order = (SELECT position FROM positions WHERE positions.id = equipment.id);

CREATE INDEX equipment_by_kind_order ON equipment (kind, deleting, sort_order, name);

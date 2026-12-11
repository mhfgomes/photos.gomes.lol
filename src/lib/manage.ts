import { env } from 'cloudflare:workers';
import { imageSize } from 'image-size';
import { imageKey, originalKey, slugify, technicalFields, variants, type Variant } from './gallery';
import { maxOriginalBytes, maxVariantBytes } from './photo';
import {
  equipmentDescriptionLimit, equipmentImageCreditLimit, equipmentImageSourceLimit, equipmentKinds,
  equipmentNameLimit, equipmentSpecLabelLimit, equipmentSpecLimit, equipmentSpecValueLimit,
  type EquipmentImage, type EquipmentSpec,
} from './equipment';
import { equipmentStoragePrefix } from './equipment-store';

class FormError extends Error {}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function field(form: FormData, name: string, max = 120, required = false) {
  const value = form.get(name);
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > max || (required && !text)) {
    throw new FormError('Verifica os campos obrigatórios e o comprimento do texto.');
  }
  return text;
}

function photoFields(form: FormData) {
  return [
    field(form, 'title', 120, true), field(form, 'alt', 250),
    ...technicalFields.map(([name]) => field(form, name, 150)),
  ] as const;
}

async function readVariant(form: FormData, variant: Variant) {
  const file = form.get(variant);
  const limit = variant === 'grelha' ? 800 : 2200;
  if (!(file instanceof File) || file.type !== 'image/webp' || file.size > maxVariantBytes) {
    throw new FormError('Não foi possível preparar a imagem em WebP.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let dimensions;
  try {
    dimensions = imageSize(bytes);
  } catch {
    throw new FormError('A imagem está danificada.');
  }
  const { width, height, type } = dimensions;
  if (type !== 'webp' || !width || !height || Math.max(width, height) > limit) {
    throw new FormError('A imagem tem um tamanho ou formato inválido.');
  }
  return { bytes, width, height };
}

function photoStatus(form: FormData) {
  return form.get('status') === 'published' ? 'published' : 'draft';
}

function readOriginal(form: FormData) {
  const original = form.get('original');
  if (!(original instanceof File) || !original.size || original.size > maxOriginalBytes) {
    throw new FormError('Carrega um ficheiro original com até 45 MB.');
  }
  return original;
}

function storedImageKeys(prefix: string) {
  return [...variants.map((variant) => imageKey(prefix, variant)), originalKey(prefix)];
}

async function storeVariants(
  prefix: string, grid: Uint8Array<ArrayBuffer>, detail: Uint8Array<ArrayBuffer>,
) {
  const options = { httpMetadata: { contentType: 'image/webp' } };
  await env.PHOTOS.put(imageKey(prefix, 'grelha'), grid, options);
  await env.PHOTOS.put(imageKey(prefix, 'detalhe'), detail, options);
}

async function addPhoto(form: FormData) {
  const original = readOriginal(form);
  const album = field(form, 'album', 36, true);
  const uploadId = field(form, 'upload_id', 36);
  if (uploadId && !uuid.test(uploadId)) throw new FormError('O identificador do carregamento é inválido.');
  const id = uploadId || crypto.randomUUID();
  const existing = uploadId && await env.DB.prepare('SELECT album_id FROM photos WHERE id = ?').bind(id).first<{ album_id: string }>();
  if (existing) {
    if (existing.album_id === album) return;
    throw new FormError('Esta fotografia já foi guardada noutro álbum.');
  }
  const fields = photoFields(form);
  const [detail, grid] = await Promise.all([
    readVariant(form, 'detalhe'), readVariant(form, 'grelha'),
  ]);
  const slug = `${slugify(fields[0]) || 'foto'}-${id.slice(0, 8)}`;
  const status = photoStatus(form);
  const filename = original.name.replace(/[/\\\p{Cc}]/gu, '_').slice(0, 180).toWellFormed();
  try {
    await storeVariants(id, grid.bytes, detail.bytes);
    await env.PHOTOS.put(originalKey(id), original, { customMetadata: { filename } });
    const { meta } = await env.DB.prepare(`INSERT INTO photos
      (id, slug, title, category_id, alt, camera, lens, aperture, focal_length,
        shutter, iso, width, height, status, published_at, album_id, album_position)
      SELECT ?, ?, ?, a.category_id, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        CASE WHEN ? = 'published' THEN CURRENT_TIMESTAMP END, a.id,
        COALESCE((SELECT MAX(p.album_position) + 1 FROM photos p WHERE p.album_id = a.id), 0)
      FROM albums a WHERE a.id = ?`)
      .bind(id, slug, ...fields, detail.width, detail.height, status, status, album).run();
    if (!meta.changes) throw new FormError('Este álbum já não está disponível.');
  } catch (error) {
    try {
      const row = await env.DB.prepare('SELECT album_id FROM photos WHERE id = ?').bind(id).first<{ album_id: string }>();
      if (!row) await env.PHOTOS.delete(storedImageKeys(id));
      else if (uploadId && row.album_id === album) return;
    } catch (cleanupError) {
      console.error('Falha ao reconciliar o upload', id, cleanupError);
    }
    throw error;
  }
}

async function editPhoto(form: FormData) {
  const id = field(form, 'id', 36, true);
  const album = field(form, 'album', 36);
  const fields = photoFields(form);
  const status = photoStatus(form);
  const result = await env.DB.prepare(`UPDATE photos AS p
    SET title = ?, alt = ?, camera = ?, lens = ?,
      aperture = ?, focal_length = ?, shutter = ?, iso = ?, status = ?,
      published_at = CASE WHEN ? = 'published' THEN COALESCE(p.published_at, CURRENT_TIMESTAMP) END,
      category_id = a.category_id, album_id = a.id,
      album_position = CASE WHEN p.album_id = a.id THEN p.album_position ELSE
        COALESCE((SELECT MAX(other.album_position) + 1 FROM photos other WHERE other.album_id = a.id), 0) END
    FROM albums a
    WHERE a.id = COALESCE(NULLIF(?, ''), p.album_id) AND p.id = ? AND p.status != 'deleting'`)
    .bind(...fields, status, status, album, id).run();
  if (!result.meta.changes) throw new FormError('Esta fotografia ou o álbum escolhido já não está disponível.');
}

async function deletePhoto(form: FormData) {
  const id = field(form, 'id', 36, true);
  const photo = await env.DB.prepare("UPDATE photos SET status = 'deleting' WHERE id = ? RETURNING album_id")
    .bind(id).first<{ album_id: string }>();
  if (!photo) return;
  form.set('album', photo.album_id);
  await env.PHOTOS.delete(storedImageKeys(id));
  await env.DB.prepare("DELETE FROM photos WHERE id = ? AND status = 'deleting'").bind(id).run();
}

async function saveAlbum(form: FormData) {
  const id = field(form, 'id', 36);
  const title = field(form, 'title', 120, true);
  const description = field(form, 'description', 3000);
  const category = field(form, 'category', 120, true);
  const status = photoStatus(form);
  if (!await env.DB.prepare('SELECT id FROM categories WHERE id = ?').bind(category).first()) {
    throw new FormError('Escolhe uma categoria existente.');
  }
  if (id) {
    const [result] = await env.DB.batch([
      env.DB.prepare(`UPDATE albums SET title = ?, description = ?, category_id = ?, status = ?,
        published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, CURRENT_TIMESTAMP) END WHERE id = ?`)
        .bind(title, description, category, status, status, id),
      env.DB.prepare('UPDATE photos SET category_id = ? WHERE album_id = ? AND category_id != ?')
        .bind(category, id, category),
    ]);
    if (!result.meta.changes) throw new FormError('Este álbum já não está disponível.');
    return;
  }
  const created = crypto.randomUUID();
  const slug = `${slugify(title) || 'album'}-${created.slice(0, 8)}`;
  await env.DB.prepare(`INSERT INTO albums (id, slug, category_id, title, description, status)
    VALUES (?, ?, ?, ?, ?, 'draft')`).bind(created, slug, category, title, description).run();
  form.set('created', created);
}

async function deleteAlbum(form: FormData) {
  const id = field(form, 'id', 36, true);
  const { meta } = await env.DB.prepare(`DELETE FROM albums WHERE id = ?1
    AND NOT EXISTS (SELECT 1 FROM photos WHERE album_id = ?1)`).bind(id).run();
  if (!meta.changes) throw new FormError('O álbum já não está disponível ou ainda contém fotografias.');
}

async function saveCategory(form: FormData) {
  const id = field(form, 'id');
  const name = field(form, 'name', 70, true);
  const slug = slugify(name);
  if (!slug) throw new FormError('O nome da categoria precisa de letras ou números.');

  try {
    if (id) {
      await env.DB.prepare('UPDATE categories SET name = ?, slug = ? WHERE id = ?')
        .bind(name, slug, id).run();
    } else {
      await env.DB.prepare('INSERT INTO categories (id, name, slug) VALUES (?, ?, ?)')
        .bind(crypto.randomUUID(), name, slug).run();
    }
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed')) {
      throw new FormError('Já existe uma categoria com esse nome.');
    }
    throw error;
  }
}

async function deleteCategory(form: FormData) {
  const id = field(form, 'id', 120, true);
  const result = await env.DB.prepare(`DELETE FROM categories WHERE id = ?
    AND NOT EXISTS (SELECT 1 FROM albums WHERE category_id = ?)`).bind(id, id).run();
  if (!result.meta.changes) {
    throw new FormError('Move ou apaga os álbuns desta categoria antes de a remover.');
  }
}

function sourceAddress(value: string) {
  if (!value) return '';
  const url = URL.parse(value);
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new FormError('Introduz um endereço HTTP ou HTTPS válido para a fonte.');
  }
  return url.href;
}

function readEquipmentSpecs(form: FormData) {
  if (!form.has('specs')) return null;
  const raw = field(form, 'specs', 40_000, true);
  let entries: unknown;
  try {
    entries = JSON.parse(raw);
  } catch {
    throw new FormError('Verifica as especificações do equipamento.');
  }
  if (!Array.isArray(entries) || entries.length > equipmentSpecLimit) {
    throw new FormError(`Adiciona até ${equipmentSpecLimit} especificações.`);
  }
  const specs: EquipmentSpec[] = [];
  const labels = new Set<string>();
  for (const entry of entries) {
    const label = typeof entry?.label === 'string' ? entry.label.trim() : '';
    const value = typeof entry?.value === 'string' ? entry.value.trim() : '';
    if (!label || !value || label.length > equipmentSpecLabelLimit || value.length > equipmentSpecValueLimit) {
      throw new FormError('Preenche o nome e o valor de cada especificação.');
    }
    const key = label.toLocaleLowerCase('pt-PT');
    if (labels.has(key)) throw new FormError('Cada especificação deve ter um nome distinto.');
    labels.add(key);
    specs.push({ label, value });
  }
  return JSON.stringify(specs);
}

function equipmentKind(form: FormData) {
  const kind = field(form, 'kind', 20, true);
  if (!equipmentKinds.some(({ value }) => value === kind)) {
    throw new FormError('Escolhe um tipo de equipamento válido.');
  }
  return kind;
}

async function saveEquipment(form: FormData) {
  const id = field(form, 'id', 36);
  const name = field(form, 'name', equipmentNameLimit, true);
  const description = field(form, 'description', equipmentDescriptionLimit);
  const collectionStatus = field(form, 'collection_status', 20, form.has('collection_status')) || null;
  const specs = readEquipmentSpecs(form);
  const specSource = form.has('spec_source_url') ? sourceAddress(field(form, 'spec_source_url', equipmentImageSourceLimit)) : null;
  if (collectionStatus !== null && collectionStatus !== 'current' && collectionStatus !== 'former') {
    throw new FormError('Escolhe um estado válido para a coleção.');
  }

  try {
    if (id) {
      const { meta } = await env.DB.prepare(`UPDATE equipment SET name = ?, description = ?,
        collection_status = COALESCE(?, collection_status), specs = COALESCE(?, specs),
        spec_source_url = COALESCE(?, spec_source_url) WHERE id = ? AND deleting = 0`)
        .bind(name, description, collectionStatus, specs, specSource, id).run();
      if (!meta.changes) throw new FormError('Este equipamento já não está disponível para edição.');
      return;
    }

    const kind = equipmentKind(form);
    const newId = crypto.randomUUID();
    // O destino depois de guardar precisa do novo id.
    form.set('created', newId);
    const insert = env.DB.prepare(`INSERT INTO equipment
      (id, kind, name, description, collection_status, specs, spec_source_url, sort_order)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, COALESCE(MAX(sort_order) + 1, 0)
      FROM equipment WHERE kind = ?2 AND deleting = 0`)
      .bind(newId, kind, name, description, collectionStatus ?? 'current', specs ?? '[]', specSource ?? '');
    if (form.has('grelha') || form.has('detalhe')) {
      await storeEquipmentImage(form, async (image) => {
        await env.DB.batch([insert, insertEquipmentImage(newId, image)]);
      });
    } else {
      await insert.run();
    }
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed')) {
      throw new FormError('Já existe um equipamento com esse nome e tipo.');
    }
    throw error;
  }
}

/** Só a ficha de especificações, sem tocar no nome, na descrição ou no estado. */
async function saveEquipmentSpecs(form: FormData) {
  const id = field(form, 'id', 36, true);
  const specs = readEquipmentSpecs(form) ?? '[]';
  const specSource = sourceAddress(field(form, 'spec_source_url', equipmentImageSourceLimit));
  const { meta } = await env.DB.prepare('UPDATE equipment SET specs = ?, spec_source_url = ? WHERE id = ? AND deleting = 0')
    .bind(specs, specSource, id).run();
  if (!meta.changes) throw new FormError('Este equipamento já não está disponível para edição.');
}

/** Ordem das fotos do equipamento; a primeira é a capa. Envia sempre todas as fotos ativas. */
async function reorderEquipmentImages(form: FormData) {
  const equipmentId = field(form, 'id', 36, true);
  const ids = form.getAll('images');
  if (new Set(ids).size !== ids.length || ids.some((id) => typeof id !== 'string' || id.length !== 36)) {
    throw new FormError('A ordem das fotos é inválida.');
  }
  const selection = JSON.stringify(ids);
  const valid = `EXISTS (SELECT 1 FROM equipment WHERE id = ?1 AND deleting = 0)
    AND (SELECT COUNT(*) FROM equipment_images WHERE equipment_id = ?1 AND deleting = 0) = json_array_length(?2)
    AND NOT EXISTS (SELECT 1 FROM json_each(?2) AS wanted LEFT JOIN equipment_images i
      ON i.id = wanted.value AND i.equipment_id = ?1 AND i.deleting = 0 WHERE i.id IS NULL)`;
  const [check] = await env.DB.batch<{ valid: number }>([
    env.DB.prepare(`SELECT ${valid} AS valid`).bind(equipmentId, selection),
    env.DB.prepare(`UPDATE equipment_images SET sort_order = (SELECT key FROM json_each(?2) WHERE value = equipment_images.id)
      WHERE equipment_id = ?1 AND deleting = 0 AND ${valid}`).bind(equipmentId, selection),
  ]);
  if (!check.results[0]?.valid) throw new FormError('As fotos mudaram entretanto. Revê a lista e tenta novamente.');
}

async function reorderEquipment(form: FormData) {
  const kind = equipmentKind(form);
  const ids = form.getAll('items');
  if (new Set(ids).size !== ids.length || ids.some((id) => typeof id !== 'string' || id.length !== 36)) {
    throw new FormError('A ordem do equipamento é inválida.');
  }
  const selection = JSON.stringify(ids);
  const valid = `(SELECT COUNT(*) FROM equipment WHERE kind = ?1 AND deleting = 0) = json_array_length(?2)
    AND NOT EXISTS (SELECT 1 FROM json_each(?2) AS wanted LEFT JOIN equipment e
      ON e.id = wanted.value AND e.kind = ?1 AND e.deleting = 0 WHERE e.id IS NULL)`;
  const [check] = await env.DB.batch<{ valid: number }>([
    env.DB.prepare(`SELECT ${valid} AS valid`).bind(kind, selection),
    env.DB.prepare(`UPDATE equipment SET sort_order = (SELECT key FROM json_each(?2) WHERE value = equipment.id)
      WHERE kind = ?1 AND deleting = 0 AND ${valid}`).bind(kind, selection),
  ]);
  if (!check.results[0]?.valid) throw new FormError('A lista mudou. Revê o equipamento e tenta ordenar novamente.');
}

async function deleteEquipment(form: FormData) {
  const id = field(form, 'id', 36, true);
  const { meta } = await env.DB.prepare('UPDATE equipment SET deleting = 1 WHERE id = ?').bind(id).run();
  if (!meta.changes) return;

  const { results } = await env.DB.prepare('SELECT id FROM equipment_images WHERE equipment_id = ?')
    .bind(id).all<{ id: string }>();
  const keys = results.flatMap((image) => storedImageKeys(equipmentStoragePrefix(image.id)));
  for (let offset = 0; offset < keys.length; offset += 1000) {
    await env.PHOTOS.delete(keys.slice(offset, offset + 1000));
  }
  await env.DB.prepare('DELETE FROM equipment WHERE id = ? AND deleting = 1').bind(id).run();
}

async function saveEquipmentLinks(form: FormData) {
  const id = field(form, 'id', 36, true);
  const ids = [...new Set(form.getAll('photos'))];
  if (ids.some((photoId) => typeof photoId !== 'string' || photoId.length !== 36)) {
    throw new FormError('Escolhe fotografias da galeria.');
  }
  const selection = JSON.stringify(ids);
  // Both writes skip the change if the equipment or a selected photo was removed since the form opened.
  const valid = `EXISTS (SELECT 1 FROM equipment WHERE id = ?1 AND deleting = 0)
    AND NOT EXISTS (SELECT 1 FROM json_each(?2) AS wanted LEFT JOIN photos p
      ON p.id = wanted.value AND p.status != 'deleting' WHERE p.id IS NULL)`;
  const [check] = await env.DB.batch<{ valid: number }>([
    env.DB.prepare(`SELECT ${valid} AS valid`).bind(id, selection),
    env.DB.prepare(`DELETE FROM equipment_gallery_photos WHERE equipment_id = ?1 AND ${valid}`).bind(id, selection),
    env.DB.prepare(`INSERT INTO equipment_gallery_photos (equipment_id, photo_id)
      SELECT ?1, value FROM json_each(?2) WHERE ${valid}`).bind(id, selection),
  ]);
  if (!check.results[0]?.valid) throw new FormError('O equipamento ou uma das fotografias já não está disponível.');
}

type EquipmentImageDetails = Pick<EquipmentImage, 'alt' | 'provenance' | 'credit' | 'source_url'>;
type NewEquipmentImage = EquipmentImageDetails & Pick<EquipmentImage, 'id' | 'width' | 'height'>;

function equipmentImageDetails(form: FormData): EquipmentImageDetails {
  const provenance = field(form, 'provenance', 20, form.has('provenance')) || 'own';
  if (provenance !== 'own' && provenance !== 'illustrative' && provenance !== 'third_party') {
    throw new FormError('Escolhe uma origem válida para a imagem.');
  }
  return {
    alt: field(form, 'alt', 250),
    provenance,
    credit: field(form, 'credit', equipmentImageCreditLimit),
    source_url: sourceAddress(field(form, 'source_url', equipmentImageSourceLimit)),
  };
}

function insertEquipmentImage(equipmentId: string, image: NewEquipmentImage) {
  // Uma foto nova entra no fim; a capa só muda quando o utilizador a escolhe.
  return env.DB.prepare(`INSERT INTO equipment_images
      (id, equipment_id, alt, width, height, provenance, credit, source_url, sort_order)
    SELECT ?1, id, ?2, ?3, ?4, ?5, ?6, ?7,
      (SELECT COALESCE(MAX(sort_order) + 1, 0) FROM equipment_images WHERE equipment_id = ?8)
    FROM equipment WHERE id = ?8 AND deleting = 0`)
    .bind(image.id, image.alt, image.width, image.height, image.provenance, image.credit, image.source_url, equipmentId);
}

async function storeEquipmentImage(form: FormData, register: (image: NewEquipmentImage) => Promise<void>) {
  const details = equipmentImageDetails(form);
  const [detail, grid] = await Promise.all([readVariant(form, 'detalhe'), readVariant(form, 'grelha')]);
  const id = crypto.randomUUID();
  const prefix = equipmentStoragePrefix(id);
  try {
    await storeVariants(prefix, grid.bytes, detail.bytes);
    await register({ ...details, id, width: detail.width, height: detail.height });
  } catch (error) {
    try {
      const row = await env.DB.prepare('SELECT id FROM equipment_images WHERE id = ?').bind(id).first();
      if (!row) await env.PHOTOS.delete(storedImageKeys(prefix));
    } catch (cleanupError) {
      console.error('Falha ao reconciliar o upload de equipamento', id, cleanupError);
    }
    throw error;
  }
}

async function addEquipmentImage(form: FormData) {
  const equipmentId = field(form, 'id', 36, true);
  await storeEquipmentImage(form, async (image) => {
    const { meta } = await insertEquipmentImage(equipmentId, image).run();
    if (!meta.changes) throw new FormError('Este equipamento já não está disponível para edição.');
  });
}

async function editEquipmentImage(form: FormData) {
  const equipmentId = field(form, 'id', 36, true);
  const id = field(form, 'image', 36, true);
  const { alt, provenance, credit, source_url } = equipmentImageDetails(form);
  const { meta } = await env.DB.prepare(`UPDATE equipment_images SET alt = ?, provenance = ?, credit = ?, source_url = ?
    WHERE id = ? AND equipment_id = ? AND deleting = 0
      AND EXISTS (SELECT 1 FROM equipment WHERE id = equipment_images.equipment_id AND deleting = 0)`)
    .bind(alt, provenance, credit, source_url, id, equipmentId).run();
  if (!meta.changes) throw new FormError('Esta imagem já não está disponível para edição.');
}

async function deleteEquipmentImage(form: FormData) {
  const equipmentId = field(form, 'id', 36, true);
  const id = field(form, 'image', 36, true);
  const { meta } = await env.DB.prepare('UPDATE equipment_images SET deleting = 1 WHERE id = ? AND equipment_id = ?')
    .bind(id, equipmentId).run();
  if (!meta.changes) return;
  await env.PHOTOS.delete(storedImageKeys(equipmentStoragePrefix(id)));
  await env.DB.prepare('DELETE FROM equipment_images WHERE id = ? AND equipment_id = ? AND deleting = 1')
    .bind(id, equipmentId).run();
}

const actions = new Map([
  ['save-album', saveAlbum],
  ['delete-album', deleteAlbum],
  ['add-photo', addPhoto],
  ['edit-photo', editPhoto],
  ['delete-photo', deletePhoto],
  ['save-category', saveCategory],
  ['delete-category', deleteCategory],
  ['save-equipment', saveEquipment],
  ['save-equipment-specs', saveEquipmentSpecs],
  ['reorder-equipment', reorderEquipment],
  ['reorder-equipment-images', reorderEquipmentImages],
  ['delete-equipment', deleteEquipment],
  ['save-equipment-links', saveEquipmentLinks],
  ['add-equipment-image', addEquipmentImage],
  ['edit-equipment-image', editEquipmentImage],
  ['delete-equipment-image', deleteEquipmentImage],
]);

export async function manage(form: FormData) {
  const action = actions.get(String(form.get('action')));
  if (!action) return 'Escolhe uma ação válida.';

  try {
    await action(form);
    return null;
  } catch (error) {
    if (error instanceof FormError) return error.message;
    console.error('Erro ao guardar no painel', error);
    return 'Não foi possível concluir a operação. Tenta novamente.';
  }
}

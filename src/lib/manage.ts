import { env } from 'cloudflare:workers';
import { imageSize } from 'image-size';
import { imageKey, originalKey, slugify, technicalFields, variants, type Variant } from './gallery';
import { maxOriginalBytes, maxVariantBytes } from './photo';
import {
  equipmentDescriptionLimit, equipmentImageCreditLimit, equipmentImageSourceLimit, equipmentKinds,
  equipmentNameLimit, type EquipmentImage,
} from './equipment';
import { equipmentStoragePrefix } from './equipment-store';

class FormError extends Error {}

function field(form: FormData, name: string, max = 120, required = false) {
  const value = form.get(name);
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > max || (required && !text)) {
    throw new FormError('Verifica os campos obrigatórios e o comprimento do texto.');
  }
  return text;
}

async function photoFields(form: FormData) {
  const title = field(form, 'title', 120, true);
  const category = field(form, 'category', 120, true);
  if (!await env.DB.prepare('SELECT id FROM categories WHERE id = ?').bind(category).first()) {
    throw new FormError('Escolhe uma categoria existente.');
  }

  return [
    title, category, field(form, 'caption', 3000), field(form, 'alt', 250),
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
  const fields = await photoFields(form);
  const [detail, grid] = await Promise.all([
    readVariant(form, 'detalhe'), readVariant(form, 'grelha'),
  ]);
  const id = crypto.randomUUID();
  const slug = `${slugify(fields[0]) || 'foto'}-${id.slice(0, 8)}`;
  const status = photoStatus(form);
  const filename = original.name.replace(/[/\\\p{Cc}]/gu, '_').slice(0, 180).toWellFormed();
  try {
    await storeVariants(id, grid.bytes, detail.bytes);
    await env.PHOTOS.put(originalKey(id), original, { customMetadata: { filename } });
    await env.DB.prepare(`INSERT INTO photos
      (id, slug, title, category_id, caption, alt, camera, lens, aperture, focal_length,
        shutter, iso, width, height, status, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'published' THEN CURRENT_TIMESTAMP END)`)
      .bind(id, slug, ...fields, detail.width, detail.height, status, status).run();
  } catch (error) {
    try {
      const row = await env.DB.prepare('SELECT id FROM photos WHERE id = ?').bind(id).first();
      if (!row) await env.PHOTOS.delete(storedImageKeys(id));
    } catch (cleanupError) {
      console.error('Falha ao reconciliar o upload', id, cleanupError);
    }
    throw error;
  }
}

async function editPhoto(form: FormData) {
  const id = field(form, 'id', 36, true);
  const fields = await photoFields(form);
  const status = photoStatus(form);
  const result = await env.DB.prepare(`UPDATE photos
    SET title = ?, category_id = ?, caption = ?, alt = ?, camera = ?, lens = ?,
      aperture = ?, focal_length = ?, shutter = ?, iso = ?, status = ?,
      published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, CURRENT_TIMESTAMP) END
    WHERE id = ? AND status != 'deleting'`).bind(...fields, status, status, id).run();
  if (!result.meta.changes) throw new FormError('Esta fotografia já não está disponível para edição.');
}

async function deletePhoto(form: FormData) {
  const id = field(form, 'id', 36, true);
  const result = await env.DB.prepare("UPDATE photos SET status = 'deleting' WHERE id = ?")
    .bind(id).run();
  if (!result.meta.changes) return;
  await env.PHOTOS.delete(storedImageKeys(id));
  await env.DB.prepare("DELETE FROM photos WHERE id = ? AND status = 'deleting'").bind(id).run();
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
    AND NOT EXISTS (SELECT 1 FROM photos WHERE category_id = ?)`).bind(id, id).run();
  if (!result.meta.changes) {
    throw new FormError('Move ou apaga as fotografias desta categoria antes de a remover.');
  }
}

async function saveEquipment(form: FormData) {
  const id = field(form, 'id', 36);
  const name = field(form, 'name', equipmentNameLimit, true);
  const description = field(form, 'description', equipmentDescriptionLimit);
  const collectionStatus = field(form, 'collection_status', 20, form.has('collection_status')) || null;
  if (collectionStatus !== null && collectionStatus !== 'current' && collectionStatus !== 'former') {
    throw new FormError('Escolhe um estado válido para a coleção.');
  }

  try {
    if (id) {
      const { meta } = await env.DB.prepare(`UPDATE equipment SET name = ?, description = ?,
        collection_status = COALESCE(?, collection_status) WHERE id = ? AND deleting = 0`)
        .bind(name, description, collectionStatus, id).run();
      if (!meta.changes) throw new FormError('Este equipamento já não está disponível para edição.');
      return;
    }

    const kind = field(form, 'kind', 20, true);
    if (!equipmentKinds.some(({ value }) => value === kind)) {
      throw new FormError('Escolhe um tipo de equipamento válido.');
    }
    const newId = crypto.randomUUID();
    const insert = env.DB.prepare('INSERT INTO equipment (id, kind, name, description, collection_status) VALUES (?, ?, ?, ?, ?)')
      .bind(newId, kind, name, description, collectionStatus ?? 'current');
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
  const source = field(form, 'source_url', equipmentImageSourceLimit);
  const sourceUrl = source ? URL.parse(source) : null;
  if (source && (!sourceUrl || !['https:', 'http:'].includes(sourceUrl.protocol)
    || !sourceUrl.hostname || sourceUrl.username || sourceUrl.password)) {
    throw new FormError('Introduz um endereço HTTP ou HTTPS válido para a fonte.');
  }
  return {
    alt: field(form, 'alt', 250),
    provenance,
    credit: field(form, 'credit', equipmentImageCreditLimit),
    source_url: sourceUrl?.href ?? '',
  };
}

function insertEquipmentImage(equipmentId: string, image: NewEquipmentImage) {
  return env.DB.prepare(`INSERT INTO equipment_images
      (id, equipment_id, alt, width, height, provenance, credit, source_url)
    SELECT ?, id, ?, ?, ?, ?, ?, ? FROM equipment WHERE id = ? AND deleting = 0`)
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
  ['add-photo', addPhoto],
  ['edit-photo', editPhoto],
  ['delete-photo', deletePhoto],
  ['save-category', saveCategory],
  ['delete-category', deleteCategory],
  ['save-equipment', saveEquipment],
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

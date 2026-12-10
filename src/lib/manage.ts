import { env } from 'cloudflare:workers';
import { imageSize } from 'image-size';
import { imageKey, originalKey, slugify, technicalFields, variants, type Variant } from './gallery';
import { maxOriginalBytes, maxVariantBytes } from './photo';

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

async function addPhoto(form: FormData) {
  const original = form.get('original');
  if (!(original instanceof File) || !original.size || original.size > maxOriginalBytes) {
    throw new FormError('Carrega um ficheiro original com até 45 MB.');
  }

  const fields = await photoFields(form);
  const [detail, grid] = await Promise.all([
    readVariant(form, 'detalhe'), readVariant(form, 'grelha'),
  ]);
  const id = crypto.randomUUID();
  const slug = `${slugify(fields[0]) || 'foto'}-${id.slice(0, 8)}`;
  const status = photoStatus(form);
  const keys = variants.map((variant) => imageKey(id, variant));
  const originalPath = originalKey(id);
  const filename = original.name.replace(/[/\\\p{Cc}]/gu, '_').slice(0, 180).toWellFormed();
  const options = { httpMetadata: { contentType: 'image/webp' } };

  try {
    await env.PHOTOS.put(keys[0], grid.bytes, options);
    await env.PHOTOS.put(keys[1], detail.bytes, options);
    await env.PHOTOS.put(originalPath, original, { customMetadata: { filename } });
    await env.DB.prepare(`INSERT INTO photos
      (id, slug, title, category_id, caption, alt, camera, lens, aperture, focal_length,
        shutter, iso, width, height, status, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'published' THEN CURRENT_TIMESTAMP END)`)
      .bind(id, slug, ...fields, detail.width, detail.height, status, status).run();
  } catch (error) {
    try {
      const row = await env.DB.prepare('SELECT id FROM photos WHERE id = ?').bind(id).first();
      if (!row) await env.PHOTOS.delete([...keys, originalPath]);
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
  await env.PHOTOS.delete([...variants.map((variant) => imageKey(id, variant)), originalKey(id)]);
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

const actions = new Map([
  ['add-photo', addPhoto],
  ['edit-photo', editPhoto],
  ['delete-photo', deletePhoto],
  ['save-category', saveCategory],
  ['delete-category', deleteCategory],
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

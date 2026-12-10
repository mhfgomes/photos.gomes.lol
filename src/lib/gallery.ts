import { env } from 'cloudflare:workers';
import type { Category, Photo, Variant } from './photo';

export * from './photo';

const photoSelect = `SELECT p.*, c.name AS category_name, c.slug AS category_slug
  FROM photos p JOIN categories c ON c.id = p.category_id`;

export async function categories() {
  const { results } = await env.DB.prepare('SELECT * FROM categories ORDER BY name').all<Category>();
  return results;
}

export async function publishedPhotos(categorySlug?: string) {
  const filter = categorySlug ? 'AND c.slug = ?' : '';
  const statement = env.DB.prepare(`${photoSelect}
    WHERE p.status = 'published' ${filter} ORDER BY p.published_at DESC, p.id DESC`);
  const { results } = await (categorySlug ? statement.bind(categorySlug) : statement).all<Photo>();
  return results;
}

export function publishedPhoto(slug: string) {
  return env.DB.prepare(`${photoSelect} WHERE p.slug = ? AND p.status = 'published'`)
    .bind(slug).first<Photo>();
}

/** Fotografia mais recente e mais antiga à volta de uma fotografia publicada, pela ordem da galeria. */
export async function neighbours(photo: Photo) {
  const columns = 'p.slug, p.title';
  const [newer, older] = await Promise.all([
    env.DB.prepare(`SELECT ${columns} FROM photos p WHERE p.status = 'published'
      AND (p.published_at > ?1 OR (p.published_at = ?1 AND p.id > ?2))
      ORDER BY p.published_at ASC, p.id ASC LIMIT 1`).bind(photo.published_at, photo.id)
      .first<Pick<Photo, 'slug' | 'title'>>(),
    env.DB.prepare(`SELECT ${columns} FROM photos p WHERE p.status = 'published'
      AND (p.published_at < ?1 OR (p.published_at = ?1 AND p.id < ?2))
      ORDER BY p.published_at DESC, p.id DESC LIMIT 1`).bind(photo.published_at, photo.id)
      .first<Pick<Photo, 'slug' | 'title'>>(),
  ]);
  return { newer, older };
}

export async function adminPhotos() {
  const { results } = await env.DB.prepare(`${photoSelect} ORDER BY p.created_at DESC, p.id DESC`)
    .all<Photo>();
  return results;
}

export function adminPhoto(id: string) {
  return env.DB.prepare(`${photoSelect} WHERE p.id = ?`).bind(id).first<Photo>();
}

export function imageKey(id: string, variant: Variant) {
  return `${id}/${variant}.webp`;
}

export function originalKey(id: string) {
  return `${id}/original`;
}

/** Categorias com contagens e a fotografia mais recente de cada uma, para o painel. */
export async function categorySummaries() {
  const { results } = await env.DB.prepare(`SELECT c.*,
      (SELECT COUNT(*) FROM photos p WHERE p.category_id = c.id) AS total,
      (SELECT COUNT(*) FROM photos p WHERE p.category_id = c.id AND p.status = 'published') AS published,
      (SELECT json_object('id', p.id, 'width', p.width, 'height', p.height) FROM photos p
        WHERE p.category_id = c.id AND p.status != 'deleting'
        ORDER BY p.created_at DESC, p.id DESC LIMIT 1) AS cover
    FROM categories c ORDER BY c.name`)
    .all<Category & { total: number; published: number; cover: string | null }>();
  return results.map((row) => ({ ...row, cover: row.cover ? JSON.parse(row.cover) as { id: string; width: number; height: number } : null }));
}

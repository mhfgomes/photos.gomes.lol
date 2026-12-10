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

export async function categoryCounts() {
  const { results } = await env.DB.prepare(`SELECT category_id, COUNT(*) AS total FROM photos
    GROUP BY category_id`).all<{ category_id: string; total: number }>();
  return Object.fromEntries(results.map(({ category_id, total }) => [category_id, total]));
}

export function imageKey(id: string, variant: Variant) {
  return `${id}/${variant}.webp`;
}

export function originalKey(id: string) {
  return `${id}/original`;
}

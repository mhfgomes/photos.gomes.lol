import { env } from 'cloudflare:workers';
import type { Category, Photo, Variant } from './photo';

export * from './photo';

const photoSelect = (source: 'photos' | 'public_photos') =>
  `SELECT p.*, c.name AS category_name, c.slug AS category_slug
   FROM ${source} p JOIN categories c ON c.id = p.category_id`;

export async function categories() {
  const { results } = await env.DB.prepare('SELECT * FROM categories ORDER BY name').all<Category>();
  return results;
}

export function publishedPhoto(slug: string) {
  return env.DB.prepare(`${photoSelect('public_photos')} WHERE p.slug = ?`)
    .bind(slug).first<Photo>();
}

/** Fotografias anterior e seguinte dentro do mesmo álbum. */
export async function neighbours(photo: Photo) {
  const columns = 'p.slug, p.title';
  const [newer, older] = await Promise.all([
    env.DB.prepare(`SELECT ${columns} FROM public_photos p WHERE p.album_id = ?1
      AND (p.album_position, p.id) < (?2, ?3)
      ORDER BY p.album_position DESC, p.id DESC LIMIT 1`).bind(photo.album_id, photo.album_position, photo.id)
      .first<Pick<Photo, 'slug' | 'title'>>(),
    env.DB.prepare(`SELECT ${columns} FROM public_photos p WHERE p.album_id = ?1
      AND (p.album_position, p.id) > (?2, ?3)
      ORDER BY p.album_position, p.id LIMIT 1`).bind(photo.album_id, photo.album_position, photo.id)
      .first<Pick<Photo, 'slug' | 'title'>>(),
  ]);
  return { newer, older };
}

export async function albumPhotos(id: string, admin = false) {
  const { results } = await env.DB.prepare(`${photoSelect(admin ? 'photos' : 'public_photos')}
    WHERE p.album_id = ? ORDER BY p.album_position, p.id`).bind(id).all<Photo>();
  return results;
}

export function adminPhoto(id: string) {
  return env.DB.prepare(`${photoSelect('photos')} WHERE p.id = ?`).bind(id).first<Photo>();
}

export function imageKey(id: string, variant: Variant) {
  return `${id}/${variant}.webp`;
}

export function originalKey(id: string) {
  return `${id}/original`;
}

/** Categorias com contagens de álbuns e uma imagem de capa para o painel. */
export async function categorySummaries() {
  const { results } = await env.DB.prepare(`SELECT c.*,
      (SELECT COUNT(*) FROM albums a WHERE a.category_id = c.id) AS total,
      (SELECT COUNT(DISTINCT p.album_id) FROM public_photos p WHERE p.category_id = c.id) AS published,
      (SELECT json_object('id', p.id, 'width', p.width, 'height', p.height) FROM photos p
        WHERE p.category_id = c.id AND p.status != 'deleting'
        ORDER BY p.created_at DESC, p.id DESC LIMIT 1) AS cover
    FROM categories c ORDER BY c.name`)
    .all<Category & { total: number; published: number; cover: string | null }>();
  return results.map((row) => ({ ...row, cover: row.cover ? JSON.parse(row.cover) as { id: string; width: number; height: number } : null }));
}

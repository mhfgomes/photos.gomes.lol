import { env } from 'cloudflare:workers';
import type { Album, AlbumSummary } from './photo';

const columns = 'a.*, c.name AS category_name, c.slug AS category_slug';
const albumSelect = `SELECT ${columns} FROM albums a JOIN categories c ON c.id = a.category_id`;

export async function listAlbums({ admin = false, category = '' } = {}) {
  const photos = admin ? 'photos' : 'public_photos';
  const visible = admin ? '' : "AND a.status = 'published' AND EXISTS (SELECT 1 FROM public_photos WHERE album_id = a.id)";
  const { results } = await env.DB.prepare(`SELECT ${columns},
    (SELECT COUNT(*) FROM ${photos} p WHERE p.album_id = a.id) AS total,
    (SELECT json_object('id', p.id, 'width', p.width, 'height', p.height, 'alt', p.alt)
      FROM ${photos} p WHERE p.album_id = a.id AND p.status != 'deleting'
      ORDER BY p.album_position, p.id LIMIT 1) AS cover
    FROM albums a JOIN categories c ON c.id = a.category_id
    WHERE (?1 = '' OR c.slug = ?1) ${visible}
    ORDER BY ${admin ? 'a.created_at' : 'a.published_at'} DESC, a.id DESC`)
    .bind(category).all<Omit<AlbumSummary, 'cover'> & { cover: string | null }>();
  return results.map(({ cover, ...album }): AlbumSummary => ({ ...album, cover: cover ? JSON.parse(cover) : null }));
}

export function adminAlbum(id: string) {
  return env.DB.prepare(`${albumSelect} WHERE a.id = ?`).bind(id).first<Album>();
}

export function publishedAlbum(slug: string) {
  return env.DB.prepare(`${albumSelect} WHERE a.slug = ? AND a.status = 'published'`).bind(slug).first<Album>();
}

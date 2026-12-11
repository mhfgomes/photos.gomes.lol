import { env } from 'cloudflare:workers';
import type {
  Equipment, EquipmentGalleryOption, EquipmentGalleryPhoto, EquipmentImage, EquipmentIndexEntry, EquipmentLink, EquipmentWithPhotos,
} from './equipment';

type EquipmentRow = Omit<EquipmentWithPhotos, 'images' | 'galleryPhotos' | 'specs'> & { specs: string };
type LinkedPhoto = EquipmentGalleryPhoto & { equipment_id: string };

export function equipmentStoragePrefix(id: string) {
  return `equipment/${id}`;
}

async function loadEquipment(admin: boolean, id?: string): Promise<EquipmentWithPhotos[]> {
  const visibility = admin ? '1 = 1' : 'e.deleting = 0';
  const publicImages = admin ? visibility : `${visibility} AND i.deleting = 0`;
  const photoVisibility = admin ? "p.status != 'deleting'" : "e.deleting = 0";
  const byId = id ? 'AND e.id = ?1' : '';
  const prepare = (sql: string) => {
    const query = env.DB.prepare(sql);
    return id ? query.bind(id) : query;
  };
  const [equipment, images, photos] = await env.DB.batch<EquipmentRow | EquipmentImage | LinkedPhoto>([
    prepare(`SELECT e.* FROM equipment e WHERE ${visibility} ${byId} ORDER BY e.sort_order, e.name, e.id`),
    prepare(`SELECT i.id, i.equipment_id, i.alt, i.width, i.height, i.deleting,
      i.provenance, i.credit, i.source_url
      FROM equipment_images i JOIN equipment e ON e.id = i.equipment_id
      WHERE ${publicImages} ${byId} ORDER BY i.sort_order, i.created_at, i.id`),
    prepare(`SELECT l.equipment_id, p.id, p.slug, p.title, p.alt, p.width, p.height, p.status
      FROM equipment_gallery_photos l JOIN equipment e ON e.id = l.equipment_id
      JOIN ${admin ? 'photos' : 'public_photos'} p ON p.id = l.photo_id WHERE ${photoVisibility} ${byId}
      ORDER BY p.published_at DESC, p.created_at DESC, p.id DESC`),
  ]);
  const items = new Map((equipment.results as EquipmentRow[]).map((item) => [
    item.id, {
      ...item, specs: JSON.parse(item.specs) as Equipment['specs'],
      images: [] as EquipmentImage[], galleryPhotos: [] as EquipmentGalleryPhoto[],
    },
  ]));
  for (const image of images.results as EquipmentImage[]) items.get(image.equipment_id)?.images.push(image);
  for (const { equipment_id, ...photo } of photos.results as LinkedPhoto[]) {
    items.get(equipment_id)?.galleryPhotos.push(photo);
  }
  return [...items.values()];
}

export function listEquipment(admin = false) {
  return loadEquipment(admin);
}

export async function publishedEquipment(id: string) {
  const [item] = await loadEquipment(false, id);
  return item ?? null;
}

export async function equipmentIndex(): Promise<EquipmentIndexEntry[]> {
  const { results } = await env.DB.prepare(`SELECT e.id, e.kind, e.name, e.description, e.collection_status,
    e.specs, e.spec_source_url,
    i.id AS cover_id, i.alt AS cover_alt, i.width AS cover_width, i.height AS cover_height,
    (SELECT COUNT(*) FROM equipment_gallery_photos l JOIN public_photos p ON p.id = l.photo_id
      WHERE l.equipment_id = e.id) AS galleryPhotoCount
    FROM equipment e LEFT JOIN equipment_images i ON i.id = (
      SELECT id FROM equipment_images WHERE equipment_id = e.id AND deleting = 0 ORDER BY sort_order, created_at, id LIMIT 1
    ) WHERE e.deleting = 0 ORDER BY e.sort_order, e.name, e.id`).all<Omit<Equipment, 'specs'> & {
      specs: string;
      cover_id: string | null; cover_alt: string; cover_width: number; cover_height: number; galleryPhotoCount: number;
    }>();
  return results.map(({ cover_id, cover_alt, cover_width, cover_height, specs, ...item }) => ({
    ...item, specs: JSON.parse(specs) as Equipment['specs'],
    cover: cover_id ? { id: cover_id, alt: cover_alt, width: cover_width, height: cover_height } : null,
  }));
}

export async function equipmentForPhoto(photoId: string) {
  const { results } = await env.DB.prepare(`SELECT e.id, e.kind, e.name
    FROM equipment_gallery_photos l JOIN equipment e ON e.id = l.equipment_id
    JOIN public_photos p ON p.id = l.photo_id
    WHERE l.photo_id = ? AND e.deleting = 0 ORDER BY e.name`)
    .bind(photoId).all<EquipmentLink>();
  return results;
}

/** Fotografias que se podem associar, com a câmara e a objetiva do EXIF para sugerir as que batem certo. */
export async function equipmentGalleryOptions() {
  const { results } = await env.DB.prepare(`SELECT p.id, p.slug, p.title, p.alt, p.width, p.height, p.camera, p.lens,
    CASE WHEN a.status = 'published' THEN p.status ELSE 'draft' END AS status
    FROM photos p JOIN albums a ON a.id = p.album_id
    WHERE p.status != 'deleting' ORDER BY p.created_at DESC, p.id DESC`).all<EquipmentGalleryOption>();
  return results;
}

export async function adminEquipment(id: string) {
  const [item] = await loadEquipment(true, id);
  return item ?? null;
}

export function visibleEquipmentImage(id: string) {
  return env.DB.prepare(`SELECT i.id FROM equipment_images i JOIN equipment e ON e.id = i.equipment_id
    WHERE i.id = ? AND i.deleting = 0 AND e.deleting = 0`).bind(id).first<{ id: string }>();
}

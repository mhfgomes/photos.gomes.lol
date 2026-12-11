// Tipos e utilitários sem acesso a bindings, partilhados pelo servidor e pelos componentes React.

export interface Category {
  id: string;
  slug: string;
  name: string;
}

export const technicalFields = [
  ['camera', 'Câmara'],
  ['lens', 'Objetiva'],
  ['aperture', 'Abertura'],
  ['focal_length', 'Distância focal'],
  ['shutter', 'Velocidade do obturador'],
  ['iso', 'ISO'],
] as const;

export type TechnicalField = (typeof technicalFields)[number][0];

export interface Photo extends Record<TechnicalField, string> {
  id: string;
  slug: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  album_id: string;
  album_position: number;
  title: string;
  alt: string;
  width: number;
  height: number;
  status: 'draft' | 'published' | 'deleting';
  created_at: string;
  published_at: string | null;
}

export interface Album {
  id: string;
  slug: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  title: string;
  description: string;
  status: 'draft' | 'published';
  published_at: string | null;
}

export interface AlbumSummary extends Album {
  total: number;
  cover: Pick<Photo, 'id' | 'alt' | 'width' | 'height'> | null;
}

export function albumCount(count: number) {
  return count === 1 ? '1 álbum' : `${count} álbuns`;
}

export const statusLabels: Record<Photo['status'], string> = {
  draft: 'Rascunho',
  published: 'Publicada',
  deleting: 'A aguardar eliminação',
};

export const variants = ['grelha', 'detalhe'] as const;
export type Variant = (typeof variants)[number];
export const maxOriginalBytes = 45 * 1024 * 1024;
export const maxVariantBytes = 5 * 1024 * 1024;

export function photoImage(id: string, variant: Variant, admin = false) {
  return `${admin ? '/admin' : ''}/imagens/${id}/${variant}.webp`;
}

export function slugify(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100).replace(/-$/, '');
}

function parseDate(value: string | null) {
  if (!value) return null;
  const date = new Date(`${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** «março de 2026» */
export function monthYear(value: string | null) {
  const date = parseDate(value);
  return date ? new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric', timeZone: 'Europe/Lisbon' }).format(date) : '';
}

/** «10 de dezembro de 2026» */
export function shortDate(value: string | null) {
  const date = parseDate(value);
  return date ? new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Lisbon' }).format(date) : '';
}

export function orientation(photo: Pick<Photo, 'width' | 'height'>) {
  const ratio = photo.width / photo.height;
  return ratio < 0.95 ? 'portrait' : ratio > 1.05 ? 'landscape' : 'square';
}

export function photoCount(count: number) {
  return count === 1 ? '1 fotografia' : `${count} fotografias`;
}

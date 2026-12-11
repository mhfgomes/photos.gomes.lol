import { slugify, type Photo, type Variant } from './photo';

export const equipmentKinds = [
  { value: 'camera', label: 'Câmara', heading: 'Câmaras' },
  { value: 'lens', label: 'Objetiva', heading: 'Objetivas' },
  { value: 'accessory', label: 'Acessório', heading: 'Acessórios' },
] as const;

export type EquipmentKind = (typeof equipmentKinds)[number]['value'];

export const collectionStatusLabels = {
  current: 'Na coleção',
  former: 'Já não faz parte da coleção',
} as const;

export type CollectionStatus = keyof typeof collectionStatusLabels;

export const equipmentImageProvenanceLabels = {
  own: 'Foto própria',
  illustrative: 'Foto ilustrativa',
  third_party: 'Foto de terceiros',
} as const;

export type EquipmentImageProvenance = keyof typeof equipmentImageProvenanceLabels;

export interface EquipmentSpec {
  label: string;
  value: string;
}

export interface Equipment {
  id: string;
  kind: EquipmentKind;
  name: string;
  description: string;
  collection_status: CollectionStatus;
  specs: EquipmentSpec[];
  spec_source_url: string;
}

export interface EquipmentImage {
  id: string;
  equipment_id: string;
  alt: string;
  width: number;
  height: number;
  deleting: 0 | 1;
  provenance: EquipmentImageProvenance;
  credit: string;
  source_url: string;
}

export type EquipmentGalleryPhoto = Pick<Photo, 'id' | 'slug' | 'title' | 'alt' | 'width' | 'height' | 'status'>;

/** Opção no seletor do painel: inclui a câmara e a objetiva lidas do EXIF. */
export type EquipmentGalleryOption = EquipmentGalleryPhoto & Pick<Photo, 'camera' | 'lens'>;

export interface EquipmentWithPhotos extends Equipment {
  deleting: 0 | 1;
  images: EquipmentImage[];
  galleryPhotos: EquipmentGalleryPhoto[];
}

export type EquipmentLink = Pick<Equipment, 'id' | 'kind' | 'name'>;

export interface EquipmentIndexEntry extends Equipment {
  cover: Pick<EquipmentImage, 'id' | 'alt' | 'width' | 'height'> | null;
  galleryPhotoCount: number;
}

export function equipmentPath(item: EquipmentLink) {
  return `/equipamento/${slugify(item.name) || 'equipamento'}-${item.id}`;
}

export function equipmentIdFromPath(path: string | undefined) {
  return path?.match(/(?:^|-)([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i)?.[1].toLowerCase();
}

export function equipmentPhotoNavigation(
  photo: Pick<Photo, 'camera' | 'lens'>,
  linked: EquipmentLink[],
  fromId: string | null,
) {
  function match(kind: 'camera' | 'lens', name: string) {
    const items = linked.filter((item) => item.kind === kind);
    if (items.length <= 1) return items[0];
    const model = slugify(name);
    const matches = items.filter((item) => slugify(item.name) === model);
    return matches.length === 1 ? matches[0] : undefined;
  }

  return {
    camera: match('camera', photo.camera),
    lens: match('lens', photo.lens),
    accessories: linked.filter(({ kind }) => kind === 'accessory'),
    back: linked.find(({ id }) => id === fromId),
  };
}

export type EquipmentPhotoNavigation = ReturnType<typeof equipmentPhotoNavigation>;

export function equipmentImage(id: string, variant: Variant) {
  return `/equipamento/imagens/${id}/${variant}.webp`;
}

export const equipmentNameLimit = 120;
export const equipmentDescriptionLimit = 1000;
export const equipmentImageCreditLimit = 250;
export const equipmentImageSourceLimit = 2048;
export const equipmentSpecLimit = 24;
export const equipmentSpecLabelLimit = 60;
export const equipmentSpecValueLimit = 180;

export function equipmentKindLabel(kind: EquipmentKind) {
  return equipmentKinds.find(({ value }) => value === kind)!;
}

/** «3 fotos, 12 da galeria»: as fotos do próprio equipamento e as fotografias associadas. */
export function equipmentPhotoCounts(own: number, gallery: number) {
  const parts = [
    own > 0 && `${own} ${own === 1 ? 'foto' : 'fotos'}`,
    gallery > 0 && `${gallery} da galeria`,
  ].filter(Boolean);
  return parts.join(', ');
}

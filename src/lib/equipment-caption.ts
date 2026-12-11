import { equipmentImageProvenanceLabels, type EquipmentImage } from './equipment';

export interface EquipmentImageCaption {
  /** «Foto ilustrativa» ou «Foto de terceiros»; vazio para fotos próprias. */
  label: string;
  /** Texto do crédito, ou o domínio da fonte quando só há ligação. */
  credit: string;
  href: string;
  /** «Fonte» quando há ligação, «Crédito» quando é só texto. */
  prefix: 'Fonte' | 'Crédito';
}

/** Legenda discreta de uma foto do equipamento, ou `null` quando não há nada a dizer. */
export function equipmentImageCaption(
  image: Pick<EquipmentImage, 'provenance' | 'credit' | 'source_url'>,
): EquipmentImageCaption | null {
  const label = image.provenance === 'own' ? '' : equipmentImageProvenanceLabels[image.provenance] ?? '';
  const href = image.source_url;
  const credit = image.credit || (href ? URL.parse(href)?.hostname.replace(/^www\./, '') ?? href : '');
  if (!label && !credit) return null;
  return { label, credit, href, prefix: href ? 'Fonte' : 'Crédito' };
}

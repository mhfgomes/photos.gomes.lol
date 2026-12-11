import type { APIRoute } from 'astro';
import { equipmentStoragePrefix, visibleEquipmentImage } from '../../../../lib/equipment-store';
import { variants } from '../../../../lib/photo';
import { serveWebp } from '../../../../lib/serve-image';

export const GET: APIRoute = async ({ params }) => {
  const { id } = params;
  const variant = variants.find((name) => `${name}.webp` === params.variant);
  if (!id || !variant || !await visibleEquipmentImage(id)) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return serveWebp(equipmentStoragePrefix(id), variant);
};

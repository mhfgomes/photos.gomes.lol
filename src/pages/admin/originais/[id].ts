import type { APIRoute } from 'astro';
import { adminPhoto } from '../../../lib/gallery';
import { serveOriginal } from '../../../lib/serve-original';

export const GET: APIRoute = async ({ params }) => {
  const photo = params.id && await adminPhoto(params.id);
  if (!photo || photo.status === 'deleting') return new Response(null, { status: 404 });

  return serveOriginal(photo.id);
};

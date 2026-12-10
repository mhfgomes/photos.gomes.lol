import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { adminPhoto, originalKey } from '../../../lib/gallery';

export const GET: APIRoute = async ({ params }) => {
  const photo = params.id && await adminPhoto(params.id);
  if (!photo || photo.status === 'deleting') return new Response(null, { status: 404 });

  const original = await env.PHOTOS.get(originalKey(photo.id));
  if (!original) return new Response(null, { status: 404 });

  const filename = encodeURIComponent(original.customMetadata?.filename || 'original')
    .replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);

  return new Response(original.body, {
    headers: {
      'Content-Disposition': `attachment; filename*=UTF-8''${filename}`,
      'Content-Length': String(original.size),
      'Content-Type': 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

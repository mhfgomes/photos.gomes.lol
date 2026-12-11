import type { APIContext } from 'astro';
import { env } from 'cloudflare:workers';
import { imageKey, variants, type Variant } from './gallery';

const headers = { 'Cache-Control': 'no-store' };
const missing = () => new Response(null, { status: 404, headers });

export async function serveImage({ params }: APIContext, admin = false) {
  const { id } = params;
  const variant = variants.find((name) => `${name}.webp` === params.variant);
  if (!id || !variant) return missing();

  const photo = await env.DB.prepare('SELECT status FROM photos WHERE id = ?')
    .bind(id).first<{ status: string }>();
  if (!photo || photo.status === 'deleting' || (photo.status !== 'published' && !admin)) {
    return missing();
  }

  return serveWebp(id, variant);
}

export async function serveWebp(prefix: string, variant: Variant) {
  const object = await env.PHOTOS.get(imageKey(prefix, variant));
  if (!object) return missing();

  return new Response(object.body, {
    headers: {
      ...headers,
      'Content-Type': 'image/webp',
      'Content-Length': String(object.size),
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

import { env } from 'cloudflare:workers';
import { originalKey } from './gallery';

export async function serveOriginal(prefix: string) {
  const original = await env.PHOTOS.get(originalKey(prefix));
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
}

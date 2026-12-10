import { defineMiddleware } from 'astro:middleware';
import { isAdmin } from './lib/access';

export const onRequest = defineMiddleware(async ({ request, url }, next) => {
  if (url.pathname !== '/admin' && !url.pathname.startsWith('/admin/')) return next();

  if (!(await isAdmin(request))) {
    return new Response('Acesso reservado.', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) {
    return new Response('Pedido inválido.', { status: 403 });
  }

  const response = await next();
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Robots-Tag', 'noindex');
  return response;
});

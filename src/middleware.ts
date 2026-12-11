import { defineMiddleware } from 'astro:middleware';
import { isAdmin } from './lib/access';
import { authenticateClerk, clerkConfig, clerkEnabled, clerkSignInPath, isClerkSignIn } from './lib/clerk';

function privateResponse(response: Response) {
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Robots-Tag', 'noindex');
  return response;
}

export const onRequest = defineMiddleware(async ({ request, url, site, locals }, next) => {
  if (url.pathname !== '/admin' && !url.pathname.startsWith('/admin/')) return next();

  if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) {
    return privateResponse(new Response('Pedido inválido.', { status: 403 }));
  }

  if (!clerkEnabled()) {
    return privateResponse(await isAdmin(request) ? await next() : new Response('Acesso reservado.', { status: 403 }));
  }

  const config = clerkConfig();
  if (!config) return privateResponse(new Response('Autenticação indisponível.', { status: 503 }));

  const pageRequest = (request.method === 'GET' || request.method === 'HEAD')
    && (request.headers.get('Sec-Fetch-Dest') === 'document' || request.headers.get('Accept')?.includes('text/html'));
  const signIn = isClerkSignIn(url.pathname);
  const origin = import.meta.env.DEV ? url.origin : (site?.origin ?? url.origin);
  const state = await authenticateClerk(request, config, origin).catch(() => null);
  if (!state) return privateResponse(new Response('Autenticação indisponível.', { status: 503 }));
  if (state.status === 'handshake' && (pageRequest || signIn) && state.headers.has('Location')) {
    return privateResponse(new Response(null, { status: 307, headers: state.headers }));
  }

  const auth = state.toAuth();
  locals.clerkAdmin = !auth?.isAuthenticated ? 'anonymous' : auth.userId === config.ownerId ? 'owner' : 'other';
  if (signIn || locals.clerkAdmin === 'owner') {
    const response = privateResponse(await next());
    for (const cookie of state.headers.getSetCookie()) response.headers.append('Set-Cookie', cookie);
    return response;
  }

  if (pageRequest) {
    const target = new URL(clerkSignInPath, url);
    target.searchParams.set('voltar', url.pathname + url.search);
    return privateResponse(new Response(null, { status: 302, headers: { Location: target.pathname + target.search } }));
  }
  return privateResponse(new Response('Acesso reservado.', { status: locals.clerkAdmin === 'other' ? 403 : 401 }));
});

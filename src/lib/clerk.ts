import { env } from 'cloudflare:workers';
import { createClerkClient } from '@clerk/backend';

export const clerkSignInPath = '/admin/entrar';

export function clerkEnabled() {
  return env.ADMIN_AUTH_PROVIDER === 'clerk';
}

export function clerkConfig() {
  const publishableKey = env.CLERK_PUBLISHABLE_KEY;
  const ownerId = env.CLERK_ADMIN_USER_ID;
  if (!publishableKey || !env.CLERK_SECRET_KEY
    || (!ownerId && !import.meta.env.DEV) || (ownerId && !/^user_[a-zA-Z0-9]+$/.test(ownerId))) return null;

  const match = publishableKey.match(/^pk_(test|live)_([A-Za-z0-9+/=]+)$/);
  if (!match) return null;

  try {
    const frontend = atob(match[2]).match(/^([a-z0-9.-]+)\$$/i)?.[1];
    if (!frontend || (!import.meta.env.DEV && match[1] !== 'live')) return null;
    return { publishableKey, ownerId, frontend: `https://${frontend}` };
  } catch {
    return null;
  }
}

export function isClerkSignIn(path: string) {
  return path === clerkSignInPath || path.startsWith(`${clerkSignInPath}/`);
}

export function clerkReturnPath(value: string | null, origin: string) {
  const url = value && URL.parse(value, origin);
  if (!url || url.origin !== origin || isClerkSignIn(url.pathname)
    || (url.pathname !== '/admin' && !url.pathname.startsWith('/admin/'))) return '/admin';
  return url.pathname + url.search;
}

export function authenticateClerk(request: Request, config: NonNullable<ReturnType<typeof clerkConfig>>, origin: string) {
  return createClerkClient({
    publishableKey: config.publishableKey,
    secretKey: env.CLERK_SECRET_KEY,
  }).authenticateRequest(request, {
    jwtKey: env.CLERK_JWT_KEY,
    issuer: config.frontend,
    authorizedParties: [origin],
  });
}

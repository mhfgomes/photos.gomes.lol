import { env } from 'cloudflare:workers';
import { createRemoteJWKSet, jwtVerify } from 'jose';

let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

export async function isAdmin(request: Request) {
  if (import.meta.env.DEV) {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(request.url).hostname);
  }

  const teamDomain = env.ACCESS_TEAM_DOMAIN;
  const audience = env.ACCESS_AUD;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!teamDomain || !audience || !token || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(teamDomain)) {
    return false;
  }

  const issuer = `https://${teamDomain}`;
  try {
    keys ??= createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
    await jwtVerify(token, keys, { issuer, audience, algorithms: ['RS256'] });
    return true;
  } catch {
    return false;
  }
}

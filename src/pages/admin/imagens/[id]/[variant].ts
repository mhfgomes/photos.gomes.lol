import type { APIRoute } from 'astro';
import { serveImage } from '../../../../lib/serve-image';

export const GET: APIRoute = (context) => serveImage(context, true);

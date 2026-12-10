import type { APIRoute } from 'astro';
import { manage } from '../../lib/manage';
import { maxOriginalBytes, maxVariantBytes } from '../../lib/photo';

const maxFormBytes = maxOriginalBytes + 2 * maxVariantBytes + 1024 * 1024;

export const POST: APIRoute = async ({ request, redirect }) => {
  const json = request.headers.get('Accept') === 'application/json';
  let error = 'O formulário é inválido ou excede o tamanho permitido.';
  if (Number(request.headers.get('Content-Length')) <= maxFormBytes) {
    try {
      error = await manage(await request.formData()) ?? '';
    } catch (cause) {
      console.error('Erro ao ler o pedido do painel', cause);
    }
  }

  if (json) return Response.json({ error }, { status: error ? 400 : 200 });
  return redirect(error ? `/admin?erro=${encodeURIComponent(error)}` : '/admin?guardado=1', 303);
};

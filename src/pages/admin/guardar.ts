import type { APIRoute } from 'astro';
import { manage } from '../../lib/manage';
import { maxOriginalBytes, maxVariantBytes } from '../../lib/photo';

const maxFormBytes = maxOriginalBytes + 2 * maxVariantBytes + 1024 * 1024;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Para onde volta cada ação: a área onde o pedido começou, com a mensagem certa. */
function destination(form: FormData | null, error: string) {
  const action = String(form?.get('action') ?? '');
  const id = String(form?.get('id') ?? '');
  const photoPage = uuid.test(id) ? `/admin/${id}` : '/admin';
  const [failure, success] = ({
    'add-photo': ['/admin/nova', '/admin?guardado=foto-adicionada'],
    'edit-photo': [photoPage, '/admin?guardado=foto-guardada'],
    'delete-photo': [photoPage, '/admin?guardado=foto-apagada'],
    'save-category': ['/admin/categorias',
      `/admin/categorias?guardado=${id ? 'categoria-renomeada' : 'categoria-criada'}`],
    'delete-category': ['/admin/categorias', '/admin/categorias?guardado=categoria-removida'],
  } as Record<string, [string, string]>)[action] ?? ['/admin', '/admin?guardado=1'];
  return error ? `${failure}?erro=${encodeURIComponent(error)}` : success;
}

export const POST: APIRoute = async ({ request, redirect }) => {
  const json = request.headers.get('Accept') === 'application/json';
  let error = 'O formulário é inválido ou excede o tamanho permitido.';
  let form: FormData | null = null;
  if (Number(request.headers.get('Content-Length')) <= maxFormBytes) {
    try {
      form = await request.formData();
      error = await manage(form) ?? '';
    } catch (cause) {
      console.error('Erro ao ler o pedido do painel', cause);
    }
  }

  if (json) return Response.json({ error }, { status: error ? 400 : 200 });
  return redirect(destination(form, error), 303);
};

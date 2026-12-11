import type { APIRoute } from 'astro';
import { manage } from '../../lib/manage';
import { maxOriginalBytes, maxVariantBytes } from '../../lib/photo';

const maxFormBytes = maxOriginalBytes + 2 * maxVariantBytes + 1024 * 1024;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function withMessage(path: string, key: 'erro' | 'guardado', message: string) {
  return `${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(message)}`;
}

/** Para onde volta cada ação: a área onde o pedido começou, com a mensagem certa. */
function destination(form: FormData | null, error: string) {
  const action = String(form?.get('action') ?? '');
  const id = String(form?.get('id') ?? '');
  const photoPage = uuid.test(id) ? `/admin/${id}` : '/admin';
  const equipmentPage = '/admin/equipamento';
  const equipmentItem = uuid.test(id) ? `${equipmentPage}?item=${id}` : equipmentPage;
  const [failure, success] = ({
    'add-photo': ['/admin/nova', '/admin?guardado=foto-adicionada'],
    'edit-photo': [photoPage, '/admin?guardado=foto-guardada'],
    'delete-photo': [photoPage, '/admin?guardado=foto-apagada'],
    'save-category': ['/admin/categorias',
      `/admin/categorias?guardado=${id ? 'categoria-renomeada' : 'categoria-criada'}`],
    'delete-category': ['/admin/categorias', '/admin/categorias?guardado=categoria-removida'],
    'save-equipment': ['/admin/equipamento',
      `/admin/equipamento?guardado=${id ? 'equipamento-guardado' : 'equipamento-adicionado'}`],
    'delete-equipment': ['/admin/equipamento', '/admin/equipamento?guardado=equipamento-removido'],
    'reorder-equipment': [equipmentPage, withMessage(equipmentPage, 'guardado', 'equipamento-reordenado')],
    'save-equipment-links': [equipmentItem, withMessage(equipmentItem, 'guardado', 'fotografias-associadas')],
    'add-equipment-image': [equipmentItem, withMessage(equipmentItem, 'guardado', 'imagem-adicionada')],
    'edit-equipment-image': [equipmentItem, withMessage(equipmentItem, 'guardado', 'imagem-atualizada')],
    'delete-equipment-image': [equipmentItem, withMessage(equipmentItem, 'guardado', 'imagem-removida')],
  } as Record<string, [string, string]>)[action] ?? ['/admin', '/admin?guardado=1'];
  return error ? withMessage(failure, 'erro', error) : success;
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

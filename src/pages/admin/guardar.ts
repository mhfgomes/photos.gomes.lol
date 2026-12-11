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
  const item = (view: string) => (uuid.test(id) ? `${equipmentPage}/${id}?vista=${view}` : equipmentPage);
  const kind = String(form?.get('kind') ?? '');
  // A lista volta com os mesmos filtros depois de ordenar.
  const filters = String(form?.get('lista') ?? '');
  const listPage = /^\?[\w=&%.+~-]{0,300}$/.test(filters) ? `${equipmentPage}${filters}` : equipmentPage;
  const created = String(form?.get('created') ?? '');
  const album = String(form?.get('album') ?? '');
  const albumPage = (albumId: string) => uuid.test(albumId) ? `/admin/album/${albumId}` : '/admin';
  const newPage = `${equipmentPage}/novo${/^[a-z]{1,20}$/.test(kind) ? `?tipo=${kind}` : ''}`;
  // «Adicionar e criar outro» volta ao formulário com o mesmo tipo; senão abre o equipamento criado.
  const afterCreate = form?.get('depois') === 'outro' || !uuid.test(created)
    ? withMessage(`${newPage}${uuid.test(created) ? `${newPage.includes('?') ? '&' : '?'}criado=${created}` : ''}`,
      'guardado', 'equipamento-adicionado')
    : withMessage(`${equipmentPage}/${created}?vista=fotos`, 'guardado', 'equipamento-adicionado');
  const [failure, success] = ({
    'save-album': id ? [albumPage(id), withMessage(albumPage(id), 'guardado', 'album-guardado')]
      : ['/admin/nova', withMessage(albumPage(created), 'guardado', 'album-criado')],
    'delete-album': [albumPage(id), '/admin?guardado=album-apagado'],
    'add-photo': [albumPage(album), withMessage(albumPage(album), 'guardado', 'foto-adicionada')],
    'edit-photo': [photoPage, withMessage(photoPage, 'guardado', 'foto-guardada')],
    'delete-photo': [photoPage, withMessage(albumPage(album), 'guardado', 'foto-apagada')],
    'save-category': ['/admin/categorias',
      `/admin/categorias?guardado=${id ? 'categoria-renomeada' : 'categoria-criada'}`],
    'delete-category': ['/admin/categorias', '/admin/categorias?guardado=categoria-removida'],
    'save-equipment': id
      ? [item('dados'), withMessage(item('dados'), 'guardado', 'equipamento-guardado')]
      : [newPage, afterCreate],
    'save-equipment-specs': [item('especificacoes'), withMessage(item('especificacoes'), 'guardado', 'especificacoes-guardadas')],
    'delete-equipment': [equipmentPage, withMessage(equipmentPage, 'guardado', 'equipamento-removido')],
    'reorder-equipment': [listPage, withMessage(listPage, 'guardado', 'equipamento-reordenado')],
    'save-equipment-links': [item('fotos'), withMessage(item('fotos'), 'guardado', 'fotografias-associadas')],
    'add-equipment-image': [item('fotos'), withMessage(item('fotos'), 'guardado', 'imagem-adicionada')],
    'edit-equipment-image': [item('fotos'), withMessage(item('fotos'), 'guardado', 'imagem-atualizada')],
    'delete-equipment-image': [item('fotos'), withMessage(item('fotos'), 'guardado', 'imagem-removida')],
    'reorder-equipment-images': [item('fotos'), withMessage(item('fotos'), 'guardado', 'fotos-reordenadas')],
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

  const location = destination(form, error);
  if (json) {
    // These actions can leave a removal to finish or require a fresh list before retrying.
    const action = form?.get('action');
    const updateOnFailure = action === 'delete-photo' || action === 'delete-equipment'
      || action === 'delete-equipment-image' || action === 'reorder-equipment' || action === 'reorder-equipment-images';
    return Response.json({ error, location: !error || updateOnFailure ? location : null }, { status: error ? 400 : 200 });
  }
  return redirect(location, 303);
};

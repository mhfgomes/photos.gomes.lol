import { navigate } from 'astro:transitions/client';

let saving = false;

/** Envia um formulário do painel e devolve o endereço da vista atualizada, sem navegar. */
export async function sendAdminForm(data: FormData) {
  const response = await fetch('/admin/guardar', {
    method: 'POST', headers: { Accept: 'application/json' }, body: data, redirect: 'manual',
  });
  if (response.status === 401 || response.type === 'opaqueredirect') {
    throw new Error('A sessão expirou. Entra no painel noutra aba e tenta novamente.');
  }
  if (response.status === 403) throw new Error('Sem autorização para guardar.');
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Não foi possível guardar. Tenta novamente.');
  }
  const { error, location } = await response.json() as { error?: string; location?: string | null };
  if (!location) throw new Error(error || 'Não foi possível guardar. Tenta novamente.');
  if (error) throw Object.assign(new Error(error), { location });
  return location;
}

/** Mostra a vista atualizada sem recarregar a página. Na mesma vista, mantém a posição de scroll. */
export async function showAdminView(location: string) {
  const target = new URL(location, window.location.origin);
  const sameView = target.pathname === window.location.pathname;
  const scroll = { left: window.scrollX, top: window.scrollY, behavior: 'instant' } as const;
  const restoreScroll = () => {
    if (window.location.pathname === target.pathname) window.scrollTo(scroll);
  };
  if (sameView) document.addEventListener('astro:after-swap', restoreScroll);
  try {
    await navigate(target.href, { history: sameView ? 'replace' : 'push' });
  } finally {
    document.removeEventListener('astro:after-swap', restoreScroll);
  }
}

/** Save first, then let Astro fetch the updated view without resubmitting the POST. */
export async function saveAdminForm(form: HTMLFormElement, data: FormData) {
  if (!form.isConnected || form.getAttribute('aria-busy') === 'true') return;
  if (saving) throw new Error('Já está uma alteração a ser guardada. Aguarda e tenta novamente.');
  // Guardar refaz a vista: o que estiver por guardar noutra secção perde-se, por isso pergunta antes.
  if (!await confirmLeave(form)) return;
  saving = true;
  form.setAttribute('aria-busy', 'true');
  try {
    let location: string;
    try {
      location = await sendAdminForm(data);
    } catch (error) {
      // Algumas falhas (remoções a meio, listas desatualizadas) mostram a vista atualizada com o erro.
      const fallback = (error as { location?: string }).location;
      if (fallback && form.isConnected) await showAdminView(fallback);
      throw error;
    }
    if (!form.isConnected) return;
    form.removeAttribute('data-dirty');
    await showAdminView(location);
  } finally {
    saving = false;
    form.removeAttribute('aria-busy');
  }
}

export function adminSaveError(error: unknown) {
  return error instanceof TypeError ? 'Falhou a ligação ao painel. Confirma se a alteração foi guardada antes de tentar novamente.'
    : error instanceof Error ? error.message : 'Não foi possível guardar. Tenta novamente.';
}

/* ---------- Alterações por guardar ---------- */

/** Formulários com alterações por guardar, marcados com `data-dirty` e um nome em `data-dirty-label`. */
function dirtyForms(except?: Element | null) {
  return [...document.querySelectorAll<HTMLElement>('[data-dirty="true"]')]
    .filter((element) => element !== except && element.isConnected);
}

export function hasUnsavedChanges(except?: Element | null) {
  return dirtyForms(except).length > 0;
}

/**
 * Pergunta num diálogo do painel se as alterações podem ser descartadas. Resolve `true` para continuar.
 * Usa o `<dialog>` do layout; sem ele, recorre ao `confirm` do browser.
 */
export function confirmDiscard({
  title = 'Descartar as alterações?',
  description = 'O que mudaste ainda não foi guardado e perde-se.',
  confirmLabel = 'Descartar',
  cancelLabel = 'Continuar a editar',
}: { title?: string; description?: string; confirmLabel?: string; cancelLabel?: string } = {}): Promise<boolean> {
  const dialog = document.querySelector<HTMLDialogElement>('dialog[data-admin-confirm]');
  if (!dialog || dialog.open) return Promise.resolve(window.confirm(`${title}\n${description}`));
  const returnFocus = document.activeElement as HTMLElement | null;
  dialog.querySelector('[data-confirm-title]')!.textContent = title;
  dialog.querySelector('[data-confirm-description]')!.textContent = description;
  dialog.querySelector('[data-confirm-accept]')!.textContent = confirmLabel;
  dialog.querySelector('[data-confirm-cancel]')!.textContent = cancelLabel;
  dialog.returnValue = '';
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'sim');
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[data-confirm-cancel]')?.focus();
  });
}

function inSection(name: string) {
  return /^(o|a|os|as) /.test(name) ? `n${name}` : `em ${name}`;
}

/** Antes de sair da vista: só pergunta se houver alterações por guardar fora de `except`. */
export async function confirmLeave(except?: Element | null) {
  const pending = dirtyForms(except);
  if (!pending.length) return true;
  const names = [...new Set(pending.map((element) => element.dataset.dirtyLabel).filter((name): name is string => Boolean(name)))];
  return confirmDiscard({
    title: 'Sair sem guardar?',
    description: names.length
      ? `Há alterações por guardar ${new Intl.ListFormat('pt-PT', { type: 'conjunction' }).format(names.map(inSection))}. Se continuares, perdem-se.`
      : 'Há alterações por guardar nesta página. Se continuares, perdem-se.',
    confirmLabel: 'Sair sem guardar',
  });
}

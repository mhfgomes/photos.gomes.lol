import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { confirmDiscard } from '@/scripts/admin-save';

function serialize(form: HTMLFormElement) {
  return [...new FormData(form)]
    .map(([name, value]) => `${name}=${typeof value === 'string' ? value : `${value.name}:${value.size}`}`)
    .join('&');
}

/**
 * Compara o formulário com o estado inicial e marca-o com `data-dirty`, que o painel usa para avisar
 * antes de sair, de guardar outra secção ou de cancelar. `label` diz ao utilizador onde estão as alterações.
 *
 * O estado inicial lê-se depois de os controlos estabilizarem (os rádios do Radix só criam o campo nativo
 * depois de montar) ou no primeiro foco ou toque, o que vier primeiro: nunca depois de uma alteração.
 */
export function useDirty(formRef: RefObject<HTMLFormElement | null>, label: string) {
  const initial = useRef<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const check = useCallback(() => {
    const form = formRef.current;
    if (!form || initial.current === null) return;
    const next = serialize(form) !== initial.current;
    if (next) {
      form.dataset.dirty = 'true';
      form.dataset.dirtyLabel = label;
    } else form.removeAttribute('data-dirty');
    setDirty(next);
  }, [formRef, label]);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const capture = () => { if (initial.current === null) initial.current = serialize(form); };
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(capture); });
    form.addEventListener('focusin', capture, true);
    form.addEventListener('pointerdown', capture, true);
    form.addEventListener('input', check);
    form.addEventListener('change', check);
    return () => {
      cancelAnimationFrame(frame);
      form.removeEventListener('focusin', capture, true);
      form.removeEventListener('pointerdown', capture, true);
      form.removeEventListener('input', check);
      form.removeEventListener('change', check);
    };
  }, [formRef, check]);

  // Campos controlados pelo React (como as especificações) mudam sem eventos de input.
  useEffect(() => { check(); });

  useEffect(() => () => { formRef.current?.removeAttribute('data-dirty'); }, [formRef]);

  /** Corre `discard` logo se não houver alterações; senão pergunta primeiro. */
  const guard = useCallback(async (discard: () => void, options?: Parameters<typeof confirmDiscard>[0]) => {
    const form = formRef.current;
    if (form && initial.current !== null && serialize(form) !== initial.current && !await confirmDiscard(options)) return false;
    form?.removeAttribute('data-dirty');
    discard();
    return true;
  }, [formRef]);

  return { dirty, guard };
}

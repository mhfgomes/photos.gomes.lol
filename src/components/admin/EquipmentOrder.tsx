import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type SubmitEvent } from 'react';
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, Check, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { equipmentImage, type EquipmentKind, type EquipmentWithPhotos } from '@/lib/equipment';
import { cn } from '@/lib/utils';
import { adminSaveError, confirmDiscard, saveAdminForm } from '@/scripts/admin-save';

type Direction = 'up' | 'down' | 'top' | 'bottom';

/**
 * Ordem manual de um grupo. Subir e descer servem o teclado e o toque; a pega permite arrastar com rato ou dedo.
 * Envia sempre todos os itens ativos do grupo pela ordem final.
 */
export function EquipmentOrder({
  kind, heading, items, onCancel,
}: {
  kind: EquipmentKind;
  heading: string;
  items: EquipmentWithPhotos[];
  onCancel: () => void;
}) {
  const [order, setOrder] = useState(items);
  const [dragging, setDragging] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const pendingFocus = useRef<{ id: string; direction: Direction } | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const changed = order.some((item, index) => item.id !== items[index].id);

  useEffect(() => {
    listRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, []);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const row = rowRefs.current.get(target.id);
    const preferred = row?.querySelector<HTMLButtonElement>(`[data-move="${target.direction}"]`);
    // No topo ou no fim, o botão usado fica desativado: o foco passa para o outro.
    (preferred && !preferred.disabled ? preferred : row?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)'))?.focus();
  }, [order]);

  function place(from: number, to: number) {
    if (from === to || to < 0 || to >= order.length) return order;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOrder(next);
    return next;
  }

  function announce(item: EquipmentWithPhotos, next: EquipmentWithPhotos[]) {
    setAnnouncement(`${item.name}: posição ${next.findIndex(({ id }) => id === item.id) + 1} de ${next.length}.`);
  }

  function move(index: number, direction: Direction) {
    const item = order[index];
    const to = { up: index - 1, down: index + 1, top: 0, bottom: order.length - 1 }[direction];
    const next = place(index, to);
    pendingFocus.current = { id: item.id, direction };
    announce(item, next);
  }

  /** Arrastar pela pega: o item troca de lugar quando o ponteiro passa o meio do vizinho. */
  function startDrag(event: ReactPointerEvent<HTMLSpanElement>, id: string) {
    if (saving || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(id);
  }

  function drag(event: ReactPointerEvent<HTMLSpanElement>, id: string) {
    if (dragging !== id) return;
    const from = order.findIndex((item) => item.id === id);
    let to = 0;
    order.forEach((item, index) => {
      if (item.id === id) return;
      const box = rowRefs.current.get(item.id)?.getBoundingClientRect();
      if (box && event.clientY > box.top + box.height / 2) to = index < from ? index + 1 : index;
    });
    if (to !== from) place(from, to);
  }

  function endDrag(id: string) {
    if (dragging !== id) return;
    setDragging(null);
    const item = order.find((entry) => entry.id === id);
    if (item) announce(item, order);
  }

  /** Cancelar com a ordem mexida pergunta antes de a deitar fora. */
  async function cancel() {
    if (changed && !await confirmDiscard({ title: 'Descartar a nova ordem?', description: 'A ordem que definiste ainda não foi guardada.' })) return;
    onCancel();
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || saving) return;
    const form = event.currentTarget;
    setSaving(true);
    setMessage('');
    try {
      await saveAdminForm(form, new FormData(form));
    } catch (error) {
      setMessage(adminSaveError(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form action="/admin/guardar" method="post" data-astro-reload aria-label={`Ordenar ${heading.toLowerCase()}`}
      data-dirty={changed || undefined} data-dirty-label={`a ordem de ${heading.toLowerCase()}`}
      onSubmit={submit}
      onKeyDown={(event) => { if (event.key === 'Escape' && !saving) { event.preventDefault(); void cancel(); } }}
      className="min-w-0 rounded-md border bg-card">
      <input type="hidden" name="action" value="reorder-equipment" />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="lista" value={typeof window === 'undefined' ? '' : window.location.search} />
      {order.map((item) => <input key={item.id} type="hidden" name="items" value={item.id} />)}

      <p className="border-b px-4 py-3 text-[13px] leading-snug text-quiet">
        A página pública mostra {heading.toLowerCase()} por esta ordem, estejam ou não na coleção. Usa as setas ou arrasta pela pega.
      </p>
      <ol ref={listRef} className="divide-y">
        {order.map((item, index) => {
          const cover = item.images.find((image) => !image.deleting);
          const former = item.collection_status === 'former';
          return (
            <li key={item.id} ref={(node) => { if (node) rowRefs.current.set(item.id, node); else rowRefs.current.delete(item.id); }}
              className={cn('flex items-center gap-2 py-2 pr-2 pl-1 transition-colors sm:gap-3',
                dragging === item.id && 'relative z-10 bg-paper shadow-[0_0_0_1px_var(--input),0_6px_16px_-8px_rgb(0_0_0/0.35)]')}>
              <span aria-hidden="true" onPointerDown={(event) => startDrag(event, item.id)}
                onPointerMove={(event) => drag(event, item.id)} onPointerUp={() => endDrag(item.id)}
                onPointerCancel={() => endDrag(item.id)}
                className={cn('grid h-10 w-7 shrink-0 touch-none place-items-center rounded-sm text-quiet hover:text-ink',
                  dragging === item.id ? 'cursor-grabbing text-ink' : 'cursor-grab')}>
                <GripVertical className="size-4" strokeWidth={1.6} />
              </span>
              <span className="num w-5 shrink-0 text-right text-[13px] text-quiet" aria-hidden="true">{index + 1}</span>
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center bg-mat p-1">
                {cover && <img src={equipmentImage(cover.id, 'grelha')} alt="" className="max-h-full max-w-full object-contain" />}
              </span>
              <span className={cn('min-w-0 flex-1 text-[15px] leading-snug font-medium tracking-[-0.01em] [overflow-wrap:anywhere]', former && 'text-quiet')}>
                {item.name}
                {former && <span className="block text-[12px] font-normal tracking-normal">Fora da coleção</span>}
              </span>
              <span className="grid shrink-0 grid-cols-2 sm:flex sm:gap-0.5">
                <Button type="button" variant="ghost" size="icon" data-move="top" disabled={index === 0 || saving}
                  onClick={() => move(index, 'top')} aria-label={`Passar ${item.name} para o topo`} title="Para o topo"
                  className="size-8 text-quiet hover:text-ink sm:size-9">
                  <ArrowUpToLine aria-hidden="true" />
                </Button>
                <Button type="button" variant="ghost" size="icon" data-move="up" disabled={index === 0 || saving}
                  onClick={() => move(index, 'up')} aria-label={`Subir ${item.name}`} title="Subir"
                  className="size-8 sm:size-9">
                  <ArrowUp aria-hidden="true" />
                </Button>
                <Button type="button" variant="ghost" size="icon" data-move="bottom" disabled={index === order.length - 1 || saving}
                  onClick={() => move(index, 'bottom')} aria-label={`Passar ${item.name} para o fim`} title="Para o fim"
                  className="size-8 text-quiet hover:text-ink sm:order-last sm:size-9">
                  <ArrowDownToLine aria-hidden="true" />
                </Button>
                <Button type="button" variant="ghost" size="icon" data-move="down" disabled={index === order.length - 1 || saving}
                  onClick={() => move(index, 'down')} aria-label={`Descer ${item.name}`} title="Descer"
                  className="size-8 sm:size-9">
                  <ArrowDown aria-hidden="true" />
                </Button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
        <Button type="submit" disabled={!changed || saving}>
          <Check aria-hidden="true" /> {saving ? 'A guardar…' : 'Guardar ordem'}
        </Button>
        <Button type="button" variant="ghost" onClick={() => void cancel()} disabled={saving}>Cancelar</Button>
        {!changed && <span className="text-[13px] text-quiet">Ainda sem alterações.</span>}
      </div>
      {message && <p role="alert" className="px-4 pb-3 text-[13px] text-danger">{message}</p>}
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </form>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Aperture, ArrowUpDown, Camera, ChevronRight, Package, Plus, Search, Trash2, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  collectionStatusLabels, equipmentImage, equipmentKinds, equipmentPhotoCounts, type CollectionStatus,
  type EquipmentKind, type EquipmentWithPhotos,
} from '@/lib/equipment';
import { cn } from '@/lib/utils';
import { ConfirmSubmit } from './ConfirmSubmit';
import { EquipmentOrder } from './EquipmentOrder';

export const kindIcons: Record<EquipmentKind, LucideIcon> = { camera: Camera, lens: Aperture, accessory: Package };
const hint = 'text-[13px] leading-snug text-quiet';

export type KindFilter = 'todos' | EquipmentKind;
export type StatusFilter = 'todos' | CollectionStatus;
export interface EquipmentFilters { tipo: KindFilter; estado: StatusFilter; q: string }

/** Onde a lista estava (filtros e pesquisa), para a vista de cada item poder voltar ao mesmo sítio. */
export const listAddressKey = 'equipamento:lista';

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const statusOptions: [StatusFilter, string][] = [
  ['todos', 'Todos'],
  ['current', 'Na coleção'],
  ['former', 'Fora da coleção'],
];

function Segmented<T extends string>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: [T, string, number][];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 overflow-x-auto rounded-md bg-mat p-[3px]">
      {options.map(([option, text, total]) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}
          className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[3px] px-2.5 text-sm whitespace-nowrap text-quiet transition-colors outline-none hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-[0_1px_2px_rgb(0_0_0/0.08)] sm:px-3">
          {text} <span className="num font-normal text-quiet">{total}</span>
        </button>
      ))}
    </div>
  );
}

function Cover({ item }: { item: EquipmentWithPhotos }) {
  const cover = item.images.find((image) => !image.deleting);
  const Icon = kindIcons[item.kind];
  return (
    <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center bg-mat p-1 sm:size-14">
      {cover ? (
        <img src={equipmentImage(cover.id, 'grelha')} alt="" width={cover.width} height={cover.height}
          loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />
      ) : <Icon className="size-5 text-quiet/60" strokeWidth={1.3} />}
    </span>
  );
}

function EquipmentRow({ item }: { item: EquipmentWithPhotos }) {
  const former = item.collection_status === 'former';
  const own = item.images.filter((image) => !image.deleting).length;
  const counts = equipmentPhotoCounts(own, item.galleryPhotos.length);
  const specs = item.specs.length;

  if (item.deleting) {
    return (
      <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
        <Cover item={item} />
        <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
          <p className="font-medium text-quiet">{item.name}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-danger">
            A remoção ficou a meio. Já não aparece na página pública.
          </p>
        </div>
        <ConfirmSubmit fields={{ action: 'delete-equipment', id: item.id }}
          title={`Concluir a remoção de «${item.name}»?`}
          description="As fotos do equipamento que restam são apagadas. As fotografias associadas continuam na galeria."
          confirmLabel="Concluir remoção">
          <Button type="button" variant="outline" size="sm" className="border-danger/40 text-danger hover:bg-danger/8 hover:text-danger">
            <Trash2 aria-hidden="true" /> Concluir remoção
          </Button>
        </ConfirmSubmit>
      </li>
    );
  }

  return (
    <li>
      <a href={`/admin/equipamento/${item.id}`}
        className="group -mx-2 flex items-center gap-3 rounded-sm px-2 py-2 transition-colors hover:bg-mat/50 sm:gap-4">
        <Cover item={item} />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className={cn('text-[16px] leading-snug font-medium tracking-[-0.01em] [overflow-wrap:anywhere] group-hover:underline group-hover:underline-offset-4',
            former && 'text-quiet')}>
            {item.name}
          </span>
          <span className="flex flex-wrap gap-x-3 text-[13px] leading-snug text-quiet">
            {former && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-1.5 rounded-full border border-current" />
                {collectionStatusLabels.former}
              </span>
            )}
            <span className="num">{counts || 'Sem fotos'}</span>
            {specs > 0 && <span className="num">{specs} {specs === 1 ? 'especificação' : 'especificações'}</span>}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-quiet transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </a>
    </li>
  );
}

export function EquipmentManager({
  items, initialFilters,
}: {
  items: EquipmentWithPhotos[];
  initialFilters: EquipmentFilters;
}) {
  const [filters, setFilters] = useState(initialFilters);
  const [ordering, setOrdering] = useState<EquipmentKind | null>(null);
  const orderButtons = useRef(new Map<EquipmentKind, HTMLButtonElement>());
  const { tipo, estado, q } = filters;
  const set = (patch: Partial<EquipmentFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const filtered = tipo !== 'todos' || estado !== 'todos' || q.trim() !== '';
  const term = normalize(q.trim());

  // Contagens de cada filtro dentro dos outros filtros atuais.
  const byText = useMemo(() => items.filter((item) => !term || normalize(item.name).includes(term)), [items, term]);
  const kindCounts = (kind: KindFilter) =>
    byText.filter((item) => (kind === 'todos' || item.kind === kind) && (estado === 'todos' || item.collection_status === estado)).length;
  const statusCounts = (status: StatusFilter) =>
    byText.filter((item) => (tipo === 'todos' || item.kind === tipo) && (status === 'todos' || item.collection_status === status)).length;
  const visible = byText.filter((item) => (tipo === 'todos' || item.kind === tipo)
    && (estado === 'todos' || item.collection_status === estado));

  useEffect(() => {
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries({ tipo: tipo === 'todos' ? '' : tipo, estado: estado === 'todos' ? '' : estado, q: q.trim() })) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
    try { sessionStorage.setItem(listAddressKey, url.pathname + url.search); } catch {}
  }, [tipo, estado, q]);

  function stopOrdering(group: EquipmentKind) {
    setOrdering(null);
    requestAnimationFrame(() => orderButtons.current.get(group)?.focus());
  }

  if (items.length === 0) {
    return (
      <div className="border-t pt-6">
        <p className="font-medium">Ainda não há equipamento.</p>
        <p className="mt-1 max-w-[52ch] text-quiet">
          Começa pela câmara que mais usas. Enquanto a lista estiver vazia, a página pública diz que ainda não há
          equipamento listado.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {equipmentKinds.map(({ value, label }) => {
            const Icon = kindIcons[value];
            return (
              <a key={value} href={`/admin/equipamento/novo?tipo=${value}`}
                className="press-feedback inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent">
                <Icon className="size-4" strokeWidth={1.6} aria-hidden="true" /> Adicionar {label.toLowerCase()}
              </a>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <section aria-labelledby="lista-equipamento">
      <h2 id="lista-equipamento" className="sr-only">Equipamento</h2>
      <div className="grid gap-3 border-y py-3 lg:flex lg:flex-wrap lg:items-center">
        <div className="relative lg:w-72">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-quiet" />
          <Input type="search" aria-label="Procurar pelo nome" placeholder="Procurar pelo nome" value={q}
            onChange={(event) => set({ q: event.target.value })}
            onKeyDown={(event) => { if (event.key === 'Escape' && q) { event.preventDefault(); set({ q: '' }); } }}
            className="pl-9" />
        </div>
        <Segmented label="Tipo" value={tipo} onChange={(value) => set({ tipo: value })}
          options={[['todos', 'Todos', kindCounts('todos')],
            ...equipmentKinds.map(({ value, heading }) => [value, heading, kindCounts(value)] as [KindFilter, string, number])]} />
        <Segmented label="Estado" value={estado} onChange={(value) => set({ estado: value })}
          options={statusOptions.map(([value, label]) => [value, label, statusCounts(value)])} />
      </div>

      <div className="mt-3 mb-6 flex min-h-8 items-center justify-between gap-4 text-[13px] text-quiet" aria-live="polite">
        <p className="num">
          {filtered ? `${visible.length} de ${items.length}` : `${items.length} ${items.length === 1 ? 'item' : 'itens'}`}, pela ordem da página pública
        </p>
        {filtered && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setFilters({ tipo: 'todos', estado: 'todos', q: '' })}>
            <X aria-hidden="true" /> Limpar filtros
          </Button>
        )}
      </div>

      {visible.length === 0 && (
        <div className="grid justify-items-start gap-2 border-t pt-6">
          <p className="font-medium">Nenhum equipamento corresponde a estes filtros.</p>
          <p className="text-quiet">Experimenta outro tipo, outro estado ou outro nome.</p>
        </div>
      )}

      <div className="grid gap-10">
        {equipmentKinds.map(({ value, label, heading }) => {
          if (tipo !== 'todos' && tipo !== value) return null;
          const group = items.filter((item) => item.kind === value);
          const shown = visible.filter((item) => item.kind === value);
          const active = group.filter((item) => !item.deleting);
          const Icon = kindIcons[value];
          const isOrdering = ordering === value && active.length > 1;
          if (filtered && !shown.length && !isOrdering) return null;
          return (
            <section key={value} aria-labelledby={`grupo-${value}`}>
              <div className="mb-1 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h3 id={`grupo-${value}`} className="flex items-center gap-2 text-[15px] font-medium">
                  <Icon className="size-4 text-quiet" strokeWidth={1.6} aria-hidden="true" />
                  {heading}
                  <span className="num font-normal text-quiet">
                    {filtered && shown.length !== group.length ? `${shown.length} de ${group.length}` : group.length}
                  </span>
                </h3>
                {!isOrdering && (
                  <div className="-mr-2 flex shrink-0 items-center">
                    {active.length > 1 && (
                      <Button ref={(node) => { if (node) orderButtons.current.set(value, node); }} type="button"
                        variant="ghost" size="sm" className="text-quiet" onClick={() => setOrdering(value)}
                        aria-label={`Ordenar ${heading.toLowerCase()}`}>
                        <ArrowUpDown aria-hidden="true" /> Ordenar
                      </Button>
                    )}
                    <Button asChild variant="ghost" size="sm" className="text-quiet">
                      <a href={`/admin/equipamento/novo?tipo=${value}`} aria-label={`Adicionar ${label.toLowerCase()}`}>
                        <Plus aria-hidden="true" /> Adicionar
                      </a>
                    </Button>
                  </div>
                )}
              </div>
              {isOrdering ? (
                <EquipmentOrder kind={value} heading={heading} items={active} onCancel={() => stopOrdering(value)} />
              ) : shown.length > 0 ? (
                <ul className="divide-y border-y">
                  {shown.map((item) => <EquipmentRow key={item.id} item={item} />)}
                </ul>
              ) : (
                <p className={`border-t py-4 ${hint}`}>
                  Ainda sem {heading.toLowerCase()}. Este grupo só aparece na página pública quando tiver alguma coisa.
                </p>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { photoImage, statusLabels, type Category, type Photo } from '@/lib/photo';
import { EmptyState, FilterBar, ResultSummary, SearchField, Segmented, normalize, rememberListAddress } from './admin-ui';

/** Onde a lista estava (filtros e pesquisa), para a ficha de cada fotografia poder voltar ao mesmo sítio. */
export const photoListKey = 'fotografias:lista';

export type StatusFilter = 'todas' | 'publicadas' | 'rascunhos';
export interface LibraryFilters {
  estado: StatusFilter;
  /** Slug da categoria, ou '' para todas. */
  categoria: string;
  q: string;
}

const statusOptions: [StatusFilter, string][] = [
  ['todas', 'Todas'],
  ['publicadas', 'Publicadas'],
  ['rascunhos', 'Rascunhos'],
];

function matchesStatus(photo: Photo, estado: StatusFilter) {
  if (estado === 'todas') return true;
  return estado === 'publicadas' ? photo.status === 'published' : photo.status !== 'published';
}

function StatusMark({ status }: { status: Photo['status'] }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5',
      status === 'published' ? 'text-published' : status === 'deleting' ? 'text-danger' : 'text-quiet')}>
      <span aria-hidden="true" className={cn('size-1.5 rounded-full',
        status === 'draft' ? 'border border-current' : 'bg-current')} />
      {statusLabels[status]}
    </span>
  );
}

/** Uma prova de contacto: cada fotografia na sua proporção, dentro de uma moldura igual para todas. */
function Frame({ photo }: { photo: Photo }) {
  const deleting = photo.status === 'deleting';
  return (
    <li className="min-w-0">
      <a href={`/admin/${photo.id}`} className="group block rounded-sm outline-offset-4">
        <span className="relative block aspect-square bg-mat">
          {!deleting && (
            <img src={photoImage(photo.id, 'grelha', true)} alt="" loading="lazy" decoding="async"
              width={photo.width} height={photo.height}
              className="absolute inset-0 m-auto h-auto max-h-[86%] w-auto max-w-[86%] shadow-[0_1px_2px_rgb(0_0_0/0.12)]" />
          )}
        </span>
        <span className="mt-2.5 block truncate text-[15px] leading-snug font-medium group-hover:underline group-hover:underline-offset-4">
          {photo.title}
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px] text-quiet">
          <span className="truncate">{photo.category_name}</span>
          <StatusMark status={photo.status} />
        </span>
      </a>
    </li>
  );
}

export function PhotoLibrary({
  photos, categories, initialFilters,
}: {
  photos: Photo[];
  categories: Category[];
  initialFilters: LibraryFilters;
}) {
  const [filters, setFilters] = useState<LibraryFilters>(initialFilters);
  const { estado, categoria, q } = filters;
  const set = (patch: Partial<LibraryFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const filtered = estado !== 'todas' || categoria !== '' || q.trim() !== '';

  // Contagens por estado dentro da categoria e da pesquisa atuais.
  const scoped = useMemo(() => {
    const term = normalize(q.trim());
    return photos.filter((photo) => (!categoria || photo.category_slug === categoria)
      && (!term || normalize(photo.title).includes(term)));
  }, [photos, categoria, q]);
  const counts = useMemo(() => Object.fromEntries(statusOptions.map(([value]) =>
    [value, scoped.filter((photo) => matchesStatus(photo, value)).length])) as Record<StatusFilter, number>, [scoped]);
  const visible = scoped.filter((photo) => matchesStatus(photo, estado));

  useEffect(() => {
    // Mantém os filtros no endereço para poder partilhar ou voltar a esta vista.
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries({ estado: estado === 'todas' ? '' : estado, categoria, q: q.trim() })) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
    rememberListAddress(photoListKey, url.pathname + url.search);
  }, [estado, categoria, q]);

  return (
    <section aria-labelledby="lista-fotografias">
      <h2 id="lista-fotografias" className="sr-only">Lista de fotografias</h2>

      <FilterBar>
        <SearchField label="Procurar pelo título" value={q} onChange={(value) => set({ q: value })} className="md:w-72" />
        <Segmented label="Estado" value={estado} onChange={(value) => set({ estado: value })}
          options={statusOptions.map(([value, label]) => [value, label, counts[value]])} />
        <Select value={categoria || 'todas'} onValueChange={(value) => set({ categoria: value === 'todas' ? '' : value })}>
          <SelectTrigger aria-label="Categoria" className="w-full md:w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as categorias</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.slug}>{category.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBar>

      <ResultSummary onClear={filtered ? () => setFilters({ estado: 'todas', categoria: '', q: '' }) : undefined}>
        {filtered
          ? `${visible.length} de ${photos.length} ${photos.length === 1 ? 'fotografia' : 'fotografias'}`
          : photos.length === 1 ? '1 fotografia, da mais recente para a mais antiga' : `${photos.length} fotografias, da mais recente para a mais antiga`}
      </ResultSummary>

      {visible.length > 0 ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((photo) => <Frame key={photo.id} photo={photo} />)}
        </ul>
      ) : (
        <EmptyState title="Nenhuma fotografia corresponde a estes filtros.">
          <p>Experimenta outro estado, outra categoria ou outro título.</p>
        </EmptyState>
      )}
    </section>
  );
}

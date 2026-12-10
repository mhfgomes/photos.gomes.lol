import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { photoImage, statusLabels, type Category, type Photo } from '@/lib/photo';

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

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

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
        <span className="grid aspect-square place-items-center bg-mat p-[7%]">
          {!deleting && (
            <img src={photoImage(photo.id, 'grelha', true)} alt="" loading="lazy" decoding="async"
              width={photo.width} height={photo.height}
              className="max-h-full max-w-full object-contain shadow-[0_1px_2px_rgb(0_0_0/0.12)]" />
          )}
        </span>
        <span className="mt-2.5 block truncate text-[15px] leading-snug font-medium group-hover:underline group-hover:underline-offset-4">
          {photo.title}
        </span>
        <span className="mt-0.5 flex items-baseline justify-between gap-3 text-[13px] text-quiet">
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
  }, [estado, categoria, q]);

  return (
    <section aria-labelledby="lista-fotografias">
      <h2 id="lista-fotografias" className="sr-only">Lista de fotografias</h2>

      <div className="grid gap-3 border-y py-3 md:flex md:flex-wrap md:items-center">
        <div role="group" aria-label="Estado" className="grid grid-cols-3 rounded-md bg-mat p-[3px] md:flex">
          {statusOptions.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={estado === value} onClick={() => set({ estado: value })}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[3px] px-3 text-sm text-quiet transition-colors outline-none hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-[0_1px_2px_rgb(0_0_0/0.08)]">
              {label} <span className="font-normal text-quiet num">{counts[value]}</span>
            </button>
          ))}
        </div>

        <Select value={categoria || 'todas'} onValueChange={(value) => set({ categoria: value === 'todas' ? '' : value })}>
          <SelectTrigger aria-label="Categoria" className="w-full md:ml-auto md:w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as categorias</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.slug}>{category.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative md:w-72">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-quiet" />
          <Input type="search" aria-label="Procurar pelo título" placeholder="Procurar pelo título" value={q}
            onChange={(event) => set({ q: event.target.value })} className="pl-9" />
        </div>
      </div>

      <div className="mt-4 mb-8 flex min-h-8 items-center justify-between gap-4 text-[13px] text-quiet" aria-live="polite">
        <p className="num">
          {filtered
            ? `${visible.length} de ${photos.length} ${photos.length === 1 ? 'fotografia' : 'fotografias'}`
            : photos.length === 1 ? '1 fotografia, da mais recente para a mais antiga' : `${photos.length} fotografias, da mais recente para a mais antiga`}
        </p>
        {filtered && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setFilters({ estado: 'todas', categoria: '', q: '' })}>
            <X aria-hidden="true" /> Limpar filtros
          </Button>
        )}
      </div>

      {visible.length > 0 ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((photo) => <Frame key={photo.id} photo={photo} />)}
        </ul>
      ) : (
        <div className="grid justify-items-start gap-2 border-t pt-8">
          <p className="font-medium">Nenhuma fotografia corresponde a estes filtros.</p>
          <p className="text-quiet">Experimenta outra categoria ou outro estado.</p>
        </div>
      )}
    </section>
  );
}

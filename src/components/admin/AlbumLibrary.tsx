import { useEffect, useMemo, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { albumCount, photoCount, photoImage, type Album, type AlbumSummary, type Category } from '@/lib/photo';
import { EmptyState, FilterBar, ResultSummary, SearchField, Segmented, normalize, rememberListAddress } from './admin-ui';

export const albumListKey = 'albuns:lista';

export type StatusFilter = 'todos' | 'publicados' | 'rascunhos';
export interface LibraryFilters {
  estado: StatusFilter;
  /** Slug da categoria, ou '' para todas. */
  categoria: string;
  q: string;
}

const statusOptions: [StatusFilter, string][] = [
  ['todos', 'Todos'],
  ['publicados', 'Publicados'],
  ['rascunhos', 'Rascunhos'],
];

function matchesStatus(album: Album, estado: StatusFilter) {
  return estado === 'todos' || album.status === (estado === 'publicados' ? 'published' : 'draft');
}

function StatusMark({ status }: { status: Album['status'] }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5',
      status === 'published' ? 'text-published' : 'text-quiet')}>
      <span aria-hidden="true" className={cn('size-1.5 rounded-full',
        status === 'draft' ? 'border border-current' : 'bg-current')} />
      {status === 'published' ? 'Publicado' : 'Rascunho'}
    </span>
  );
}

function Frame({ album }: { album: AlbumSummary }) {
  const { cover } = album;
  return (
    <li className="min-w-0">
      <a href={`/admin/album/${album.id}`} className="group block rounded-sm outline-offset-4">
        <span className="relative block aspect-square bg-mat">
          {cover && (
            <img src={photoImage(cover.id, 'grelha', true)} alt="" loading="lazy" decoding="async"
              width={cover.width} height={cover.height}
              className="absolute inset-0 m-auto h-auto max-h-[86%] w-auto max-w-[86%] shadow-[0_1px_2px_rgb(0_0_0/0.12)]" />
          )}
        </span>
        <span className="mt-2.5 block truncate text-[15px] leading-snug font-medium group-hover:underline group-hover:underline-offset-4">
          {album.title}
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px] text-quiet">
          <span className="truncate">{album.category_name} · {photoCount(album.total)}</span>
          <StatusMark status={album.status} />
        </span>
      </a>
    </li>
  );
}

export function AlbumLibrary({
  albums, categories, initialFilters,
}: {
  albums: AlbumSummary[];
  categories: Category[];
  initialFilters: LibraryFilters;
}) {
  const [filters, setFilters] = useState<LibraryFilters>(initialFilters);
  const { estado, categoria, q } = filters;
  const set = (patch: Partial<LibraryFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const filtered = estado !== 'todos' || categoria !== '' || q.trim() !== '';

  // Contagens por estado dentro da categoria e da pesquisa atuais.
  const scoped = useMemo(() => {
    const term = normalize(q.trim());
    return albums.filter((album) => (!categoria || album.category_slug === categoria)
      && (!term || normalize(album.title).includes(term)));
  }, [albums, categoria, q]);
  const counts = useMemo(() => Object.fromEntries(statusOptions.map(([value]) =>
    [value, scoped.filter((photo) => matchesStatus(photo, value)).length])) as Record<StatusFilter, number>, [scoped]);
  const visible = scoped.filter((photo) => matchesStatus(photo, estado));

  useEffect(() => {
    // Mantém os filtros no endereço para poder partilhar ou voltar a esta vista.
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries({ estado: estado === 'todos' ? '' : estado, categoria, q: q.trim() })) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
    rememberListAddress(albumListKey, url.pathname + url.search);
  }, [estado, categoria, q]);

  return (
    <section aria-labelledby="lista-albuns">
      <h2 id="lista-albuns" className="sr-only">Lista de álbuns</h2>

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

      <ResultSummary onClear={filtered ? () => setFilters({ estado: 'todos', categoria: '', q: '' }) : undefined}>
        {filtered ? `${visible.length} de ${albumCount(albums.length)}` : albumCount(albums.length)}
      </ResultSummary>

      {visible.length > 0 ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((album) => <Frame key={album.id} album={album} />)}
        </ul>
      ) : (
        <EmptyState title="Nenhum álbum corresponde a estes filtros.">
          <p>Experimenta outro estado, outra categoria ou outro título.</p>
        </EmptyState>
      )}
    </section>
  );
}

import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { photoImage, shortDate, statusLabels, type Category, type Photo } from '@/lib/photo';
import { NewPhotoForm } from './NewPhotoForm';
import { CategoryManager } from './CategoryManager';

type Filter = 'all' | 'published' | 'draft';

function PhotoRow({ photo }: { photo: Photo }) {
  const deleting = photo.status === 'deleting';
  return (
    <li>
      <a href={`/admin/${photo.id}`}
        className="group grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-4 py-3 outline-none focus-visible:bg-mat sm:grid-cols-[5.5rem_minmax(0,1fr)_11rem_auto]">
        <span className="grid aspect-[4/3] place-items-center overflow-hidden rounded-sm bg-mat">
          {!deleting && (
            <img src={photoImage(photo.id, 'grelha', true)} alt="" loading="lazy" width={photo.width} height={photo.height}
              className="size-full object-cover" />
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium group-hover:underline group-hover:underline-offset-4">{photo.title}</span>
          <span className="block truncate text-[13px] text-muted-foreground">{photo.category_name}</span>
        </span>
        <span className="hidden text-[13px] text-muted-foreground num sm:block">
          {shortDate(photo.published_at ?? photo.created_at)}
        </span>
        <Badge variant={photo.status === 'published' ? 'published' : deleting ? 'destructive' : 'draft'}>
          {statusLabels[photo.status]}
        </Badge>
      </a>
    </li>
  );
}

export function AdminDashboard({
  photos, categories, counts, error, saved,
}: {
  photos: Photo[];
  categories: Category[];
  counts: Record<string, number>;
  error: string | null;
  saved: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const published = photos.filter((photo) => photo.status === 'published').length;
  const drafts = photos.filter((photo) => photo.status !== 'published').length;
  const visible = photos.filter((photo) =>
    filter === 'all' || (filter === 'published' ? photo.status === 'published' : photo.status !== 'published'));

  useEffect(() => {
    // A mensagem já foi mostrada; um refresh não a deve repetir.
    if (error || saved) window.history.replaceState(null, '', '/admin');
  }, [error, saved]);

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-[460] tracking-[-0.02em]">Painel</h1>
          <p className="mt-1 text-muted-foreground num">
            {published === 1 ? '1 publicada' : `${published} publicadas`}, {drafts === 1 ? '1 rascunho' : `${drafts} rascunhos`}
          </p>
        </div>
        {!adding && categories.length > 0 && photos.length > 0 && (
          <Button onClick={() => setAdding(true)}><Plus aria-hidden="true" /> Adicionar fotografia</Button>
        )}
      </header>

      {error && (
        <Alert variant="destructive"><CircleAlert aria-hidden="true" /><AlertTitle>{error}</AlertTitle></Alert>
      )}
      {saved && (
        <Alert role="status"><CircleCheck aria-hidden="true" className="text-published" /><AlertTitle>Alterações guardadas.</AlertTitle></Alert>
      )}

      {adding && (
        <section aria-labelledby="nova-fotografia" className="rounded-lg border bg-card p-5 sm:p-8">
          <h2 id="nova-fotografia" className="mb-6 text-lg font-medium">Adicionar fotografia</h2>
          <NewPhotoForm categories={categories} onCancel={() => setAdding(false)} />
        </section>
      )}

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
        <section aria-labelledby="fotografias">
          <h2 id="fotografias" className="sr-only">Fotografias</h2>
          {photos.length === 0 ? (
            <div className="grid justify-items-start gap-3 rounded-lg border border-dashed p-8">
              <p className="font-medium">Ainda não adicionaste fotografias.</p>
              <p className="max-w-[52ch] text-muted-foreground">
                {categories.length > 0
                  ? 'Adiciona a primeira. Fica como rascunho até a publicares, por isso podes rever a ficha com calma.'
                  : 'Cria uma categoria ao lado para poderes adicionar fotografias.'}
              </p>
              {categories.length > 0 && !adding && (
                <Button variant="outline" className="mt-2" onClick={() => setAdding(true)}>
                  <Plus aria-hidden="true" /> Adicionar fotografia
                </Button>
              )}
            </div>
          ) : (
            <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
              <TabsList aria-label="Filtrar fotografias">
                <TabsTrigger value="all">Todas <span className="text-muted-foreground num">{photos.length}</span></TabsTrigger>
                <TabsTrigger value="published">Publicadas <span className="text-muted-foreground num">{published}</span></TabsTrigger>
                <TabsTrigger value="draft">Rascunhos <span className="text-muted-foreground num">{drafts}</span></TabsTrigger>
              </TabsList>
              <TabsContent value={filter}>
                {visible.length > 0 ? (
                  <ul className="divide-y border-y">
                    {visible.map((photo) => <PhotoRow key={photo.id} photo={photo} />)}
                  </ul>
                ) : (
                  <p className="border-y py-6 text-muted-foreground">
                    {filter === 'published' ? 'Nenhuma fotografia publicada.' : 'Nenhum rascunho.'}
                  </p>
                )}
              </TabsContent>
            </Tabs>
          )}
        </section>

        <aside>
          <CategoryManager categories={categories} counts={counts} />
        </aside>
      </div>
    </div>
  );
}

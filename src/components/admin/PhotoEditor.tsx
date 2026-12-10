import { useState } from 'react';
import { ArrowUpRight, Download, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { photoImage, shortDate, statusLabels, type Category, type Photo } from '@/lib/photo';
import { PhotoFields, initialValues, type PhotoValues } from './PhotoFields';
import { ConfirmSubmit } from './ConfirmSubmit';

interface PhotoEditorProps {
  photo: Photo;
  categories: Category[];
  hasOriginal: boolean;
}

export function PhotoEditor({ photo, categories, hasOriginal }: PhotoEditorProps) {
  const [values, setValues] = useState<PhotoValues>(() => initialValues(photo));
  const deleting = photo.status === 'deleting';
  const setValue = <K extends keyof PhotoValues>(name: K, value: PhotoValues[K]) =>
    setValues((current) => ({ ...current, [name]: value }));

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
      <aside className="lg:sticky lg:top-6 lg:self-start">
        {!deleting && (
          <div className="grid place-items-center rounded-md bg-mat p-3">
            <img src={photoImage(photo.id, 'grelha', true)} alt={photo.alt || photo.title}
              width={photo.width} height={photo.height} className="h-auto max-h-[60svh] w-auto max-w-full" />
          </div>
        )}
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[13px]">
          <dt className="text-muted-foreground">Estado</dt>
          <dd><Badge variant={photo.status === 'published' ? 'published' : deleting ? 'destructive' : 'draft'}>{statusLabels[photo.status]}</Badge></dd>
          <dt className="text-muted-foreground">Adicionada</dt>
          <dd className="num">{shortDate(photo.created_at)}</dd>
          {photo.published_at && <><dt className="text-muted-foreground">Publicada</dt><dd className="num">{shortDate(photo.published_at)}</dd></>}
          <dt className="text-muted-foreground">Tamanho</dt>
          <dd className="num">{photo.width} × {photo.height} px</dd>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {photo.status === 'published' && (
            <Button asChild variant="outline" size="sm">
              <a href={`/foto/${photo.slug}`}>Ver na galeria <ArrowUpRight aria-hidden="true" /></a>
            </Button>
          )}
          {hasOriginal && (
            <Button asChild variant="outline" size="sm">
              <a href={`/admin/originais/${photo.id}`}><Download aria-hidden="true" /> Descarregar original</a>
            </Button>
          )}
        </div>
      </aside>

      <div className="grid gap-10">
        {deleting ? (
          <Alert variant="destructive">
            <AlertTitle>A eliminação ficou a meio</AlertTitle>
            <AlertDescription>A fotografia já foi retirada da galeria. Conclui a eliminação para apagar os ficheiros e a ficha.</AlertDescription>
          </Alert>
        ) : (
          <form action="/admin/guardar" method="post" className="grid gap-8">
            <input type="hidden" name="action" value="edit-photo" />
            <input type="hidden" name="id" value={photo.id} />
            <PhotoFields categories={categories} values={values} onChange={setValue} idPrefix="editar" />
            <div className="border-t pt-6">
              <Button type="submit">Guardar alterações</Button>
            </div>
          </form>
        )}

        <section className="rounded-md border border-destructive/25 p-4" aria-labelledby="apagar">
          <h2 id="apagar" className="text-sm font-medium">Apagar fotografia</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Remove a ficha, as versões WebP e o ficheiro original guardado no R2.
          </p>
          <ConfirmSubmit
            fields={{ action: 'delete-photo', id: photo.id }}
            title="Apagar esta fotografia definitivamente?"
            description={<>«{photo.title}» deixa de estar disponível e não pode ser recuperada.</>}
            confirmLabel="Apagar fotografia"
          >
            <Button type="button" variant="outline" size="sm" className="mt-4 text-destructive hover:text-destructive">
              <Trash2 aria-hidden="true" /> {deleting ? 'Concluir eliminação' : 'Apagar fotografia'}
            </Button>
          </ConfirmSubmit>
        </section>
      </div>
    </div>
  );
}

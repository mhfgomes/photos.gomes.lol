import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { photoImage, shortDate, type Category, type Photo } from '@/lib/photo';
import { PhotoFields, initialValues, type PhotoValues } from './PhotoFields';
import { ConfirmSubmit } from './ConfirmSubmit';
import { FormActions } from './FormActions';

interface PhotoEditorProps {
  photo: Photo;
  categories: Category[];
}

export function PhotoEditor({ photo, categories }: PhotoEditorProps) {
  const [values, setValues] = useState<PhotoValues>(() => initialValues(photo));
  const deleting = photo.status === 'deleting';
  const setValue = <K extends keyof PhotoValues>(name: K, value: PhotoValues[K]) =>
    setValues((current) => ({ ...current, [name]: value }));
  const changed = JSON.stringify(values) !== JSON.stringify(initialValues(photo));

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <aside className="lg:sticky lg:top-8 lg:self-start">
        {deleting ? (
          <div className="grid aspect-[4/3] place-items-center bg-mat text-[13px] text-quiet">Imagem já removida da galeria</div>
        ) : (
          <div className="grid place-items-center bg-mat p-[6%]">
            <img src={photoImage(photo.id, 'grelha', true)} alt={photo.alt || photo.title}
              width={photo.width} height={photo.height}
              className="h-auto max-h-[62svh] w-auto max-w-full shadow-[0_1px_2px_rgb(0_0_0/0.12)]" />
          </div>
        )}
        <dl className="mt-4 text-[13px]">
          {[
            ['Adicionada', shortDate(photo.created_at)],
            ['Publicada', photo.published_at ? shortDate(photo.published_at) : 'Ainda não'],
            ['Tamanho na galeria', `${photo.width} × ${photo.height} px`],
          ].map(([term, detail]) => (
            <div key={term} className="grid grid-cols-[10rem_minmax(0,1fr)] gap-4 border-b py-2 first:border-t">
              <dt className="text-quiet">{term}</dt>
              <dd className="num">{detail}</dd>
            </div>
          ))}
        </dl>
      </aside>

      <div className="grid content-start gap-14">
        {deleting ? (
          <Alert variant="destructive">
            <AlertTitle>A eliminação ficou a meio</AlertTitle>
            <AlertDescription>A fotografia já foi retirada da galeria. Conclui a eliminação para apagar os ficheiros e a ficha.</AlertDescription>
          </Alert>
        ) : (
          <form action="/admin/guardar" method="post" data-admin-save data-astro-reload className="grid gap-10">
            <input type="hidden" name="action" value="edit-photo" />
            <input type="hidden" name="id" value={photo.id} />
            <PhotoFields categories={categories} values={values} onChange={setValue} idPrefix="editar" />
            <FormActions>
              <Button type="submit" size="lg">Guardar alterações</Button>
              <Button asChild variant="ghost" size="lg"><a href="/admin">{changed ? 'Descartar' : 'Voltar'}</a></Button>
              {changed && <span className="hidden text-[13px] text-quiet sm:inline">Tens alterações por guardar.</span>}
            </FormActions>
          </form>
        )}

        <section aria-labelledby="apagar" className="grid gap-x-10 gap-y-4 border-t border-danger/30 pt-6 xl:grid-cols-[11rem_minmax(0,1fr)]">
          <h2 id="apagar" className="text-[15px] font-medium text-danger">Apagar fotografia</h2>
          <div>
            <p className="max-w-[56ch] text-[13px] leading-snug text-quiet">
              Remove a ficha, as versões para a galeria e o ficheiro original guardado em privado. Não é possível recuperar.
            </p>
            <ConfirmSubmit
              fields={{ action: 'delete-photo', id: photo.id }}
              title="Apagar esta fotografia definitivamente?"
              description={<>«{photo.title}» deixa de estar disponível e não pode ser recuperada.</>}
              confirmLabel="Apagar fotografia"
            >
              <Button type="button" variant="outline" className="mt-4 border-danger/40 text-danger hover:bg-danger/8 hover:text-danger">
                <Trash2 aria-hidden="true" /> {deleting ? 'Concluir eliminação' : 'Apagar fotografia'}
              </Button>
            </ConfirmSubmit>
          </div>
        </section>
      </div>
    </div>
  );
}

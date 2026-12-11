import { useRef, useState } from 'react';
import { CircleAlert, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { photoImage, shortDate, type Album, type Photo } from '@/lib/photo';
import { PhotoFields, initialValues, type PhotoValues } from './PhotoFields';
import { DangerZone } from './admin-ui';
import { ConfirmSubmit } from './ConfirmSubmit';
import { FormActions } from './FormActions';
import { useDirty } from './use-dirty';

interface PhotoEditorProps {
  photo: Photo;
  albums: Pick<Album, 'id' | 'title' | 'category_name'>[];
}

export function PhotoEditor({ photo, albums }: PhotoEditorProps) {
  const [values, setValues] = useState<PhotoValues>(() => initialValues(photo));
  const deleting = photo.status === 'deleting';
  const setValue = <K extends keyof PhotoValues>(name: K, value: PhotoValues[K]) =>
    setValues((current) => ({ ...current, [name]: value }));
  const formRef = useRef<HTMLFormElement>(null);
  const { dirty, guard } = useDirty(formRef, 'a ficha da fotografia');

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

      {deleting ? (
        <div className="grid content-start justify-items-start gap-4">
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>A eliminação ficou a meio</AlertTitle>
            <AlertDescription>A fotografia já foi retirada da galeria. Conclui a eliminação para apagar os ficheiros e a ficha.</AlertDescription>
          </Alert>
          <ConfirmSubmit
            fields={{ action: 'delete-photo', id: photo.id }}
            title="Apagar esta fotografia definitivamente?"
            description={<>«{photo.title}» deixa de estar disponível e não pode ser recuperada.</>}
            confirmLabel="Apagar fotografia"
          >
            <Button type="button" variant="danger" size="sm">
              <Trash2 aria-hidden="true" /> Concluir eliminação…
            </Button>
          </ConfirmSubmit>
        </div>
      ) : (
        <div className="grid content-start gap-16">
          <form ref={formRef} action="/admin/guardar" method="post" data-admin-save data-astro-reload className="grid gap-10">
            <input type="hidden" name="action" value="edit-photo" />
            <input type="hidden" name="id" value={photo.id} />
            <PhotoFields albums={albums} values={values} onChange={setValue} idPrefix="editar" />
            <FormActions>
              <Button type="submit" disabled={!dirty}>Guardar alterações</Button>
              <Button type="button" variant="ghost" disabled={!dirty}
                onClick={() => void guard(() => setValues(initialValues(photo)))}>
                Repor
              </Button>
            </FormActions>
          </form>

          <DangerZone id="apagar" title="Apagar fotografia" className="mt-0 max-w-none"
            description="Remove a ficha, as versões para a galeria e o ficheiro original guardado em privado. Não é possível recuperar.">
            <ConfirmSubmit
              fields={{ action: 'delete-photo', id: photo.id }}
              title="Apagar esta fotografia definitivamente?"
              description={<>«{photo.title}» deixa de estar disponível e não pode ser recuperada.</>}
              confirmLabel="Apagar fotografia"
            >
              <Button type="button" variant="danger" size="sm">
                <Trash2 aria-hidden="true" /> Apagar fotografia…
              </Button>
            </ConfirmSubmit>
          </DangerZone>
        </div>
      )}
    </div>
  );
}

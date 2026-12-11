import { useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Album, Category } from '@/lib/photo';
import { FormActions } from './FormActions';
import { ConfirmSubmit } from './ConfirmSubmit';
import { useDirty } from './use-dirty';

const selectClass = 'h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:ring-[3px] focus-visible:ring-ring/40';

export function AlbumForm({ album, categories }: { album?: Album; categories: Category[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const { dirty } = useDirty(formRef, album ? 'os dados do álbum' : 'o álbum novo');

  return (
    <form ref={formRef} action="/admin/guardar" method="post" data-admin-save data-astro-reload
      className="grid gap-5 rounded-md border bg-card p-5 sm:p-6">
      <input type="hidden" name="action" value="save-album" />
      {album && <input type="hidden" name="id" value={album.id} />}
      <div className="grid gap-2">
        <Label htmlFor="album-titulo">Título</Label>
        <Input id="album-titulo" name="title" defaultValue={album?.title} maxLength={120} required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="album-categoria">Categoria</Label>
          <select id="album-categoria" name="category" required defaultValue={album?.category_id ?? ''} className={selectClass}>
            <option value="" disabled>Escolher categoria</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>
        {album && (
          <div className="grid gap-2">
            <Label htmlFor="album-estado">Visibilidade</Label>
            <select id="album-estado" name="status" defaultValue={album.status} className={selectClass}>
              <option value="draft">Rascunho</option>
              <option value="published">Publicado</option>
            </select>
          </div>
        )}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="album-descricao">Descrição (opcional)</Label>
        <Textarea id="album-descricao" name="description" rows={3} maxLength={3000} defaultValue={album?.description} />
      </div>
      <FormActions>
        <Button type="submit" disabled={Boolean(album) && !dirty}>{album ? 'Guardar álbum' : 'Criar álbum'}</Button>
      </FormActions>
    </form>
  );
}

export function DeleteAlbum({ album }: { album: Pick<Album, 'id' | 'title'> }) {
  return (
    <ConfirmSubmit fields={{ action: 'delete-album', id: album.id }} title="Apagar este álbum?"
      description={`O álbum «${album.title}» será removido.`} confirmLabel="Apagar álbum">
      <Button type="button" size="sm" variant="danger"><Trash2 aria-hidden="true" /> Apagar álbum</Button>
    </ConfirmSubmit>
  );
}

import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { ImageUp, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { preparePhoto, readTechnicalFields } from '@/lib/prepare-photo';
import { adminSaveError, confirmLeave, sendAdminForm, showAdminView } from '@/scripts/admin-save';

const batchLimit = 20;

type Upload = { id: string; file: File };

export function AlbumUpload({ albumId, published }: { albumId: string; published: boolean }) {
  const [files, setFiles] = useState<Upload[]>([]);
  const [failures, setFailures] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState('');
  const [changed, setChanged] = useState(false);
  const [ready, setReady] = useState(false);
  const busy = useRef(false);

  useEffect(() => setReady(true), []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!files.length || busy.current) return;
    busy.current = true;
    try {
      if (!await confirmLeave(form)) return;
      setMessage('');
      setFailures([]);
      const failed: Upload[] = [];
      const errors: string[] = [];
      for (const [index, upload] of files.entries()) {
        const { id, file } = upload;
        setProgress(`A adicionar ${index + 1} de ${files.length}…`);
        try {
          const [{ grelha, detalhe }, exif] = await Promise.all([preparePhoto(file), readTechnicalFields(file)]);
          const data = new FormData();
          data.set('action', 'add-photo');
          data.set('album', albumId);
          data.set('upload_id', id);
          data.set('status', 'published');
          data.set('title', file.name.replace(/\.[^.]+$/, '').trim().slice(0, 120).toWellFormed() || 'Fotografia');
          data.set('original', file);
          data.set('grelha', grelha, 'grelha.webp');
          data.set('detalhe', detalhe, 'detalhe.webp');
          for (const [name, value] of Object.entries(exif)) if (value) data.set(name, value);
          await sendAdminForm(data);
        } catch (error) {
          failed.push(upload);
          errors.push(`${file.name} — ${adminSaveError(error)}`);
        }
      }
      const added = files.length - failed.length;
      setFiles(failed);
      setFailures(errors);
      const input = form.querySelector<HTMLInputElement>('input[type="file"]');
      if (input) input.value = '';
      if (!failed.length && form.isConnected) {
        form.removeAttribute('data-dirty');
        await showAdminView(`/admin/album/${albumId}?guardado=fotos-album-adicionadas`);
      } else {
        const summary = added === 1 ? '1 fotografia adicionada.' : `${added} fotografias adicionadas.`;
        const failedSummary = failed.length === 1 ? '1 falhou.' : `${failed.length} falharam.`;
        setMessage(`${summary} ${failedSummary}`);
        if (added) setChanged(true);
      }
    } catch (error) {
      setMessage(adminSaveError(error));
    } finally {
      busy.current = false;
      setProgress('');
    }
  }

  return (
    <form onSubmit={submit} aria-labelledby="album-upload-titulo" aria-busy={progress ? true : undefined}
      data-dirty={files.length ? 'true' : undefined} data-dirty-label="o carregamento do álbum"
      className="grid gap-3 rounded-md border bg-card p-5 sm:p-6">
      <Label id="album-upload-titulo" htmlFor="album-fotos">Adicionar fotografias</Label>
      <Input id="album-fotos" type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" disabled={!ready || Boolean(progress)}
        aria-describedby="album-fotos-nota"
        onChange={(event) => {
          const selected = Array.from(event.target.files ?? []);
          setFailures([]);
          setMessage('');
          if (selected.length > batchLimit) {
            event.target.value = '';
            setFiles([]);
            setMessage(`Escolhe até ${batchLimit} fotografias de cada vez.`);
          } else setFiles(selected.map((file) => ({ id: crypto.randomUUID(), file })));
        }} />
      <p id="album-fotos-nota" className="text-[13px] text-quiet">Até 20 ficheiros JPEG, PNG, WebP ou AVIF de 45 MB cada. Os originais ficam guardados em privado.</p>
      {published && <p className="text-[13px] text-quiet">As fotografias ficam visíveis na galeria assim que forem carregadas.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!files.length || Boolean(progress)}>
          {progress ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <ImageUp aria-hidden="true" />}
          {progress || (failures.length ? 'Voltar a tentar' : 'Carregar fotografias')}
        </Button>
        {changed && <Button asChild variant="outline"><a href={`/admin/album/${albumId}?guardado=fotos-album-adicionadas`}>Atualizar a lista</a></Button>}
      </div>
      <p role="status" className="text-[13px] empty:sr-only">{message}</p>
      {!!failures.length && (
        <ul className="grid gap-1 break-words text-[13px] text-danger">
          {failures.map((error, index) => <li key={index}>{error}</li>)}
        </ul>
      )}
    </form>
  );
}

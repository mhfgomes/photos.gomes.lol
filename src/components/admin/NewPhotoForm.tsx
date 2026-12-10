import { useEffect, useRef, useState, type DragEvent, type SubmitEvent } from 'react';
import { ImageUp, LoaderCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { preparePhoto, readTechnicalFields, validateOriginal } from '@/lib/prepare-photo';
import type { Category } from '@/lib/photo';
import { PhotoFields, initialValues, type PhotoValues } from './PhotoFields';

type Stage = 'idle' | 'preparing' | 'saving';

export function NewPhotoForm({ categories, onCancel }: { categories: Category[]; onCancel: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<PhotoValues>(() => initialValues());
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [message, setMessage] = useState('');
  const [stage, setStage] = useState<Stage>('idle');
  const [dragging, setDragging] = useState(false);
  const autoFilled = useRef(new Map<string, string>());
  const pendingExif = useRef<Promise<unknown>>(Promise.resolve());
  const busy = stage !== 'idle';

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function setValue<K extends keyof PhotoValues>(name: K, value: PhotoValues[K]) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  function choose(next: File | null) {
    setMessage('');
    // Limpa os campos preenchidos pelo EXIF da imagem anterior, se não tiverem sido editados.
    setValues((current) => {
      const copy = { ...current };
      for (const [name, value] of autoFilled.current) {
        const key = name as keyof PhotoValues;
        if (copy[key] === value) (copy as Record<string, string>)[key] = '';
      }
      return copy;
    });
    autoFilled.current = new Map();
    setPreview('');
    setFile(null);
    if (!next) return;

    try {
      validateOriginal(next);
    } catch (error) {
      setMessage((error as Error).message);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setFile(next);
    setPreview(URL.createObjectURL(next));
    pendingExif.current = readTechnicalFields(next).then((fields) => {
      if (inputRef.current?.files?.[0] !== next) return;
      setValues((current) => {
        const copy = { ...current } as Record<string, string>;
        for (const [name, value] of Object.entries(fields)) {
          if (value && !copy[name]) {
            copy[name] = value;
            autoFilled.current.set(name, value);
          }
        }
        return copy as PhotoValues;
      });
    });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    const dropped = event.dataTransfer.files;
    if (!dropped.length || !inputRef.current) return;
    inputRef.current.files = dropped;
    choose(dropped[0]);
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = formRef.current;
    if (!file || !form) {
      setMessage('Escolhe uma imagem para adicionar.');
      return;
    }

    setStage('preparing');
    setMessage('');
    try {
      await pendingExif.current;
      const { grelha, detalhe } = await preparePhoto(file);
      const data = new FormData(form);
      data.set('original', file);
      data.set('grelha', grelha, 'grelha.webp');
      data.set('detalhe', detalhe, 'detalhe.webp');
      setStage('saving');
      const response = await fetch(form.getAttribute('action')!, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: data,
      });
      if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
        throw new Error('Atualiza o painel para verificar a sessão e tenta novamente.');
      }
      const { error } = await response.json() as { error?: string };
      if (!response.ok) throw new Error(error || 'Não foi possível guardar a fotografia.');
      window.location.assign('/admin?guardado=1');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Tenta novamente.');
      setStage('idle');
    }
  }

  return (
    <form ref={formRef} action="/admin/guardar" method="post" onSubmit={submit}
      className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
      <input type="hidden" name="action" value="add-photo" />

      <div className="lg:sticky lg:top-6 lg:self-start">
        <label
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'relative grid min-h-64 cursor-pointer place-items-center rounded-md border border-dashed border-input bg-paper p-4 text-center transition-colors',
            'has-[:focus-visible]:border-ink has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/15',
            dragging && 'border-ink bg-mat',
            preview && 'border-solid bg-mat p-3',
            busy && 'pointer-events-none opacity-70',
          )}
        >
          <input ref={inputRef} type="file" required disabled={busy} aria-label="Imagem"
            accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only"
            onChange={(event) => choose(event.target.files?.[0] ?? null)} />
          {preview ? (
            <img src={preview} alt="Pré-visualização da fotografia escolhida" className="max-h-[60svh] w-auto max-w-full" />
          ) : (
            <span className="grid justify-items-center gap-2 text-sm">
              <ImageUp className="size-6 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
              <span className="font-medium">Escolhe ou arrasta uma imagem</span>
              <span className="text-[13px] text-muted-foreground">JPEG, PNG, WebP ou AVIF, até 45 MB</span>
            </span>
          )}
        </label>
        {file && (
          <p className="mt-2 flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
            <span className="truncate">{file.name}</span>
            <Button type="button" variant="ghost" size="sm" disabled={busy}
              onClick={() => { if (inputRef.current) inputRef.current.value = ''; choose(null); }}>
              <X aria-hidden="true" /> Trocar
            </Button>
          </p>
        )}
        <p className="mt-2 text-[13px] text-muted-foreground">
          A ficha técnica é preenchida a partir do EXIF. Podes descarregar o original pelo painel.
        </p>
      </div>

      <div className="grid gap-8">
        <PhotoFields categories={categories} values={values} onChange={setValue} idPrefix="nova"
          autoFilled={new Set(autoFilled.current.keys())} />
        <div className="flex flex-wrap items-center gap-3 border-t pt-6">
          <Button type="submit" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            {stage === 'preparing' ? 'A preparar a fotografia…' : stage === 'saving' ? 'A guardar a fotografia…' : 'Guardar fotografia'}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button>
          <p aria-live="polite" className="text-sm text-destructive">{message}</p>
        </div>
      </div>
    </form>
  );
}

import { useEffect, useRef, useState, type DragEvent, type SubmitEvent } from 'react';
import { navigate } from 'astro:transitions/client';
import { ImageUp, LoaderCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { preparePhoto, readTechnicalFields, validateOriginal } from '@/lib/prepare-photo';
import type { Category } from '@/lib/photo';
import { PhotoFields, initialValues, type PhotoValues } from './PhotoFields';
import { FormActions } from './FormActions';

type Stage = 'idle' | 'preparing' | 'saving';

export function NewPhotoForm({ categories }: { categories: Category[] }) {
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
      await navigate('/admin?guardado=foto-adicionada');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Tenta novamente.');
      setStage('idle');
    }
  }

  return (
    <form ref={formRef} action="/admin/guardar" method="post" data-astro-reload onSubmit={submit}
      className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <input type="hidden" name="action" value="add-photo" />

      <div className="lg:sticky lg:top-8 lg:self-start">
        <label
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'relative grid min-h-72 cursor-pointer place-items-center rounded-md border border-dashed border-input bg-card p-6 text-center transition-colors hover:border-quiet sm:min-h-96',
            'has-[:focus-visible]:border-ink has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/15',
            dragging && 'border-ink bg-mat',
            preview && 'border-solid border-transparent bg-mat p-[6%] hover:border-transparent',
            busy && 'pointer-events-none opacity-70',
          )}
        >
          <input ref={inputRef} type="file" required disabled={busy} aria-label="Imagem"
            accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only"
            onChange={(event) => choose(event.target.files?.[0] ?? null)} />
          {preview ? (
            <img src={preview} alt="Pré-visualização da fotografia escolhida"
              className="max-h-[62svh] w-auto max-w-full shadow-[0_1px_2px_rgb(0_0_0/0.12)]" />
          ) : (
            <span className="grid justify-items-center gap-2">
              <ImageUp className="mb-2 size-7 text-quiet" strokeWidth={1.25} aria-hidden="true" />
              <span className="text-[17px] font-medium tracking-[-0.01em]">Escolhe ou arrasta uma imagem</span>
              <span className="text-[13px] text-quiet">JPEG, PNG, WebP ou AVIF, até 45 MB</span>
            </span>
          )}
        </label>
        {file ? (
          <div className="mt-3 flex items-center justify-between gap-3 text-[13px]">
            <span className="min-w-0">
              <span className="block truncate font-medium">{file.name}</span>
              <span className="text-quiet num">{(file.size / 1024 / 1024).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB</span>
            </span>
            <Button type="button" variant="outline" size="sm" disabled={busy}
              onClick={() => { if (inputRef.current) inputRef.current.value = ''; choose(null); }}>
              <X aria-hidden="true" /> Trocar imagem
            </Button>
          </div>
        ) : (
          <p className="mt-3 max-w-[48ch] text-[13px] leading-snug text-quiet">
            O original fica guardado em privado, com o EXIF intacto, e podes descarregá-lo mais tarde na ficha da fotografia.
          </p>
        )}
      </div>

      <div className="grid gap-10">
        <PhotoFields categories={categories} values={values} onChange={setValue} idPrefix="nova"
          autoFilled={new Set(autoFilled.current.keys())} />
        <FormActions message={message}>
          <Button type="submit" size="lg" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            {stage === 'preparing' ? 'A preparar a fotografia…' : stage === 'saving' ? 'A guardar a fotografia…' : 'Adicionar fotografia'}
          </Button>
          {!busy && <Button asChild variant="ghost" size="lg"><a href="/admin">Cancelar</a></Button>}
        </FormActions>
      </div>
    </form>
  );
}

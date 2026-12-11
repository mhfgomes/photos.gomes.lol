import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type SubmitEvent } from 'react';
import { navigate } from 'astro:transitions/client';
import { Check, ImagePlus, LoaderCircle, Pencil, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { preparePhoto, validateOriginal } from '@/lib/prepare-photo';
import { photoImage, type Photo } from '@/lib/photo';
import {
  equipmentImage, equipmentImageCreditLimit, equipmentImageProvenanceLabels, equipmentImageSourceLimit,
  type EquipmentGalleryPhoto, type EquipmentImage, type EquipmentImageProvenance, type EquipmentKind,
  type EquipmentWithPhotos,
} from '@/lib/equipment';
import { equipmentImageCaption } from '@/lib/equipment-caption';
import { ConfirmSubmit } from './ConfirmSubmit';

const hint = 'text-[13px] leading-snug text-quiet';
const frameShadow = 'shadow-[0_1px_2px_rgb(0_0_0/0.12)]';
/** Foto à esquerda e campos à direita, a toda a largura da grelha; em mobile empilha. */
const detailsLayout = 'grid gap-x-5 gap-y-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,26rem)]';

/** «esta câmara», «esta objetiva», «este acessório». */
export const thisKind: Record<EquipmentKind, string> = {
  camera: 'esta câmara', lens: 'esta objetiva', accessory: 'este acessório',
};

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function count(value: number, one: string, many: string) {
  return `${value} ${value === 1 ? one : many}`;
}

/** Rascunhos só se veem no painel; o resto da galeria tem página pública. */
function galleryHref(photo: EquipmentGalleryPhoto) {
  return photo.status === 'published' ? `/foto/${photo.slug}` : `/admin/${photo.id}`;
}

function DraftMark({ status }: { status: Photo['status'] }) {
  if (status === 'published') return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-quiet">
      <span aria-hidden="true" className="size-1.5 rounded-full border border-current" />
      Rascunho
    </span>
  );
}

/** Resumo na linha fechada: as miniaturas das duas origens, separadas por um fio. */
export function PhotoStrip({ item }: { item: EquipmentWithPhotos }) {
  const own = item.images.filter((image) => !image.deleting).slice(0, 4);
  const gallery = item.galleryPhotos.slice(0, 6);
  if (!own.length && !gallery.length) return null;
  const thumb = 'h-11 w-auto max-w-[5.5rem] object-contain';
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2" aria-hidden="true">
      {own.length > 0 && (
        <div className="flex gap-1.5">
          {own.map((image) => (
            <span key={image.id} className="grid h-14 place-items-center bg-mat px-1.5">
              <img src={equipmentImage(image.id, 'grelha')} alt="" width={image.width} height={image.height}
                loading="lazy" decoding="async" className={thumb} />
            </span>
          ))}
        </div>
      )}
      {own.length > 0 && gallery.length > 0 && <span className="h-8 border-l" />}
      {gallery.length > 0 && (
        <div className="flex gap-1">
          {gallery.map((photo) => (
            <img key={photo.id} src={photoImage(photo.id, 'grelha', true)} alt="" width={photo.width} height={photo.height}
              loading="lazy" decoding="async"
              className={cn('h-14 w-auto max-w-[6rem] object-cover', photo.status !== 'published' && 'opacity-55')} />
          ))}
        </div>
      )}
    </div>
  );
}

export function photoSummary(item: EquipmentWithPhotos) {
  const own = item.images.filter((image) => !image.deleting).length;
  const gallery = item.galleryPhotos.length;
  const parts = [
    own && count(own, 'foto do equipamento', 'fotos do equipamento'),
    gallery && count(gallery, 'fotografia da galeria', 'fotografias da galeria'),
  ].filter(Boolean) as string[];
  return new Intl.ListFormat('pt-PT', { type: 'conjunction' }).format(parts);
}

/* ---------- Fotos do próprio equipamento ---------- */

const provenances = Object.entries(equipmentImageProvenanceLabels) as [EquipmentImageProvenance, string][];
const provenanceHints: Record<EquipmentImageProvenance, string> = {
  own: 'Fotografada por ti. Não leva indicação na página pública.',
  illustrative: 'Mostra o mesmo modelo, não o teu exemplar.',
  third_party: 'Do fabricante, de uma loja ou de outro site.',
};

/**
 * Texto alternativo, origem, crédito e fonte. Servem a primeira foto ao criar, as fotos novas e a edição.
 * Crédito e fonte só aparecem quando a foto não é própria; numa foto própria ficam vazios.
 */
export function ImageDetailsFields({
  id, image, disabled, altPlaceholder,
}: {
  id: string;
  image?: Pick<EquipmentImage, 'alt' | 'provenance' | 'credit' | 'source_url'>;
  disabled?: boolean;
  altPlaceholder?: string;
}) {
  const [provenance, setProvenance] = useState<EquipmentImageProvenance>(image?.provenance ?? 'own');
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-alt`}>
          Texto alternativo <span className="font-normal text-quiet">(opcional)</span>
        </Label>
        <Input id={`${id}-alt`} name="alt" maxLength={250} defaultValue={image?.alt} readOnly={disabled}
          autoComplete="off" placeholder={altPlaceholder} aria-describedby={`${id}-alt-nota`} className="bg-card" />
        <p id={`${id}-alt-nota`} className={hint}>Descreve a foto para quem não a vê.</p>
      </div>
      <div className="grid gap-2">
        <span id={`${id}-origem`} className="text-sm font-medium leading-none">Origem</span>
        <RadioGroup name="provenance" required value={provenance} disabled={disabled} aria-labelledby={`${id}-origem`}
          aria-describedby={`${id}-origem-nota`}
          onValueChange={(value) => setProvenance(value as EquipmentImageProvenance)}
          className="grid-cols-3 gap-0 rounded-md border bg-paper p-0.5">
          {provenances.map(([value, label]) => (
            <Label key={value} htmlFor={`${id}-origem-${value}`}
              className="relative min-w-0 cursor-pointer justify-center rounded-[3px] px-1.5 py-2 text-center text-[13px] leading-tight font-normal text-quiet transition-colors hover:text-ink has-[[data-state=checked]]:bg-card has-[[data-state=checked]]:font-medium has-[[data-state=checked]]:text-ink has-[[data-state=checked]]:shadow-[0_0_0_1px_var(--rule)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-ink">
              <RadioGroupItem value={value} id={`${id}-origem-${value}`} className="sr-only" />
              {label}
            </Label>
          ))}
        </RadioGroup>
        <p id={`${id}-origem-nota`} className={hint} aria-live="polite">{provenanceHints[provenance]}</p>
      </div>
      {provenance !== 'own' && (
        <div className="grid gap-3 border-l-2 pl-3">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-credito`}>
              Crédito <span className="font-normal text-quiet">(opcional)</span>
            </Label>
            <Input id={`${id}-credito`} name="credit" maxLength={equipmentImageCreditLimit} defaultValue={image?.credit}
              readOnly={disabled} autoComplete="off" placeholder="Por exemplo, Fujifilm" className="bg-card" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-fonte`}>
              Fonte <span className="font-normal text-quiet">(opcional)</span>
            </Label>
            <Input id={`${id}-fonte`} name="source_url" type="url" inputMode="url" maxLength={equipmentImageSourceLimit}
              defaultValue={image?.source_url} readOnly={disabled} autoComplete="off" placeholder="https://"
              aria-describedby={`${id}-fonte-nota`} className="bg-card" />
            <p id={`${id}-fonte-nota`} className={hint}>
              Aparecem numa legenda discreta por baixo da foto. Sem crédito, mostra-se o site da fonte.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

/** A mesma legenda da página pública, em tamanho de painel. */
export function ImageCaption({ image, className }: { image: EquipmentImage; className?: string }) {
  const caption = equipmentImageCaption(image);
  if (!caption) return null;
  const { label, credit, href, prefix } = caption;
  return (
    <p className={cn('text-[12px] leading-snug text-quiet [overflow-wrap:anywhere]', className)}>
      {label}{label && credit && '. '}
      {credit && (
        <>
          {prefix}:{' '}
          {href ? (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow"
              className="underline decoration-rule underline-offset-2 hover:text-ink hover:decoration-current">{credit}</a>
          ) : credit}
        </>
      )}
    </p>
  );
}

function EditImage({ item, image, onCancel }: { item: EquipmentWithPhotos; image: EquipmentImage; onCancel: () => void }) {
  const id = useId();
  const firstField = useRef<HTMLFormElement>(null);
  useEffect(() => { firstField.current?.querySelector<HTMLInputElement>('input[name="alt"]')?.focus(); }, []);
  return (
    <li className="col-span-full min-w-0">
      <form ref={firstField} action="/admin/guardar" method="post" data-astro-reload
        aria-label={`Editar as informações da foto de ${item.name}`}
        className={detailsLayout}
        onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onCancel(); } }}>
        <input type="hidden" name="action" value="edit-equipment-image" />
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="image" value={image.id} />
        <div className="grid aspect-square place-items-center self-start bg-mat p-[9%]">
          <img src={equipmentImage(image.id, 'grelha')} alt="" width={image.width} height={image.height}
            className={cn('max-h-full max-w-full object-contain', frameShadow)} />
        </div>
        <div className="grid content-start gap-4">
          <ImageDetailsFields id={id} image={image} altPlaceholder={`Por exemplo, ${item.name} vista de frente`} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Guardar</Button>
            <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
          </div>
        </div>
      </form>
    </li>
  );
}

function OwnImage({ item, image }: { item: EquipmentWithPhotos; image: EquipmentImage }) {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (!editing && wasEditing.current) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const fields = { action: 'delete-equipment-image', id: item.id, image: image.id };
  if (image.deleting) {
    return (
      <li className="grid content-start gap-2">
        <div className="grid aspect-square place-items-center bg-mat p-4 text-center text-[13px] text-quiet">
          A remoção desta foto ficou a meio
        </div>
        <ConfirmSubmit fields={fields} title="Concluir a remoção desta foto?"
          description="A foto já não aparece na página pública. Concluir apaga as versões que restam."
          confirmLabel="Concluir remoção">
          <Button type="button" variant="outline" size="sm"
            className="justify-self-start border-danger/40 text-danger hover:bg-danger/8 hover:text-danger">
            <Trash2 aria-hidden="true" /> Concluir remoção
          </Button>
        </ConfirmSubmit>
      </li>
    );
  }
  if (editing) return <EditImage item={item} image={image} onCancel={() => setEditing(false)} />;
  return (
    <li className="grid min-w-0 content-start gap-2">
      <a href={equipmentImage(image.id, 'detalhe')} target="_blank" rel="noopener"
        className="grid aspect-square place-items-center bg-mat p-[9%]"
        aria-label={`Abrir a foto${image.alt ? ` «${image.alt}»` : ''} em tamanho grande`}>
        <img src={equipmentImage(image.id, 'grelha')} alt={image.alt} width={image.width} height={image.height}
          loading="lazy" decoding="async" className={cn('max-h-full max-w-full object-contain', frameShadow)} />
      </a>
      <div className="grid gap-0.5">
        <p className={cn('line-clamp-2 [overflow-wrap:anywhere]', image.alt ? 'text-[13px] leading-snug' : hint)}>
          {image.alt || 'Sem texto alternativo'}
        </p>
        <ImageCaption image={image} />
      </div>
      <div className="-ml-2 flex flex-wrap gap-0.5">
        <Button ref={editButton} type="button" variant="ghost" size="sm" className="text-quiet"
          onClick={() => setEditing(true)} aria-label="Editar as informações desta foto">
          <Pencil aria-hidden="true" /> Editar
        </Button>
        <ConfirmSubmit fields={fields} title="Remover esta foto do equipamento?"
          description="Sai da página pública. As fotografias da galeria não mudam."
          confirmLabel="Remover foto">
          <Button type="button" variant="ghost" size="sm" className="text-quiet hover:text-danger" aria-label="Remover esta foto">
            <Trash2 aria-hidden="true" /> Remover
          </Button>
        </ConfirmSubmit>
      </div>
    </li>
  );
}

export type Stage = 'idle' | 'preparing' | 'saving';

/**
 * Prepara as versões WebP no browser e envia só essas, à espera de JSON. O ficheiro escolhido não sai do browser.
 * `data` deve ser lido antes de desativar campos: os desativados ficam fora do FormData.
 */
export async function sendWithImage(
  form: HTMLFormElement, data: FormData, file: File, onStage: (stage: Stage) => void, fallback: string,
) {
  onStage('preparing');
  const { grelha, detalhe } = await preparePhoto(file);
  data.set('grelha', grelha, 'grelha.webp');
  data.set('detalhe', detalhe, 'detalhe.webp');
  onStage('saving');
  const response = await fetch(form.getAttribute('action')!, {
    method: 'POST', headers: { Accept: 'application/json' }, body: data,
  });
  if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Atualiza o painel para verificar a sessão e tenta novamente.');
  }
  const { error } = await response.json() as { error?: string };
  if (!response.ok) throw new Error(error || fallback);
}

function UploadImage({ item }: { item: EquipmentWithPhotos }) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [message, setMessage] = useState('');
  const [stage, setStage] = useState<Stage>('idle');
  const [dragging, setDragging] = useState(false);
  const busy = stage !== 'idle';

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function choose(next: File | null) {
    setMessage('');
    setPreview('');
    setFile(null);
    if (!next) {
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    try {
      validateOriginal(next);
    } catch (error) {
      setMessage((error as Error).message);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files;
    if (busy || !dropped.length || !inputRef.current) return;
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
    // Lido antes de mudar o estado: os campos desativados durante o envio ficariam de fora.
    const data = new FormData(form);
    setMessage('');
    try {
      await sendWithImage(form, data, file, setStage, 'Não foi possível adicionar a foto.');
      await navigate(`/admin/equipamento?item=${item.id}&guardado=imagem-adicionada`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Tenta novamente.');
      setStage('idle');
    }
  }

  return (
    <li className={cn('min-w-0', file && 'col-span-full')}>
      <form ref={formRef} action="/admin/guardar" method="post" data-astro-reload onSubmit={submit}
        aria-label={`Adicionar foto de ${item.name}`}
        className={file ? detailsLayout : 'grid gap-3'}>
        <input type="hidden" name="action" value="add-equipment-image" />
        <input type="hidden" name="id" value={item.id} />
        <label
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'grid aspect-square cursor-pointer place-items-center rounded-sm border border-dashed border-input p-3 text-center transition-colors hover:border-quiet',
            'has-[:focus-visible]:border-ink has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/15',
            dragging && 'border-ink bg-mat',
            preview && 'border-solid border-transparent bg-mat p-[9%] hover:border-transparent',
            busy && 'pointer-events-none opacity-70',
          )}>
          <input ref={inputRef} type="file" required disabled={busy} aria-label="Imagem do equipamento"
            accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only"
            onChange={(event) => choose(event.target.files?.[0] ?? null)} />
          {preview ? (
            <img src={preview} alt="Pré-visualização da foto escolhida" className={cn('max-h-full max-w-full object-contain', frameShadow)} />
          ) : (
            <span className="grid justify-items-center gap-1.5">
              <ImagePlus className="mb-1 size-5 text-quiet" strokeWidth={1.4} aria-hidden="true" />
              <span className="text-[13px] font-medium leading-tight">Adicionar foto</span>
              <span className="hidden text-[12px] leading-tight text-quiet sm:block">Escolhe ou arrasta</span>
            </span>
          )}
        </label>

        {file ? (
          <div className="grid content-start gap-3">
            <p className="min-w-0 text-[13px]">
              <span className="block truncate font-medium">{file.name}</span>
              <span className="num text-quiet">
                {(file.size / 1024 / 1024).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB
              </span>
            </p>
            <ImageDetailsFields id={id} disabled={busy} altPlaceholder={`Por exemplo, ${item.name} vista de frente`} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {stage === 'preparing' ? 'A preparar…' : stage === 'saving' ? 'A guardar…' : 'Adicionar foto'}
              </Button>
              {!busy && <Button type="button" variant="ghost" onClick={() => choose(null)}>Cancelar</Button>}
            </div>
          </div>
        ) : null}
        <p aria-live="polite" className="text-[13px] leading-snug text-danger empty:hidden sm:col-span-2">{message}</p>
      </form>
    </li>
  );
}

/* ---------- Fotografias da galeria ---------- */

function LinkedPhotos({ photos }: { photos: EquipmentGalleryPhoto[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-4">
      {photos.map((photo) => (
        <li key={photo.id} className="min-w-0">
          <a href={galleryHref(photo)} className="group block outline-offset-4">
            <img src={photoImage(photo.id, 'grelha', true)} alt="" width={photo.width} height={photo.height}
              loading="lazy" decoding="async"
              className={cn('h-28 w-auto max-w-[12rem] bg-mat object-cover sm:h-32',
                photo.status !== 'published' && 'opacity-60')} />
            <span className="mt-1.5 block max-w-[10rem] truncate text-[13px] font-medium group-hover:underline group-hover:underline-offset-4">
              {photo.title}
            </span>
            <span className="block text-[12px]"><DraftMark status={photo.status} /></span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function GalleryPicker({
  item, options, onCancel,
}: {
  item: EquipmentWithPhotos;
  options: EquipmentGalleryPhoto[];
  onCancel: () => void;
}) {
  const id = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState(() => new Set(item.galleryPhotos.map((photo) => photo.id)));
  const [query, setQuery] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const initial = useMemo(() => new Set(item.galleryPhotos.map((photo) => photo.id)), [item]);
  const changed = selected.size !== initial.size || [...selected].some((photoId) => !initial.has(photoId));
  const term = normalize(query.trim());
  const visible = (photo: EquipmentGalleryPhoto) =>
    (!onlySelected || selected.has(photo.id)) && (!term || normalize(photo.title).includes(term));
  const shown = options.filter(visible).length;

  useEffect(() => { searchRef.current?.focus({ preventScroll: true }); }, []);

  function toggle(photoId: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(photoId); else next.delete(photoId);
      return next;
    });
  }

  return (
    <form action="/admin/guardar" method="post" data-astro-reload aria-label={`Escolher fotografias feitas com ${item.name}`}
      className="grid gap-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); onCancel(); }
      }}>
      <input type="hidden" name="action" value="save-equipment-links" />
      <input type="hidden" name="id" value={item.id} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-quiet" aria-hidden="true" />
          <Input ref={searchRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Procurar pelo título" aria-label="Procurar fotografias pelo título" className="pl-9" />
        </div>
        <div role="group" aria-label="Mostrar" className="grid grid-cols-2 rounded-md bg-mat p-[3px]">
          {([[false, 'Todas'], [true, 'Escolhidas']] as const).map(([value, label]) => (
            <button key={label} type="button" aria-pressed={onlySelected === value} onClick={() => setOnlySelected(value)}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[3px] px-3 text-sm text-quiet transition-colors outline-none hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-[0_1px_2px_rgb(0_0_0/0.08)]">
              {label} <span className="num font-normal text-quiet">{value ? selected.size : options.length}</span>
            </button>
          ))}
        </div>
      </div>

      {options.length === 0 ? (
        <p className={cn('border-y py-5', hint)}>
          Ainda não há fotografias na galeria. <a href="/admin/nova" className="text-ink underline underline-offset-4">Adicionar fotografia</a>
        </p>
      ) : (
        <>
          {/* As escondidas pelo filtro continuam no formulário: só deixam de se ver. */}
          <ul className="grid max-h-[min(34rem,60svh)] grid-cols-3 gap-x-3 gap-y-4 overflow-y-auto p-1 sm:grid-cols-4 xl:grid-cols-5">
            {options.map((photo) => {
              const checked = selected.has(photo.id);
              return (
                <li key={photo.id} hidden={!visible(photo)} className="min-w-0">
                  <label htmlFor={`${id}-${photo.id}`} className="group block cursor-pointer rounded-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-ink">
                    <input id={`${id}-${photo.id}`} type="checkbox" name="photos" value={photo.id} checked={checked}
                      onChange={(event) => toggle(photo.id, event.target.checked)} className="sr-only" />
                    <span className={cn('relative grid aspect-square place-items-center bg-mat p-[8%] transition-shadow',
                      checked ? 'shadow-[inset_0_0_0_2px_var(--ink)]' : 'group-hover:shadow-[inset_0_0_0_1px_var(--input)]')}>
                      <img src={photoImage(photo.id, 'grelha', true)} alt="" width={photo.width} height={photo.height}
                        loading="lazy" decoding="async" className={cn('max-h-full max-w-full object-contain', frameShadow)} />
                      <span aria-hidden="true" className={cn(
                        'absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full border transition-colors',
                        checked ? 'border-ink bg-ink text-paper' : 'border-input bg-card/85 text-transparent')}>
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                    </span>
                    <span className="mt-1.5 block truncate text-[13px] leading-snug font-medium">{photo.title}</span>
                    <span className="block text-[12px]"><DraftMark status={photo.status} /></span>
                  </label>
                </li>
              );
            })}
          </ul>
          {shown === 0 && (
            <p className={hint}>
              {onlySelected && !term ? 'Ainda não escolheste nenhuma fotografia.' : 'Nenhuma fotografia com esse título.'}
            </p>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        <Button type="submit" disabled={!changed}>Guardar fotografias associadas</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <span className={cn('ml-auto', hint)} aria-live="polite">
          {selected.size === 0 ? 'Nenhuma escolhida' : count(selected.size, 'escolhida', 'escolhidas')}
        </span>
      </div>
    </form>
  );
}

/* ---------- Painel com os dois grupos ---------- */

export function EquipmentPhotosPanel({
  item, options, id,
}: {
  item: EquipmentWithPhotos;
  options: EquipmentGalleryPhoto[];
  id: string;
}) {
  const [picking, setPicking] = useState(false);
  const pickButton = useRef<HTMLButtonElement>(null);
  const wasPicking = useRef(false);
  const drafts = item.galleryPhotos.filter((photo) => photo.status !== 'published').length;

  useEffect(() => {
    if (!picking && wasPicking.current) pickButton.current?.focus();
    wasPicking.current = picking;
  }, [picking]);

  const heading = 'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1';
  return (
    <div id={id} className="mt-4 grid gap-8 rounded-md border bg-card p-4 sm:p-5">
      <section aria-labelledby={`${id}-proprias`} className="grid gap-4">
        <div className={heading}>
          <div>
            <h4 id={`${id}-proprias`} className="text-[15px] font-medium">Fotos do equipamento</h4>
            <p className={`mt-0.5 ${hint}`}>Mostram o próprio objeto ou o mesmo modelo. Ficam públicas assim que as adicionas.</p>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 xl:grid-cols-4">
          {item.images.map((image) => <OwnImage key={image.id} item={item} image={image} />)}
          <UploadImage item={item} />
        </ul>
      </section>

      <section aria-labelledby={`${id}-galeria`} className="grid gap-4 border-t pt-6">
        <div className={heading}>
          <div>
            <h4 id={`${id}-galeria`} className="text-[15px] font-medium">Fotografias feitas com {thisKind[item.kind]}</h4>
            <p className={`mt-0.5 max-w-[60ch] ${hint}`}>
              Escolhidas na galeria, onde continuam. Os rascunhos só aparecem na página pública depois de publicados.
            </p>
          </div>
          {!picking && (
            <Button ref={pickButton} type="button" variant="outline" size="sm" onClick={() => setPicking(true)}>
              {item.galleryPhotos.length ? 'Alterar escolha' : 'Escolher fotografias'}
            </Button>
          )}
        </div>
        {picking ? (
          <GalleryPicker item={item} options={options} onCancel={() => setPicking(false)} />
        ) : item.galleryPhotos.length ? (
          <>
            <LinkedPhotos photos={item.galleryPhotos} />
            {drafts > 0 && (
              <p className={hint}>
                {drafts === 1 ? '1 rascunho ainda não aparece' : `${drafts} rascunhos ainda não aparecem`} na página pública.
              </p>
            )}
          </>
        ) : (
          <p className={cn('border-t border-dashed pt-4', hint)}>Ainda nenhuma fotografia associada.</p>
        )}
      </section>
    </div>
  );
}

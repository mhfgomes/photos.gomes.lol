import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type SubmitEvent } from 'react';
import {
  ArrowLeft, ArrowRight, Check, CircleAlert, ImagePlus, LoaderCircle, Pencil, Search, Sparkles, Star, Trash2, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { preparePhoto, validateOriginal } from '@/lib/prepare-photo';
import { photoImage, type Photo } from '@/lib/photo';
import {
  equipmentImage, equipmentImageCreditLimit, equipmentImageProvenanceLabels, equipmentImageSourceLimit,
  type EquipmentGalleryOption, type EquipmentGalleryPhoto, type EquipmentImage, type EquipmentImageProvenance,
  type EquipmentKind, type EquipmentWithPhotos,
} from '@/lib/equipment';
import { equipmentImageCaption } from '@/lib/equipment-caption';
import { adminSaveError, saveAdminForm, sendAdminForm, showAdminView } from '@/scripts/admin-save';
import { ConfirmSubmit } from './ConfirmSubmit';
import { FormActions } from './FormActions';
import { useDirty } from './use-dirty';

const hint = 'text-[13px] leading-snug text-quiet';
const frameShadow = 'shadow-[0_1px_2px_rgb(0_0_0/0.12)]';
/** Foto à esquerda e campos à direita; em mobile empilha. */
const detailsLayout = 'grid gap-x-5 gap-y-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,26rem)]';
const accepted = 'image/jpeg,image/png,image/webp,image/avif';

/** «esta câmara», «esta objetiva», «este acessório». */
export const thisKind: Record<EquipmentKind, string> = {
  camera: 'esta câmara', lens: 'esta objetiva', accessory: 'este acessório',
};

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const modelKey = (value: string) => normalize(value).replace(/[^a-z0-9]/g, '');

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

/**
 * Sugestões pelo EXIF: fotografias cuja câmara (ou objetiva) coincide com o nome do equipamento.
 * Só sugerem; a associação continua a ser escolhida e guardada à mão.
 */
export function exifMatches(item: Pick<EquipmentWithPhotos, 'kind' | 'name'>, options: EquipmentGalleryOption[]) {
  if (item.kind === 'accessory') return [];
  const name = modelKey(item.name);
  if (name.length < 3) return [];
  return options.filter((photo) => {
    const exif = modelKey(item.kind === 'camera' ? photo.camera : photo.lens);
    return exif.length >= 3 && (exif === name || (Math.min(exif.length, name.length) >= 5 && (exif.includes(name) || name.includes(exif))));
  });
}

/* ---------- Detalhes de uma foto do equipamento ---------- */

const provenances = Object.entries(equipmentImageProvenanceLabels) as [EquipmentImageProvenance, string][];
const provenanceHints: Record<EquipmentImageProvenance, string> = {
  own: 'Fotografada por ti. Não leva indicação na página pública.',
  illustrative: 'Mostra o mesmo modelo, não o teu exemplar.',
  third_party: 'Do fabricante, de uma loja ou de outro site.',
};

/**
 * Texto alternativo, origem, crédito e fonte. Crédito e fonte só aparecem quando a foto não é própria.
 * Com `withAlt={false}` serve várias fotos de uma vez, e cada uma recebe o seu texto alternativo à parte.
 */
export function ImageDetailsFields({
  id, image, disabled, altPlaceholder, withAlt = true,
}: {
  id: string;
  image?: Pick<EquipmentImage, 'alt' | 'provenance' | 'credit' | 'source_url'>;
  disabled?: boolean;
  altPlaceholder?: string;
  withAlt?: boolean;
}) {
  const [provenance, setProvenance] = useState<EquipmentImageProvenance>(image?.provenance ?? 'own');
  return (
    <>
      {withAlt && (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-alt`}>
            Texto alternativo <span className="font-normal text-quiet">(opcional)</span>
          </Label>
          <Input id={`${id}-alt`} name="alt" maxLength={250} defaultValue={image?.alt} readOnly={disabled}
            autoComplete="off" placeholder={altPlaceholder} aria-describedby={`${id}-alt-nota`} className="bg-card" />
          <p id={`${id}-alt-nota`} className={hint}>Descreve a foto para quem não a vê.</p>
        </div>
      )}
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

function EditImage({ item, image, onClose }: { item: EquipmentWithPhotos; image: EquipmentImage; onClose: () => void }) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const { guard } = useDirty(formRef, 'as informações de uma foto');
  useEffect(() => { formRef.current?.querySelector<HTMLInputElement>('input[name="alt"]')?.focus(); }, []);
  const cancel = () => guard(onClose);
  return (
    <li className="col-span-full min-w-0 rounded-md border bg-card p-4">
      <form ref={formRef} action="/admin/guardar" method="post" data-admin-save data-astro-reload
        aria-label={`Editar as informações da foto de ${item.name}`} className={detailsLayout}
        onKeyDown={(event) => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); void cancel(); } }}>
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
            <Button type="submit">Guardar informações</Button>
            <Button type="button" variant="ghost" onClick={() => void cancel()}>Cancelar</Button>
          </div>
        </div>
      </form>
    </li>
  );
}

/* ---------- Fotos do equipamento, com ordem e capa ---------- */

function PendingRemoval({ item, image }: { item: EquipmentWithPhotos; image: EquipmentImage }) {
  return (
    <li className="grid content-start gap-2">
      <div className="grid aspect-square place-items-center bg-mat p-4 text-center text-[13px] text-quiet">
        A remoção desta foto ficou a meio
      </div>
      <ConfirmSubmit fields={{ action: 'delete-equipment-image', id: item.id, image: image.id }}
        title="Concluir a remoção desta foto?"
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

/**
 * As fotos próprias pela ordem da página pública. A primeira é a capa. Mudar a ordem ou a capa fica
 * pendente até «Guardar ordem», para se poder rever antes.
 */
function OwnImages({ item }: { item: EquipmentWithPhotos }) {
  const active = useMemo(() => item.images.filter((image) => !image.deleting), [item]);
  const pending = item.images.filter((image) => image.deleting);
  const [order, setOrder] = useState(active);
  const [editing, setEditing] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [message, setMessage] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const pendingFocus = useRef<{ id: string; target: string } | null>(null);
  const changed = order.some((image, index) => image.id !== active[index]?.id);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const card = listRef.current?.querySelector<HTMLElement>(`[data-image="${target.id}"]`);
    const preferred = card?.querySelector<HTMLButtonElement>(target.target);
    (preferred && !preferred.disabled ? preferred : card?.querySelector<HTMLButtonElement>('button:not(:disabled)'))?.focus();
  }, [order, editing]);

  function place(from: number, to: number, target: string) {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [image] = next.splice(from, 1);
    next.splice(to, 0, image);
    setOrder(next);
    pendingFocus.current = { id: image.id, target };
    setAnnouncement(to === 0 ? 'Passou a ser a capa. Guarda a ordem para aplicar.' : `Posição ${to + 1} de ${next.length}.`);
  }

  async function reset() {
    setOrder(active);
    setMessage('');
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = formRef.current;
    if (!form || !changed) return;
    setMessage('');
    try {
      await saveAdminForm(form, new FormData(form));
    } catch (error) {
      setMessage(adminSaveError(error));
    }
  }

  return (
    <div className="grid gap-4">
      <ul ref={listRef} className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 xl:grid-cols-4">
        {order.map((image, index) => editing === image.id ? (
          <EditImage key={image.id} item={item} image={image} onClose={() => {
            pendingFocus.current = { id: image.id, target: '[data-action="edit"]' };
            setEditing(null);
          }} />
        ) : (
          <li key={image.id} data-image={image.id} className="grid min-w-0 content-start gap-2">
            <a href={equipmentImage(image.id, 'detalhe')} target="_blank" rel="noopener"
              className="relative grid aspect-square place-items-center bg-mat p-[9%]"
              aria-label={`Abrir a foto ${index + 1}${image.alt ? `, «${image.alt}»,` : ''} em tamanho grande`}>
              <img src={equipmentImage(image.id, 'grelha')} alt="" width={image.width} height={image.height}
                loading="lazy" decoding="async" className={cn('max-h-full max-w-full object-contain', frameShadow)} />
              {index === 0 && (
                <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-sm bg-card/92 px-1.5 py-0.5 text-[12px] font-medium shadow-[0_0_0_1px_var(--rule)]">
                  <Star className="size-3 fill-current" aria-hidden="true" /> Capa
                </span>
              )}
            </a>
            <div className="grid gap-0.5">
              <p className={cn('line-clamp-2 [overflow-wrap:anywhere]', image.alt ? 'text-[13px] leading-snug' : hint)}>
                {image.alt || 'Sem texto alternativo'}
              </p>
              <ImageCaption image={image} />
            </div>
            <div className="-ml-1.5 flex flex-wrap items-center gap-0.5">
              {order.length > 1 && (
                <>
                  <Button type="button" variant="ghost" size="icon" data-move="back" disabled={index === 0}
                    onClick={() => place(index, index - 1, '[data-move="back"]')}
                    aria-label={`Mover a foto ${index + 1} para trás`} title="Mover para trás" className="size-8 text-quiet hover:text-ink">
                    <ArrowLeft aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" data-move="forward" disabled={index === order.length - 1}
                    onClick={() => place(index, index + 1, '[data-move="forward"]')}
                    aria-label={`Mover a foto ${index + 1} para a frente`} title="Mover para a frente" className="size-8 text-quiet hover:text-ink">
                    <ArrowRight aria-hidden="true" />
                  </Button>
                  {index > 0 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => place(index, 0, '[data-action="edit"]')}
                      className="h-8 px-2 text-quiet" aria-label={`Usar a foto ${index + 1} como capa`}>
                      <Star aria-hidden="true" /> Capa
                    </Button>
                  )}
                </>
              )}
              <Button type="button" variant="ghost" size="icon" data-action="edit" onClick={() => setEditing(image.id)}
                aria-label={`Editar as informações da foto ${index + 1}`} title="Editar informações" className="size-8 text-quiet hover:text-ink">
                <Pencil aria-hidden="true" />
              </Button>
              <ConfirmSubmit fields={{ action: 'delete-equipment-image', id: item.id, image: image.id }}
                title="Remover esta foto do equipamento?"
                description="Sai da página pública. As fotografias da galeria não mudam."
                confirmLabel="Remover foto">
                <Button type="button" variant="ghost" size="icon" aria-label={`Remover a foto ${index + 1}`} title="Remover"
                  className="size-8 text-quiet hover:text-danger">
                  <Trash2 aria-hidden="true" />
                </Button>
              </ConfirmSubmit>
            </div>
          </li>
        ))}
        {pending.map((image) => <PendingRemoval key={image.id} item={item} image={image} />)}
      </ul>

      {changed && (
        <form ref={formRef} action="/admin/guardar" method="post" onSubmit={submit}
          data-dirty="true" data-dirty-label="a ordem das fotos" aria-label="Guardar a ordem das fotos">
          <input type="hidden" name="action" value="reorder-equipment-images" />
          <input type="hidden" name="id" value={item.id} />
          {order.map((image) => <input key={image.id} type="hidden" name="images" value={image.id} />)}
          <FormActions message={message}>
            <Button type="submit"><Check aria-hidden="true" /> Guardar ordem</Button>
            <Button type="button" variant="ghost" onClick={() => void reset()}>Repor</Button>
          </FormActions>
        </form>
      )}
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </div>
  );
}

/* ---------- Adicionar várias fotos ---------- */

type UploadState = 'waiting' | 'preparing' | 'saving' | 'done' | 'failed';
interface Upload { key: number; file: File; preview: string; alt: string; state: UploadState; error?: string }

let uploadKey = 0;
/**
 * Envios que falharam, por equipamento. Sobrevivem à atualização da vista (o módulo não é recarregado)
 * para que as fotos que falharam possam ser tentadas outra vez sem as escolher de novo.
 */
const leftovers: Map<string, { uploads: Upload[]; added: number }> = typeof window === 'undefined' ? new Map()
  : ((window as unknown as { __equipmentUploads?: Map<string, { uploads: Upload[]; added: number }> }).__equipmentUploads ??= new Map());

/** Prepara as versões WebP no browser e envia só essas. O ficheiro escolhido não sai do browser. */
export async function prepareImageData(data: FormData, file: File) {
  const { grelha, detalhe } = await preparePhoto(file);
  data.set('grelha', grelha, 'grelha.webp');
  data.set('detalhe', detalhe, 'detalhe.webp');
  return data;
}

function UploadImages({ item }: { item: EquipmentWithPhotos }) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [result, setResult] = useState('');
  // Lido depois de montar, para não divergir do HTML do servidor na hidratação.
  useEffect(() => {
    const restored = leftovers.get(item.id);
    if (!restored) return;
    leftovers.delete(item.id);
    setUploads(restored.uploads.map((upload) => ({ ...upload, preview: URL.createObjectURL(upload.file) })));
    setResult(`${count(restored.added, 'foto adicionada', 'fotos adicionadas')}. ${count(restored.uploads.length, 'falhou', 'falharam')}: revê o motivo e tenta outra vez.`);
  }, [item.id]);
  const [message, setMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    for (const upload of uploads) previews.current.add(upload.preview);
  }, [uploads]);
  useEffect(() => () => { for (const url of previews.current) URL.revokeObjectURL(url); }, []);

  function choose(files: FileList | File[] | null) {
    setMessage('');
    setResult('');
    const chosen: Upload[] = [];
    const rejected: string[] = [];
    for (const file of files ?? []) {
      try {
        validateOriginal(file);
        if (!file.type.startsWith('image/')) throw new Error('não é uma imagem');
        chosen.push({ key: uploadKey++, file, preview: URL.createObjectURL(file), alt: '', state: 'waiting' });
      } catch (error) {
        rejected.push(`${file.name}: ${(error as Error).message}`);
      }
    }
    if (inputRef.current) inputRef.current.value = '';
    setUploads((current) => [...current.filter((upload) => upload.state !== 'done'), ...chosen].slice(0, 20));
    if (rejected.length) setMessage(`Ficaram de fora: ${rejected.join('; ')}`);
  }

  function update(key: number, patch: Partial<Upload>) {
    setUploads((current) => current.map((upload) => (upload.key === key ? { ...upload, ...patch } : upload)));
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!busy) choose(event.dataTransfer.files);
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = formRef.current;
    const queue = uploads.filter((upload) => upload.state !== 'done');
    if (busy || !form || !queue.length) return;
    // Os detalhes partilhados (origem, crédito, fonte) leem-se uma vez, antes de desativar os campos.
    const shared = new FormData(form);
    setBusy(true);
    setMessage('');
    setResult('');
    let added = 0;
    let location = '';
    const failed: Upload[] = [];
    for (const upload of queue) {
      try {
        update(upload.key, { state: 'preparing', error: undefined });
        const data = new FormData();
        for (const name of ['action', 'id', 'provenance', 'credit', 'source_url']) {
          const value = shared.get(name);
          if (typeof value === 'string') data.set(name, value);
        }
        data.set('alt', upload.alt.trim());
        await prepareImageData(data, upload.file);
        update(upload.key, { state: 'saving' });
        location = await sendAdminForm(data);
        update(upload.key, { state: 'done' });
        added++;
      } catch (error) {
        const reason = adminSaveError(error);
        update(upload.key, { state: 'failed', error: reason });
        failed.push({ ...upload, state: 'failed', error: reason });
      }
    }
    setBusy(false);
    if (!added) {
      setResult(queue.length === 1 ? 'A foto não foi adicionada.' : 'Nenhuma foto foi adicionada.');
      return;
    }
    if (failed.length) leftovers.set(item.id, { uploads: failed, added });
    form.removeAttribute('data-dirty');
    const target = new URL(location, window.location.origin);
    if (added > 1 && !failed.length) target.searchParams.set('guardado', 'imagens-adicionadas');
    if (failed.length) target.searchParams.delete('guardado');
    await showAdminView(target.pathname + target.search);
  }

  async function clear() {
    setUploads([]);
    setMessage('');
    setResult('');
  }

  const waiting = uploads.filter((upload) => upload.state !== 'done').length;
  const progress = uploads.filter((upload) => upload.state === 'done').length;

  return (
    <form ref={formRef} action="/admin/guardar" method="post" onSubmit={submit}
      data-dirty={waiting > 0 || undefined} data-dirty-label="as fotos por adicionar"
      aria-label={`Adicionar fotos de ${item.name}`} className="grid gap-4">
      <input type="hidden" name="action" value="add-equipment-image" />
      <input type="hidden" name="id" value={item.id} />
      <label
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-input px-4 py-4 transition-colors hover:border-quiet',
          'has-[:focus-visible]:border-ink has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/15',
          dragging && 'border-ink bg-mat', busy && 'pointer-events-none opacity-60',
        )}>
        <input ref={inputRef} type="file" multiple disabled={busy} accept={accepted} className="sr-only"
          aria-label="Escolher fotos do equipamento" onChange={(event) => choose(event.target.files)} />
        <ImagePlus className="size-5 shrink-0 text-quiet" strokeWidth={1.4} aria-hidden="true" />
        <span className="grid gap-0.5">
          <span className="text-[14px] font-medium leading-tight">Adicionar fotos</span>
          <span className={hint}>Escolhe ou arrasta uma ou várias. Entram no fim; a capa só muda se a escolheres.</span>
        </span>
      </label>

      {result && (
        <p role="status" className="flex items-start gap-2 text-[13px] leading-snug">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" /> {result}
        </p>
      )}

      {uploads.length > 0 && (
        <div className="grid gap-5 rounded-md border bg-card p-4">
          <ul className="grid gap-3">
            {uploads.map((upload) => (
              <li key={upload.key} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-start gap-3">
                <span className="grid size-16 place-items-center bg-mat p-1">
                  <img src={upload.preview} alt="" className="max-h-full max-w-full object-contain" />
                </span>
                <div className="grid min-w-0 gap-1.5">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
                    <span className="min-w-0 truncate font-medium">{upload.file.name}</span>
                    <span className="num text-quiet">
                      {(upload.file.size / 1024 / 1024).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB
                    </span>
                    <UploadStatus upload={upload} />
                  </p>
                  {upload.state !== 'done' && (
                    <Input value={upload.alt} onChange={(event) => update(upload.key, { alt: event.target.value })}
                      readOnly={busy} maxLength={250} autoComplete="off" placeholder="Texto alternativo (opcional)"
                      aria-label={`Texto alternativo de ${upload.file.name}`} className="h-8 bg-paper text-[13px]"
                      onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
                  )}
                  {upload.error && <p className="text-[12px] leading-snug text-danger">{upload.error}</p>}
                </div>
                {!busy && upload.state !== 'done' && (
                  <Button type="button" variant="ghost" size="icon" className="size-8 text-quiet"
                    onClick={() => setUploads((current) => current.filter(({ key }) => key !== upload.key))}
                    aria-label={`Retirar ${upload.file.name}`}>
                    <X aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {waiting > 0 && (
            <div className="grid max-w-[26rem] content-start gap-4 border-t pt-4">
              <ImageDetailsFields id={id} disabled={busy} withAlt={false} />
              {waiting > 1 && <p className={hint}>A origem, o crédito e a fonte aplicam-se a todas as fotos desta lista.</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {waiting > 0 && (
              <Button type="submit" disabled={busy}>
                {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {busy ? `A adicionar ${progress + 1} de ${progress + waiting}…`
                  : waiting === 1 ? 'Adicionar foto' : `Adicionar ${waiting} fotos`}
              </Button>
            )}
            {!busy && <Button type="button" variant="ghost" onClick={() => void clear()}>Limpar lista</Button>}
          </div>
        </div>
      )}
      <p aria-live="polite" className="text-[13px] leading-snug text-danger empty:hidden">{message}</p>
    </form>
  );
}

function UploadStatus({ upload }: { upload: Upload }) {
  const labels: Record<UploadState, string> = {
    waiting: '', preparing: 'A preparar…', saving: 'A enviar…', done: 'Adicionada', failed: 'Falhou',
  };
  if (!labels[upload.state]) return null;
  return (
    <span className={cn('inline-flex items-center gap-1 text-[12px]',
      upload.state === 'failed' ? 'text-danger' : upload.state === 'done' ? 'text-published' : 'text-quiet')}>
      {(upload.state === 'preparing' || upload.state === 'saving') && <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />}
      {upload.state === 'done' && <Check className="size-3" aria-hidden="true" />}
      {labels[upload.state]}
    </span>
  );
}

/* ---------- Fotografias da galeria ---------- */

function LinkedPhotos({ photos }: { photos: EquipmentGalleryPhoto[] }) {
  return (
    <ul className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-6">
      {photos.map((photo) => (
        <li key={photo.id} className="min-w-0">
          <a href={galleryHref(photo)} className="group block outline-offset-4">
            <span className="grid aspect-square place-items-center bg-mat p-[8%]">
              <img src={photoImage(photo.id, 'grelha', true)} alt="" width={photo.width} height={photo.height}
                loading="lazy" decoding="async"
                className={cn('max-h-full max-w-full object-contain', frameShadow, photo.status !== 'published' && 'opacity-60')} />
            </span>
            <span className="mt-1.5 block truncate text-[13px] font-medium group-hover:underline group-hover:underline-offset-4">
              {photo.title}
            </span>
            <span className="block text-[12px]"><DraftMark status={photo.status} /></span>
          </a>
        </li>
      ))}
    </ul>
  );
}

type PickerFilter = 'todas' | 'escolhidas' | 'sugeridas';

function GalleryPicker({
  item, options, onClose,
}: {
  item: EquipmentWithPhotos;
  options: EquipmentGalleryOption[];
  onClose: () => void;
}) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState(() => new Set(item.galleryPhotos.map((photo) => photo.id)));
  const [query, setQuery] = useState('');
  const initial = useMemo(() => new Set(item.galleryPhotos.map((photo) => photo.id)), [item]);
  const suggestions = useMemo(() => exifMatches(item, options).filter((photo) => !initial.has(photo.id)), [item, options, initial]);
  const suggested = useMemo(() => new Set(suggestions.map((photo) => photo.id)), [suggestions]);
  const [filter, setFilter] = useState<PickerFilter>(suggestions.length ? 'sugeridas' : 'todas');
  const changed = selected.size !== initial.size || [...selected].some((photoId) => !initial.has(photoId));
  const { guard } = useDirty(formRef, `as fotografias feitas com ${item.name}`);
  const term = normalize(query.trim());
  const visible = (photo: EquipmentGalleryOption) =>
    (filter === 'todas' || (filter === 'escolhidas' ? selected.has(photo.id) : suggested.has(photo.id)))
    && (!term || normalize(`${photo.title} ${photo.camera} ${photo.lens}`).includes(term));
  const shown = options.filter(visible).length;
  const unmarkedSuggestions = suggestions.filter((photo) => !selected.has(photo.id)).length;

  useEffect(() => { searchRef.current?.focus({ preventScroll: true }); }, []);

  function toggle(photoId: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(photoId); else next.delete(photoId);
      return next;
    });
  }

  const cancel = () => guard(onClose, { title: 'Descartar a escolha?', description: 'As fotografias que marcaste ou desmarcaste ainda não foram guardadas.' });
  const filters: [PickerFilter, string, number][] = [
    ['todas', 'Todas', options.length],
    ['escolhidas', 'Escolhidas', selected.size],
    ...(suggestions.length ? [['sugeridas', 'Sugeridas', suggestions.length] as [PickerFilter, string, number]] : []),
  ];

  return (
    <form ref={formRef} action="/admin/guardar" method="post" data-admin-save data-astro-reload
      aria-label={`Escolher fotografias feitas com ${item.name}`} className="grid gap-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); void cancel(); }
      }}>
      <input type="hidden" name="action" value="save-equipment-links" />
      <input type="hidden" name="id" value={item.id} />

      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-dashed border-input px-3 py-2.5 text-[13px] leading-snug">
          <Sparkles className="size-4 shrink-0 text-quiet" aria-hidden="true" />
          <span className="min-w-0 flex-1 basis-56">
            {count(suggestions.length, 'fotografia tem', 'fotografias têm')} «{item.name}» no EXIF e ainda não
            {suggestions.length === 1 ? ' está associada' : ' estão associadas'}. Nada é associado sem guardares.
          </span>
          {unmarkedSuggestions > 0 && (
            <Button type="button" variant="outline" size="sm"
              onClick={() => setSelected((current) => new Set([...current, ...suggestions.map((photo) => photo.id)]))}>
              Marcar {unmarkedSuggestions === 1 ? 'a sugerida' : `as ${unmarkedSuggestions} sugeridas`}
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-quiet" aria-hidden="true" />
          <Input ref={searchRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Esc limpa a pesquisa e fica por aqui; só com a pesquisa vazia é que fecha a escolha.
              if (event.key === 'Escape' && query) {
                event.preventDefault();
                event.stopPropagation();
                setQuery('');
              }
              if (event.key === 'Enter') event.preventDefault();
            }}
            placeholder="Procurar pelo título ou EXIF" aria-label="Procurar fotografias pelo título, câmara ou objetiva" className="pl-9" />
        </div>
        <div role="group" aria-label="Mostrar" className="flex rounded-md bg-mat p-[3px]">
          {filters.map(([value, label, total]) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[3px] px-2.5 text-sm text-quiet transition-colors outline-none hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-[0_1px_2px_rgb(0_0_0/0.08)] sm:px-3">
              {label} <span className="num font-normal text-quiet">{total}</span>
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
          {/* As escondidas pelo filtro continuam no formulário: só deixam de se ver. Sem scroll próprio. */}
          <ul className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 xl:grid-cols-6">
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
                    <span className="flex gap-2 text-[12px]">
                      <DraftMark status={photo.status} />
                      {suggested.has(photo.id) && <span className="text-quiet">Sugerida</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {shown === 0 && (
            <p className={hint}>
              {term ? 'Nenhuma fotografia com esse texto.' : filter === 'escolhidas' ? 'Ainda não escolheste nenhuma fotografia.' : 'Sem sugestões.'}
            </p>
          )}
        </>
      )}

      <FormActions>
        <Button type="submit" disabled={!changed}>Guardar fotografias associadas</Button>
        <Button type="button" variant="ghost" onClick={() => void cancel()}>Cancelar</Button>
        <span className={cn('num sm:ml-auto', hint)} aria-live="polite">
          {selected.size === 0 ? 'Nenhuma escolhida' : count(selected.size, 'escolhida', 'escolhidas')}
        </span>
      </FormActions>
    </form>
  );
}

/* ---------- Vista Fotos ---------- */

export function EquipmentPhotosPanel({
  item, options,
}: {
  item: EquipmentWithPhotos;
  options: EquipmentGalleryOption[];
}) {
  const [picking, setPicking] = useState(false);
  const pickButton = useRef<HTMLButtonElement>(null);
  const wasPicking = useRef(false);
  const drafts = item.galleryPhotos.filter((photo) => photo.status !== 'published').length;
  const suggestions = useMemo(() => {
    const linked = new Set(item.galleryPhotos.map((photo) => photo.id));
    return exifMatches(item, options).filter((photo) => !linked.has(photo.id)).length;
  }, [item, options]);

  useEffect(() => {
    if (!picking && wasPicking.current) pickButton.current?.focus();
    wasPicking.current = picking;
  }, [picking]);

  const heading = 'flex flex-wrap items-end justify-between gap-x-4 gap-y-2';
  return (
    <div className="grid gap-12">
      <section aria-labelledby="fotos-proprias" className="grid gap-5">
        <div className={heading}>
          <div>
            <h2 id="fotos-proprias" className="text-[17px] font-medium tracking-[-0.01em]">Fotos do equipamento</h2>
            <p className={`mt-1 max-w-[60ch] ${hint}`}>
              Mostram o próprio objeto ou o mesmo modelo, e ficam públicas assim que as adicionas. A primeira é a capa.
            </p>
          </div>
        </div>
        <OwnImages key={item.images.map((image) => image.id).join()} item={item} />
        <UploadImages item={item} />
      </section>

      <section aria-labelledby="fotos-galeria" className="grid gap-5 border-t pt-8">
        <div className={heading}>
          <div>
            <h2 id="fotos-galeria" className="text-[17px] font-medium tracking-[-0.01em]">Fotografias feitas com {thisKind[item.kind]}</h2>
            <p className={`mt-1 max-w-[60ch] ${hint}`}>
              Escolhidas na galeria, onde continuam. Os rascunhos só aparecem na página pública depois de publicados.
            </p>
          </div>
          {!picking && (
            <Button ref={pickButton} type="button" variant="outline" size="sm" onClick={() => setPicking(true)}>
              {item.galleryPhotos.length ? 'Alterar escolha' : 'Escolher fotografias'}
              {suggestions > 0 && <span className="num font-normal text-quiet">{suggestions} {suggestions === 1 ? 'sugerida' : 'sugeridas'}</span>}
            </Button>
          )}
        </div>
        {picking ? (
          <GalleryPicker item={item} options={options} onClose={() => setPicking(false)} />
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

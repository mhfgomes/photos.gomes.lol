import { useEffect, useRef, useState, type ReactElement, type RefObject, type SubmitEvent } from 'react';
import { navigate } from 'astro:transitions/client';
import { Aperture, ArrowUpDown, Camera, ChevronDown, ImagePlus, Images, LoaderCircle, Package, Pencil, Plus, Trash2, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import {
  collectionStatusLabels, equipmentDescriptionLimit, equipmentKinds, equipmentNameLimit, type CollectionStatus,
  type Equipment, type EquipmentGalleryPhoto,
  type EquipmentKind, type EquipmentWithPhotos,
} from '@/lib/equipment';
import { cn } from '@/lib/utils';
import { ConfirmSubmit } from './ConfirmSubmit';
import { validateOriginal } from '@/lib/prepare-photo';
import { EquipmentSpecs } from './EquipmentSpecs';
import { EquipmentOrder } from './EquipmentOrder';
import {
  EquipmentPhotosPanel, ImageDetailsFields, PhotoStrip, photoSummary, sendWithImage, type Stage,
} from './EquipmentPhotos';

const icons: Record<EquipmentKind, LucideIcon> = { camera: Camera, lens: Aperture, accessory: Package };
const examples: Record<EquipmentKind, string> = {
  camera: 'Por exemplo, Fujifilm X-T5',
  lens: 'Por exemplo, XF 35mm f/1.4 R',
  accessory: 'Por exemplo, tripé de viagem',
};
const hint = 'text-[13px] leading-snug text-quiet';

/** Tipo de equipamento como controlo segmentado: as três opções ficam sempre à vista. */
function KindPicker({ id, value, onChange }: { id: string; value: EquipmentKind; onChange: (kind: EquipmentKind) => void }) {
  return (
    <div className="grid gap-2">
      <span id={`${id}-tipo`} className="text-sm font-medium leading-none">Tipo</span>
      <RadioGroup name="kind" required value={value} aria-labelledby={`${id}-tipo`}
        onValueChange={(kind) => onChange(kind as EquipmentKind)}
        className="grid-cols-3 gap-0 rounded-md border bg-paper p-0.5">
        {equipmentKinds.map(({ value: kind, label }) => {
          const Icon = icons[kind];
          return (
            <Label key={kind} htmlFor={`${id}-tipo-${kind}`}
              className="relative min-w-0 cursor-pointer flex-col justify-center gap-1 rounded-[3px] px-1 py-2 text-[13px] font-normal text-quiet transition-colors hover:text-ink has-[[data-state=checked]]:bg-card has-[[data-state=checked]]:font-medium has-[[data-state=checked]]:text-ink has-[[data-state=checked]]:shadow-[0_0_0_1px_var(--rule)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-ink sm:flex-row sm:gap-1.5">
              <RadioGroupItem value={kind} id={`${id}-tipo-${kind}`} className="sr-only" />
              <Icon className="size-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
              <span className="truncate">{label}</span>
            </Label>
          );
        })}
      </RadioGroup>
    </div>
  );
}

const collectionStatuses = Object.entries(collectionStatusLabels) as [CollectionStatus, string][];

/** Se o equipamento ainda está na coleção. Na criação parte de «Na coleção». */
function CollectionPicker({ id, defaultValue }: { id: string; defaultValue: CollectionStatus }) {
  return (
    <div className="grid gap-2">
      <span id={`${id}-colecao`} className="text-sm font-medium leading-none">Estado</span>
      <RadioGroup name="collection_status" required defaultValue={defaultValue} aria-labelledby={`${id}-colecao`}
        className="grid-cols-2 gap-0 rounded-md border bg-paper p-0.5">
        {collectionStatuses.map(([value, label]) => (
          <Label key={value} htmlFor={`${id}-colecao-${value}`}
            className="relative min-w-0 cursor-pointer justify-center rounded-[3px] px-2 py-2 text-center text-[13px] leading-tight font-normal text-quiet transition-colors hover:text-ink has-[[data-state=checked]]:bg-card has-[[data-state=checked]]:font-medium has-[[data-state=checked]]:text-ink has-[[data-state=checked]]:shadow-[0_0_0_1px_var(--rule)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-ink">
            <RadioGroupItem value={value} id={`${id}-colecao-${value}`} className="sr-only" />
            {label}
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}

/** Ponto cheio para o que ainda está na coleção, vazio para o que já saiu. */
function CollectionMark({ status }: { status: CollectionStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-quiet">
      <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', status === 'current' ? 'bg-current' : 'border border-current')} />
      {collectionStatusLabels[status]}
    </span>
  );
}

/** Campos comuns. O tipo só se escolhe ao criar; depois disso fica fixo e não é enviado. */
function EquipmentFields({
  id, kind, onKindChange, item, nameRef, disabled,
}: {
  id: string;
  kind: EquipmentKind;
  onKindChange?: (kind: EquipmentKind) => void;
  item?: Equipment;
  nameRef?: RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}) {
  const [name, setName] = useState(item?.name ?? '');
  return (
    <>
      <input type="hidden" name="action" value="save-equipment" />
      {item && <input type="hidden" name="id" value={item.id} />}
      {onKindChange && <KindPicker id={id} value={kind} onChange={onKindChange} />}
      <div className="grid gap-2">
        <Label htmlFor={`${id}-nome`}>Nome</Label>
        <Input ref={nameRef} id={`${id}-nome`} name="name" defaultValue={item?.name} maxLength={equipmentNameLimit}
          required placeholder={examples[kind]} autoComplete="off" readOnly={disabled}
          onChange={(event) => setName(event.target.value)}
          className="h-10 text-[16px] font-medium tracking-[-0.01em] placeholder:font-normal" />
      </div>
      <CollectionPicker id={id} defaultValue={item?.collection_status ?? 'current'} />
      <div className="grid gap-2">
        <Label htmlFor={`${id}-descricao`}>
          Descrição <span className="font-normal text-quiet">(opcional)</span>
        </Label>
        <Textarea id={`${id}-descricao`} name="description" rows={3} defaultValue={item?.description}
          maxLength={equipmentDescriptionLimit} aria-describedby={`${id}-descricao-nota`} readOnly={disabled} />
        <p id={`${id}-descricao-nota`} className={hint}>
          Aparece por baixo do nome. Diz para que o usas ou porque o escolheste.
        </p>
      </div>
      <EquipmentSpecs id={id} kind={kind} name={name} initialSpecs={item?.specs}
        initialSource={item?.spec_source_url} disabled={disabled} />
    </>
  );
}

/** Foto opcional ao criar: uma linha discreta que só cresce quando há ficheiro escolhido. */
function FirstImage({
  file, preview, onChoose, disabled,
}: {
  file: File | null;
  preview: string;
  onChoose: (file: File | null) => void;
  disabled: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const clear = () => { if (inputRef.current) inputRef.current.value = ''; onChoose(null); };
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium leading-none">
        Foto <span className="font-normal text-quiet">(opcional)</span>
      </span>
      <input ref={inputRef} id="equipamento-novo-foto" type="file" disabled={disabled} className="sr-only peer"
        accept="image/jpeg,image/png,image/webp,image/avif" aria-label="Foto do equipamento"
        onChange={(event) => onChoose(event.target.files?.[0] ?? null)} />
      {file ? (
        <div className="grid gap-4 rounded-md border bg-paper p-2.5 pb-3.5">
          <div className="flex items-center gap-3">
            <span className="grid size-14 shrink-0 place-items-center bg-mat p-1">
              <img src={preview} alt="" className="max-h-full max-w-full object-contain" />
            </span>
            <span className="min-w-0 flex-1 text-[13px]">
              <span className="block truncate font-medium">{file.name}</span>
              <span className="num text-quiet">
                {(file.size / 1024 / 1024).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB
              </span>
            </span>
            <Button type="button" variant="ghost" size="icon" disabled={disabled} onClick={clear}
              aria-label="Retirar a foto" className="text-quiet">
              <X aria-hidden="true" />
            </Button>
          </div>
          <ImageDetailsFields id="equipamento-novo-foto" disabled={disabled} altPlaceholder="Por exemplo, vista de frente" />
        </div>
      ) : (
        <label htmlFor="equipamento-novo-foto"
          className="flex cursor-pointer items-center gap-2.5 rounded-md border border-dashed border-input px-3 py-2.5 text-[13px] text-quiet transition-colors hover:border-quiet hover:text-ink peer-focus-visible:border-ink peer-focus-visible:text-ink">
          <ImagePlus className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>Escolher uma foto do equipamento, tua ou de outra fonte.</span>
        </label>
      )}
    </div>
  );
}

function NewEquipment({
  kind, onKindChange, nameRef,
}: {
  kind: EquipmentKind;
  onKindChange: (kind: EquipmentKind) => void;
  nameRef: RefObject<HTMLInputElement | null>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [stage, setStage] = useState<Stage>('idle');
  const [message, setMessage] = useState('');
  const busy = stage !== 'idle';
  const label = equipmentKinds.find(({ value }) => value === kind)?.label.toLowerCase();

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function choose(next: File | null) {
    setMessage('');
    setFile(null);
    setPreview('');
    if (!next) return;
    try {
      validateOriginal(next);
    } catch (error) {
      setMessage((error as Error).message);
      return;
    }
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  /** Sem foto, o formulário segue o envio normal; com foto, prepara as versões e envia em JSON. */
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    const form = formRef.current;
    if (!file || !form) return;
    event.preventDefault();
    const data = new FormData(form);
    setMessage('');
    try {
      await sendWithImage(form, data, file, setStage, 'Não foi possível adicionar o equipamento.');
      await navigate('/admin/equipamento?guardado=equipamento-adicionado');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Tenta novamente.');
      setStage('idle');
    }
  }

  return (
    <form ref={formRef} action="/admin/guardar" method="post" data-astro-reload aria-labelledby="novo-equipamento"
      onSubmit={submit} className="grid gap-5 rounded-md border bg-card p-5 sm:p-6">
      <div>
        <h2 id="novo-equipamento" className="text-[15px] font-medium">Novo equipamento</h2>
        <p className={`mt-1 ${hint}`}>Fica visível na página pública logo que o adicionares.</p>
      </div>
      <EquipmentFields id="equipamento-novo" kind={kind} onKindChange={onKindChange}
        nameRef={nameRef} disabled={busy} />
      <FirstImage file={file} preview={preview} onChoose={choose} disabled={busy} />
      <div className="grid gap-2">
        <Button type="submit" size="lg" className="justify-self-start" disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
          {stage === 'preparing' ? 'A preparar a foto…' : stage === 'saving' ? 'A guardar…' : `Adicionar ${label}`}
        </Button>
        <p aria-live="polite" className="text-[13px] leading-snug text-danger empty:hidden">{message}</p>
      </div>
    </form>
  );
}

function DeleteEquipment({ item, children }: { item: EquipmentWithPhotos; children: ReactElement }) {
  return (
    <ConfirmSubmit fields={{ action: 'delete-equipment', id: item.id }}
      title={item.deleting ? `Concluir a remoção de «${item.name}»?` : `Remover «${item.name}»?`}
      description="Sai da página de equipamento e as fotos do equipamento são apagadas. As fotografias associadas continuam na galeria."
      confirmLabel={item.deleting ? 'Concluir remoção' : 'Remover equipamento'}>
      {children}
    </ConfirmSubmit>
  );
}

function EquipmentRow({
  item, options, initiallyOpen,
}: {
  item: EquipmentWithPhotos;
  options: EquipmentGalleryPhoto[];
  initiallyOpen: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(initiallyOpen);
  const nameRef = useRef<HTMLInputElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLLIElement>(null);
  const wasEditing = useRef(false);
  const id = `equipamento-${item.id}`;
  const summary = photoSummary(item);

  useEffect(() => {
    if (editing) nameRef.current?.select();
    else if (wasEditing.current) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  // Depois de uma ação sobre as fotos, a página volta com este item aberto: leva-o para a vista.
  useEffect(() => {
    if (initiallyOpen) rowRef.current?.scrollIntoView({ block: 'start' });
  }, [initiallyOpen]);

  function cancel() {
    setEditing(false);
  }
  const KindIcon = icons[item.kind];
  const kindLabel = equipmentKinds.find(({ value }) => value === item.kind)!.label;

  if (item.deleting) {
    return (
      <li className="flex flex-wrap items-start gap-x-4 gap-y-3 py-4">
        <div className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">
          <p className="text-[17px] leading-snug font-medium tracking-[-0.01em] text-quiet">{item.name}</p>
          <p className="mt-1 max-w-[56ch] text-[13px] leading-snug text-danger">
            A remoção ficou a meio. Já não aparece na página pública; conclui-a para apagar as fotos que restam.
          </p>
        </div>
        <DeleteEquipment item={item}>
          <Button type="button" variant="outline" size="sm" className="border-danger/40 text-danger hover:bg-danger/8 hover:text-danger">
            <Trash2 aria-hidden="true" /> Concluir remoção
          </Button>
        </DeleteEquipment>
      </li>
    );
  }

  if (editing) {
    return (
      <li className="py-5">
        <form action="/admin/guardar" method="post" data-astro-reload aria-label={`Editar ${item.name}`}
          className="grid gap-5 rounded-md border bg-card p-5"
          onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancel(); } }}>
          <p className="-mb-1 flex items-center gap-2 text-[13px] text-quiet">
            <KindIcon className="size-4" strokeWidth={1.6} aria-hidden="true" /> Editar {kindLabel.toLowerCase()}
          </p>
          <EquipmentFields id={id} kind={item.kind} item={item} nameRef={nameRef} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Guardar alterações</Button>
            <Button type="button" variant="ghost" onClick={cancel}>Cancelar</Button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li ref={rowRef} className="scroll-mt-6 py-4">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="text-[17px] leading-snug font-medium tracking-[-0.01em]">{item.name}</span>
            <CollectionMark status={item.collection_status} />
          </p>
          {item.description
            ? <p className="mt-1 max-w-[62ch] whitespace-pre-line text-quiet">{item.description}</p>
            : <p className={`mt-0.5 ${hint}`}>Sem descrição</p>}
          {!open && <PhotoStrip item={item} />}
        </div>
        <div className="-mt-1 flex shrink-0 items-center gap-1">
          <Button ref={editButton} type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}
            aria-label={`Editar ${item.name}`}>
            <Pencil aria-hidden="true" /> <span className="hidden sm:inline">Editar</span>
          </Button>
          <DeleteEquipment item={item}>
            <Button type="button" variant="ghost" size="sm" className="text-quiet hover:text-danger"
              aria-label={`Remover ${item.name}`}>
              <Trash2 aria-hidden="true" /> <span className="hidden sm:inline">Remover</span>
            </Button>
          </DeleteEquipment>
        </div>
      </div>
      <button type="button" aria-expanded={open} aria-controls={`${id}-fotos`} onClick={() => setOpen(!open)}
        className="group -ml-1 mt-2 inline-flex items-center gap-1.5 rounded-sm px-1 py-1 text-[13px] text-quiet transition-colors hover:text-ink">
        <Images className="size-4" strokeWidth={1.6} aria-hidden="true" />
        <span className="font-medium text-ink">{open ? 'Fechar fotos' : 'Fotos'}</span>
        {!open && <span>{summary || 'nenhuma ainda'}</span>}
        <ChevronDown aria-hidden="true" className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <EquipmentPhotosPanel item={item} options={options} id={`${id}-fotos`} />}
    </li>
  );
}

export function EquipmentManager({
  items, galleryOptions, openItem,
}: {
  items: EquipmentWithPhotos[];
  galleryOptions: EquipmentGalleryPhoto[];
  openItem: string | null;
}) {
  const [kind, setKind] = useState<EquipmentKind>('camera');
  const [ordering, setOrdering] = useState<EquipmentKind | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const orderButtons = useRef(new Map<EquipmentKind, HTMLButtonElement>());

  function stopOrdering(group: EquipmentKind) {
    setOrdering(null);
    requestAnimationFrame(() => orderButtons.current.get(group)?.focus());
  }

  /** Os atalhos de cada grupo escolhem o tipo e levam o foco para o nome. */
  function startAdding(next: EquipmentKind) {
    setKind(next);
    nameRef.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    nameRef.current?.focus({ preventScroll: true });
  }

  return (
    <div className="grid items-start gap-12 lg:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)] lg:gap-16">
      <div className="lg:sticky lg:top-8">
        <NewEquipment kind={kind} onKindChange={setKind} nameRef={nameRef} />
      </div>

      <section aria-labelledby="lista-equipamento" className="min-w-0">
        <h2 id="lista-equipamento" className="sr-only">Equipamento listado</h2>
        {items.length === 0 && (
          <div className="mb-10 border-y py-6">
            <p className="font-medium">Ainda não há equipamento.</p>
            <p className="mt-1 max-w-[52ch] text-quiet">
              Começa pela câmara que mais usas. Enquanto a lista estiver vazia, a página pública diz que ainda não há
              equipamento listado.
            </p>
          </div>
        )}
        <div className="grid grid-cols-1 gap-12">
          {equipmentKinds.map(({ value, label, heading }) => {
            const group = items.filter((item) => item.kind === value);
            const active = group.filter((item) => !item.deleting);
            const Icon = icons[value];
            const isOrdering = ordering === value && active.length > 1;
            return (
              <section key={value} aria-labelledby={`grupo-${value}`}>
                <div className="mb-1 flex min-h-8 items-center justify-between gap-4">
                  <h3 id={`grupo-${value}`} className="flex items-center gap-2 text-[15px] font-medium">
                    <Icon className="size-4 text-quiet" strokeWidth={1.6} aria-hidden="true" />
                    {heading}
                    <span className="num font-normal text-quiet">{group.length}</span>
                  </h3>
                  <div className="flex shrink-0 items-center">
                    {active.length > 1 && !isOrdering && (
                      <Button ref={(node) => { if (node) orderButtons.current.set(value, node); }} type="button"
                        variant="ghost" size="sm" className="text-quiet" onClick={() => setOrdering(value)}
                        aria-label={`Ordenar ${heading.toLowerCase()}`}>
                        <ArrowUpDown aria-hidden="true" /> <span className="hidden sm:inline">Ordenar</span>
                      </Button>
                    )}
                    {!isOrdering && (
                      <Button type="button" variant="ghost" size="sm" className="text-quiet" onClick={() => startAdding(value)}>
                        <Plus aria-hidden="true" /> Adicionar {label.toLowerCase()}
                      </Button>
                    )}
                  </div>
                </div>
                {isOrdering ? (
                  <div className="grid grid-cols-1 gap-4">
                    <EquipmentOrder kind={value} heading={heading} items={active} onCancel={() => stopOrdering(value)} />
                    {group.length > active.length && (
                      <ul className="divide-y border-y" aria-label="Remoções por concluir, fora da ordem">
                        {group.filter((item) => item.deleting).map((item) => (
                          <EquipmentRow key={item.id} item={item} options={galleryOptions} initiallyOpen={false} />
                        ))}
                      </ul>
                    )}
                  </div>
                ) : group.length > 0 ? (
                  <ul className="divide-y border-y">
                    {group.map((item) => (
                      <EquipmentRow key={item.id} item={item} options={galleryOptions} initiallyOpen={item.id === openItem} />
                    ))}
                  </ul>
                ) : items.length === 0 ? (
                  <div className="border-t" />
                ) : (
                  <p className={`border-t py-4 ${hint}`}>
                    Ainda sem {heading.toLowerCase()}. Este grupo só aparece na página pública quando tiver alguma coisa.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}

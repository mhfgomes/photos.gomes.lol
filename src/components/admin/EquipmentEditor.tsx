import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, ImagePlus, LoaderCircle, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  collectionStatusLabels, equipmentDescriptionLimit, equipmentKindLabel, equipmentKinds, equipmentNameLimit,
  equipmentPath, type CollectionStatus, type EquipmentGalleryOption, type EquipmentKind, type EquipmentLink,
  type EquipmentWithPhotos,
} from '@/lib/equipment';
import { validateOriginal } from '@/lib/prepare-photo';
import { cn } from '@/lib/utils';
import { adminSaveError, saveAdminForm } from '@/scripts/admin-save';
import { ConfirmSubmit } from './ConfirmSubmit';
import { EquipmentPhotosPanel, ImageDetailsFields, prepareImageData } from './EquipmentPhotos';
import { EquipmentSpecs } from './EquipmentSpecs';
import { FormActions } from './FormActions';
import { kindIcons, listAddressKey } from './EquipmentManager';
import { useDirty } from './use-dirty';

const hint = 'text-[13px] leading-snug text-quiet';
const examples: Record<EquipmentKind, string> = {
  camera: 'Por exemplo, Fujifilm X-T5',
  lens: 'Por exemplo, XF 35mm f/1.4 R',
  accessory: 'Por exemplo, tripé de viagem',
};
/** «outra câmara», «outra objetiva», «outro acessório». */
const another: Record<EquipmentKind, string> = { camera: 'outra câmara', lens: 'outra objetiva', accessory: 'outro acessório' };

/** Tipo de equipamento como controlo segmentado: as três opções ficam sempre à vista. */
function KindPicker({ id, value, onChange }: { id: string; value: EquipmentKind; onChange: (kind: EquipmentKind) => void }) {
  return (
    <div className="grid gap-2">
      <span id={`${id}-tipo`} className="text-sm font-medium leading-none">Tipo</span>
      <RadioGroup name="kind" required value={value} aria-labelledby={`${id}-tipo`}
        onValueChange={(kind) => onChange(kind as EquipmentKind)}
        className="grid-cols-3 gap-0 rounded-md border bg-paper p-0.5">
        {equipmentKinds.map(({ value: kind, label }) => {
          const Icon = kindIcons[kind];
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

function CollectionPicker({ id, defaultValue }: { id: string; defaultValue: CollectionStatus }) {
  return (
    <div className="grid gap-2">
      <span id={`${id}-colecao`} className="text-sm font-medium leading-none">Estado</span>
      <RadioGroup name="collection_status" required defaultValue={defaultValue} aria-labelledby={`${id}-colecao`}
        aria-describedby={`${id}-colecao-nota`} className="grid-cols-2 gap-0 rounded-md border bg-paper p-0.5">
        {collectionStatuses.map(([value, label]) => (
          <Label key={value} htmlFor={`${id}-colecao-${value}`}
            className="relative min-w-0 cursor-pointer justify-center rounded-[3px] px-2 py-2 text-center text-[13px] leading-tight font-normal text-quiet transition-colors hover:text-ink has-[[data-state=checked]]:bg-card has-[[data-state=checked]]:font-medium has-[[data-state=checked]]:text-ink has-[[data-state=checked]]:shadow-[0_0_0_1px_var(--rule)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-ink">
            <RadioGroupItem value={value} id={`${id}-colecao-${value}`} className="sr-only" />
            {label}
          </Label>
        ))}
      </RadioGroup>
      <p id={`${id}-colecao-nota`} className={hint}>Não muda a posição na página pública.</p>
    </div>
  );
}

/** Nome, estado e descrição: o que se edita na vista Dados e no início da criação. */
function DataFields({
  id, kind, item, disabled, onName,
}: {
  id: string;
  kind: EquipmentKind;
  item?: EquipmentWithPhotos;
  disabled?: boolean;
  onName?: (name: string) => void;
}) {
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-nome`}>Nome</Label>
        <Input id={`${id}-nome`} name="name" defaultValue={item?.name} maxLength={equipmentNameLimit}
          required placeholder={examples[kind]} autoComplete="off" readOnly={disabled}
          onChange={(event) => onName?.(event.target.value)}
          className="h-10 text-[16px] font-medium tracking-[-0.01em] placeholder:font-normal" />
      </div>
      <CollectionPicker id={id} defaultValue={item?.collection_status ?? 'current'} />
      <div className="grid gap-2">
        <Label htmlFor={`${id}-descricao`}>
          Descrição <span className="font-normal text-quiet">(opcional)</span>
        </Label>
        <Textarea id={`${id}-descricao`} name="description" rows={4} defaultValue={item?.description}
          maxLength={equipmentDescriptionLimit} aria-describedby={`${id}-descricao-nota`} readOnly={disabled} />
        <p id={`${id}-descricao-nota`} className={hint}>
          Aparece por baixo do nome. Diz para que o usas ou porque o escolheste.
        </p>
      </div>
    </>
  );
}

/* ---------- Criar ---------- */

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
      <input ref={inputRef} id="equipamento-novo-foto" type="file" disabled={disabled} className="peer sr-only"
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
          <span>Escolher uma foto do equipamento. Podes juntar mais depois de o criares.</span>
        </label>
      )}
    </div>
  );
}

function BackLink({ label = 'Equipamento' }: { label?: string }) {
  const [href, setHref] = useState('/admin/equipamento');
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(listAddressKey);
      if (saved?.startsWith('/admin/equipamento')) setHref(saved);
    } catch {}
  }, []);
  return (
    <a href={href} className="inline-flex items-center gap-1.5 text-sm text-quiet underline-offset-4 hover:text-ink hover:underline">
      <ChevronLeft className="size-3.5" aria-hidden="true" /> {label}
    </a>
  );
}

export function NewEquipment({ initialKind, created }: { initialKind: EquipmentKind; created: EquipmentLink | null }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState(initialKind);
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [stage, setStage] = useState<'idle' | 'preparing' | 'saving'>('idle');
  const [message, setMessage] = useState('');
  const busy = stage !== 'idle';
  const { label } = equipmentKindLabel(kind);
  useDirty(formRef, 'o equipamento novo');

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
    // O aviso de criação já foi mostrado; um refresh não o deve repetir.
    const url = new URL(window.location.href);
    if (url.searchParams.has('criado')) {
      url.searchParams.delete('criado');
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
  }, []);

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

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = formRef.current;
    if (busy || !form) return;
    const data = new FormData(form, event.nativeEvent.submitter);
    setMessage('');
    try {
      if (file) {
        setStage('preparing');
        await prepareImageData(data, file);
      }
      setStage('saving');
      await saveAdminForm(form, data);
    } catch (error) {
      setMessage(adminSaveError(error));
    } finally {
      setStage('idle');
    }
  }

  return (
    <div className="grid max-w-[44rem] gap-8">
      <div className="grid gap-3">
        <BackLink />
        <h1 className="text-[1.75rem] leading-[1.15] font-[460] tracking-[-0.025em] md:text-[2.125rem]">Novo equipamento</h1>
        {created && (
          <p role="status" className="text-[14px] leading-snug">
            Adicionaste «{created.name}».{' '}
            <a href={`/admin/equipamento/${created.id}?vista=fotos`} className="underline underline-offset-4">Abrir para juntar fotos</a>
          </p>
        )}
      </div>
      <form ref={formRef} action="/admin/guardar" method="post" onSubmit={submit} aria-label="Novo equipamento"
        className="grid gap-6">
        <input type="hidden" name="action" value="save-equipment" />
        <KindPicker id="equipamento-novo" value={kind} onChange={setKind} />
        <DataFields id="equipamento-novo" kind={kind} disabled={busy} onName={setName} />
        <EquipmentSpecs id="equipamento-novo" kind={kind} name={name} disabled={busy} />
        <FirstImage file={file} preview={preview} onChoose={choose} disabled={busy} />
        <FormActions message={message}>
          <Button type="submit" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            {stage === 'preparing' ? 'A preparar a foto…' : stage === 'saving' ? 'A guardar…' : `Adicionar ${label.toLowerCase()}`}
          </Button>
          <Button type="submit" name="depois" value="outro" variant="outline" disabled={busy}>
            Adicionar e criar {another[kind]}
          </Button>
        </FormActions>
      </form>
    </div>
  );
}

/* ---------- Gerir um item ---------- */

export type EquipmentView = 'dados' | 'especificacoes' | 'fotos';

function DataForm({ item, onDirty }: { item: EquipmentWithPhotos; onDirty: (dirty: boolean) => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const { dirty, guard } = useDirty(formRef, 'Dados');
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = formRef.current;
    if (!form) return;
    setMessage('');
    try {
      await saveAdminForm(form, new FormData(form));
    } catch (error) {
      setMessage(adminSaveError(error));
    }
  }

  return (
    <form ref={formRef} action="/admin/guardar" method="post" onSubmit={submit} aria-label="Dados" className="grid max-w-[40rem] gap-6">
      <input type="hidden" name="action" value="save-equipment" />
      <input type="hidden" name="id" value={item.id} />
      <DataFields key={version} id={`equipamento-${item.id}`} kind={item.kind} item={item} />
      <FormActions message={message}>
        <Button type="submit" disabled={!dirty}>Guardar dados</Button>
        <Button type="button" variant="ghost" disabled={!dirty}
          onClick={() => void guard(() => setVersion((value) => value + 1))}>
          Repor
        </Button>
      </FormActions>
    </form>
  );
}

function SpecsForm({ item, onDirty }: { item: EquipmentWithPhotos; onDirty: (dirty: boolean) => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const { dirty, guard } = useDirty(formRef, 'Especificações');
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = formRef.current;
    if (!form) return;
    setMessage('');
    try {
      await saveAdminForm(form, new FormData(form));
    } catch (error) {
      setMessage(adminSaveError(error));
    }
  }

  return (
    <form ref={formRef} action="/admin/guardar" method="post" onSubmit={submit} aria-label="Especificações" className="grid max-w-[48rem] gap-6">
      <input type="hidden" name="action" value="save-equipment-specs" />
      <input type="hidden" name="id" value={item.id} />
      <EquipmentSpecs key={version} id={`equipamento-${item.id}`} kind={item.kind} name={item.name}
        initialSpecs={item.specs} initialSource={item.spec_source_url} />
      <FormActions message={message}>
        <Button type="submit" disabled={!dirty}>Guardar especificações</Button>
        <Button type="button" variant="ghost" disabled={!dirty} onClick={() => void guard(() => setVersion((value) => value + 1))}>
          Repor
        </Button>
      </FormActions>
    </form>
  );
}

function Neighbour({ item, direction }: { item: EquipmentLink | null; direction: 'previous' | 'next' }) {
  const Icon = direction === 'previous' ? ChevronLeft : ChevronRight;
  const label = direction === 'previous' ? 'Anterior' : 'Seguinte';
  if (!item) {
    return <span aria-hidden="true" className="grid size-8 place-items-center text-quiet/40"><Icon className="size-4" /></span>;
  }
  return (
    <a href={`/admin/equipamento/${item.id}`} title={`${label}: ${item.name}`} aria-label={`${label}: ${item.name}`}
      className="grid size-8 place-items-center rounded-md text-quiet transition-colors hover:bg-accent hover:text-ink">
      <Icon className="size-4" aria-hidden="true" />
    </a>
  );
}

export function EquipmentItem({
  item, options, initialView, previous, next,
}: {
  item: EquipmentWithPhotos;
  options: EquipmentGalleryOption[];
  initialView: EquipmentView;
  previous: EquipmentLink | null;
  next: EquipmentLink | null;
}) {
  const [view, setView] = useState(initialView);
  const [dirty, setDirty] = useState({ dados: false, especificacoes: false });
  const { label, heading } = equipmentKindLabel(item.kind);
  const KindIcon = kindIcons[item.kind];
  const former = item.collection_status === 'former';
  const own = item.images.filter((image) => !image.deleting).length;
  const photos = own + item.galleryPhotos.length;

  function show(next: string) {
    setView(next as EquipmentView);
    const url = new URL(window.location.href);
    url.searchParams.set('vista', next);
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
  }

  const header = (
    <header className="mb-8 grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <BackLink />
        <nav aria-label={`Navegar entre ${heading.toLowerCase()}`} className="flex items-center gap-0.5">
          <Neighbour item={previous} direction="previous" />
          <Neighbour item={next} direction="next" />
        </nav>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <h1 className={cn('text-[1.75rem] leading-[1.15] font-[460] tracking-[-0.025em] [overflow-wrap:anywhere] md:text-[2.125rem]',
            former && 'text-quiet')}>{item.name}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 text-[13px] text-quiet">
            <span className="inline-flex items-center gap-1.5"><KindIcon className="size-4" strokeWidth={1.6} aria-hidden="true" /> {label}</span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cn('size-1.5 rounded-full border border-current', !former && 'bg-current')} />
              {collectionStatusLabels[item.collection_status]}
            </span>
          </p>
        </div>
        {!item.deleting && (
          <a href={equipmentPath(item)} target="_blank" rel="noopener"
            className="inline-flex items-center gap-1 text-sm text-quiet underline-offset-4 hover:text-ink hover:underline">
            Ver página pública <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </header>
  );

  if (item.deleting) {
    return (
      <>
        {header}
        <div className="grid max-w-[40rem] justify-items-start gap-3 border-t pt-6">
          <p className="text-danger">A remoção ficou a meio. Já não aparece na página pública; conclui-a para apagar as fotos que restam.</p>
          <ConfirmSubmit fields={{ action: 'delete-equipment', id: item.id }} title={`Concluir a remoção de «${item.name}»?`}
            description="As fotos do equipamento que restam são apagadas. As fotografias associadas continuam na galeria."
            confirmLabel="Concluir remoção">
            <Button type="button" variant="outline" className="border-danger/40 text-danger hover:bg-danger/8 hover:text-danger">
              <Trash2 aria-hidden="true" /> Concluir remoção
            </Button>
          </ConfirmSubmit>
        </div>
      </>
    );
  }

  const tabs: [EquipmentView, string, number | null, boolean][] = [
    ['dados', 'Dados', null, dirty.dados],
    ['especificacoes', 'Especificações', item.specs.length, dirty.especificacoes],
    ['fotos', 'Fotos', photos, false],
  ];

  return (
    <>
      {header}
      <Tabs value={view} onValueChange={show} className="gap-8">
        <TabsList aria-label="Secções do equipamento"
          className="h-auto w-full justify-start gap-6 rounded-none border-b bg-transparent p-0 sm:gap-8">
          {tabs.map(([value, text, total, changed]) => (
            <TabsTrigger key={value} value={value}
              className="-mb-px h-11 flex-none rounded-none border-b-2 border-transparent px-0 font-normal text-quiet hover:text-ink data-[state=active]:border-ink data-[state=active]:bg-transparent data-[state=active]:font-medium data-[state=active]:text-ink data-[state=active]:shadow-none">
              {text}
              {total !== null && total > 0 && <span className="num font-normal text-quiet">{total}</span>}
              {changed && (
                <>
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                  <span className="sr-only">(alterações por guardar)</span>
                </>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* As três vistas ficam montadas: mudar de separador não perde o que está por guardar. */}
        <TabsContent value="dados" forceMount className="data-[state=inactive]:hidden">
          <DataForm item={item} onDirty={(value) => setDirty((current) => (current.dados === value ? current : { ...current, dados: value }))} />
          <section aria-labelledby="remover-equipamento" className="mt-16 grid max-w-[40rem] justify-items-start gap-2 border-t pt-6">
            <h2 id="remover-equipamento" className="text-[15px] font-medium">Remover {label.toLowerCase()}</h2>
            <p className={hint}>Sai da página pública e as fotos do equipamento são apagadas. As fotografias da galeria continuam.</p>
            <ConfirmSubmit fields={{ action: 'delete-equipment', id: item.id }} title={`Remover «${item.name}»?`}
              description="Sai da página de equipamento e as fotos do equipamento são apagadas. As fotografias associadas continuam na galeria."
              confirmLabel="Remover equipamento">
              <Button type="button" variant="outline" size="sm" className="mt-1 border-danger/40 text-danger hover:bg-danger/8 hover:text-danger">
                <Trash2 aria-hidden="true" /> Remover…
              </Button>
            </ConfirmSubmit>
          </section>
        </TabsContent>
        <TabsContent value="especificacoes" forceMount className="data-[state=inactive]:hidden">
          <SpecsForm item={item} onDirty={(value) => setDirty((current) => (current.especificacoes === value ? current : { ...current, especificacoes: value }))} />
        </TabsContent>
        <TabsContent value="fotos" forceMount className="data-[state=inactive]:hidden">
          <EquipmentPhotosPanel item={item} options={options} />
        </TabsContent>
      </Tabs>
    </>
  );
}

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, ClipboardPaste, LoaderCircle, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  equipmentSpecLabelLimit, equipmentSpecLimit, equipmentSpecValueLimit,
  type EquipmentKind, type EquipmentSpec,
} from '@/lib/equipment';
import { specSourceLabel } from '@/lib/equipment-source';
import { parsePastedSpecs, specLabelKey as labelKey } from '@/lib/spec-paste';
import { cn } from '@/lib/utils';
import { confirmDiscard } from '@/scripts/admin-save';

const hint = 'text-[13px] leading-snug text-quiet';

const labelExamples: Record<EquipmentKind, [string, string]> = {
  camera: ['Sensor', 'APS-C'],
  lens: ['Distância focal', '35 mm'],
  accessory: ['Carga máxima', '8 kg'],
};

interface Row extends EquipmentSpec { key: number }

/** Especificações à espera de revisão, vindas da Wikipédia ou coladas em bulk. */
interface Review {
  origin: 'wikipedia' | 'bulk';
  title: string;
  sourceUrl: string;
  specs: EquipmentSpec[];
  chosen: boolean[];
  skipped: string[];
}

type Lookup =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'none'; query: string }
  | { state: 'error'; message: string };

let nextKey = 0;
const toRow = (spec: EquipmentSpec): Row => ({ ...spec, key: nextKey++ });

/** Só vem marcado o que é novo; trocar um valor já escrito tem de ser escolhido. */
function initialChoice(specs: EquipmentSpec[], rows: Row[]) {
  const existing = new Set(rows.filter((row) => row.label.trim()).map((row) => labelKey(row.label)));
  return specs.map((spec) => !existing.has(labelKey(spec.label)));
}

/**
 * Ficha de especificações em pares nome/valor, pela ordem em que aparecem na página pública.
 * A Wikipédia e o texto colado só sugerem: nada entra na ficha sem revisão, e um valor já escrito
 * só é substituído se essa troca for escolhida.
 */
export function EquipmentSpecs({
  id, kind, name, initialSpecs = [], initialSource = '', disabled,
}: {
  id: string;
  kind: EquipmentKind;
  /** Nome atual do equipamento, que serve de ponto de partida para a pesquisa. */
  name: string;
  initialSpecs?: EquipmentSpec[];
  initialSource?: string;
  disabled?: boolean;
}) {
  const [rows, setRows] = useState<Row[]>(() => initialSpecs.map(toRow));
  const [source, setSource] = useState({ url: initialSource, title: '' });
  const [query, setQuery] = useState<string | null>(null);
  const [lookup, setLookup] = useState<Lookup>({ state: 'idle' });
  const [review, setReview] = useState<Review | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [bulkText, setBulkText] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const bulkButton = useRef<HTMLButtonElement>(null);
  const bulkInput = useRef<HTMLTextAreaElement>(null);
  const pendingFocus = useRef<{ key: number; target: string } | null>(null);
  const request = useRef<AbortController | null>(null);
  const searchText = query ?? name;
  const [labelExample, valueExample] = labelExamples[kind];

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-row="${target.key}"]`);
    const preferred = row?.querySelector<HTMLElement>(target.target);
    (preferred && !(preferred as HTMLButtonElement).disabled
      ? preferred : row?.querySelector<HTMLElement>('[data-move]:not(:disabled), input'))?.focus();
  }, [rows]);

  // Nomes repetidos são recusados ao guardar: assinala-os já no campo.
  const duplicates = useMemo(() => {
    const seen = new Map<string, number>();
    for (const row of rows) if (row.label.trim()) seen.set(labelKey(row.label), (seen.get(labelKey(row.label)) ?? 0) + 1);
    return new Set([...seen].filter(([, total]) => total > 1).map(([label]) => label));
  }, [rows]);

  useEffect(() => {
    for (const input of listRef.current?.querySelectorAll<HTMLInputElement>('input[data-kind="label"]') ?? []) {
      input.setCustomValidity(duplicates.has(labelKey(input.value)) ? 'Já há uma especificação com este nome.' : '');
    }
  }, [duplicates, rows]);

  const filled = rows
    .map(({ label, value }) => ({ label: label.trim(), value: value.trim() }))
    .filter(({ label, value }) => label || value);

  function update(key: number, field: 'label' | 'value', text: string) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: text } : row)));
  }

  function add() {
    const row = toRow({ label: '', value: '' });
    pendingFocus.current = { key: row.key, target: 'input[data-kind="label"]' };
    setRows((current) => [...current, row]);
  }

  function remove(index: number) {
    const row = rows[index];
    const next = rows.filter((_, position) => position !== index);
    setRows(next);
    setAnnouncement(`${row.label.trim() || 'Especificação'} retirada da ficha.`);
    const neighbour = next[index] ?? next[index - 1];
    if (neighbour) pendingFocus.current = { key: neighbour.key, target: 'input[data-kind="label"]' };
    else requestAnimationFrame(() => document.getElementById(`${id}-specs-adicionar`)?.focus());
  }

  function move(index: number, direction: 'up' | 'down') {
    const to = direction === 'up' ? index - 1 : index + 1;
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    const [row] = next.splice(index, 1);
    next.splice(to, 0, row);
    pendingFocus.current = { key: row.key, target: `[data-move="${direction}"]` };
    setRows(next);
    setAnnouncement(`${row.label.trim() || 'Especificação'}: posição ${to + 1} de ${next.length}.`);
  }

  /** Enter não envia o formulário: no nome passa para o valor; no valor passa à linha seguinte ou abre uma nova. */
  function onFieldKey(event: KeyboardEvent<HTMLInputElement>, index: number, field: 'label' | 'value') {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const row = rows[index];
    if (field === 'label') {
      listRef.current?.querySelector<HTMLInputElement>(`[data-row="${row.key}"] input[data-kind="value"]`)?.focus();
      return;
    }
    const next = rows[index + 1];
    if (next) listRef.current?.querySelector<HTMLInputElement>(`[data-row="${next.key}"] input[data-kind="label"]`)?.focus();
    else if (row.label.trim() && row.value.trim() && rows.length < equipmentSpecLimit) add();
  }

  function closeBulk() {
    setBulkText(null);
    setBulkError('');
    requestAnimationFrame(() => bulkButton.current?.focus());
  }

  async function cancelBulk() {
    if (bulkText?.trim() && !await confirmDiscard({
      title: 'Descartar o texto colado?', description: 'As especificações coladas ainda não entraram na ficha.',
    })) return;
    closeBulk();
  }

  function readBulk() {
    try {
      const { specs, skipped, format } = parsePastedSpecs(bulkText ?? '');
      setReview({
        origin: 'bulk', title: format === 'json' ? 'JSON' : 'texto colado', sourceUrl: '',
        specs, chosen: initialChoice(specs, rows), skipped,
      });
      setBulkText(null);
      setBulkError('');
      setLookup({ state: 'idle' });
    } catch (error) {
      setBulkError(error instanceof Error ? error.message : 'Não foi possível ler o texto.');
      bulkInput.current?.focus();
    }
  }

  async function search() {
    const text = searchText.trim();
    if (text.length < 3) {
      setLookup({ state: 'error', message: 'Escreve pelo menos três caracteres do modelo.' });
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLookup({ state: 'loading' });
    try {
      const params = new URLSearchParams({ nome: text, tipo: kind });
      const response = await fetch(`/admin/equipamento/especificacoes?${params}`, {
        headers: { Accept: 'application/json' }, signal: controller.signal,
      });
      if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
        throw new Error('Atualiza o painel para verificar a sessão e tenta novamente.');
      }
      const body = await response.json() as {
        error?: string;
        result?: null | { specs: EquipmentSpec[]; title: string; sourceUrl: string };
      };
      if (!response.ok || body.error) throw new Error(body.error || 'A pesquisa falhou. Tenta novamente.');
      if (!body.result || body.result.specs.length === 0) {
        setLookup({ state: 'none', query: text });
        return;
      }
      const specs = body.result.specs;
      setLookup({ state: 'idle' });
      setReview({ origin: 'wikipedia', ...body.result, chosen: initialChoice(specs, rows), skipped: [] });
    } catch (error) {
      if (controller.signal.aborted) return;
      setLookup({ state: 'error', message: error instanceof Error ? error.message : 'A pesquisa falhou. Tenta novamente.' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function searchOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && event.currentTarget.value) event.stopPropagation();
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void search();
  }

  function apply(current: Review) {
    const next = rows.filter((row) => row.label.trim() || row.value.trim());
    let added = 0;
    let replaced = 0;
    current.specs.forEach((spec, index) => {
      if (!current.chosen[index]) return;
      const label = spec.label.slice(0, equipmentSpecLabelLimit);
      const value = spec.value.slice(0, equipmentSpecValueLimit);
      const position = next.findIndex((row) => labelKey(row.label) === labelKey(label));
      if (position >= 0) {
        if (next[position].value.trim() !== value) replaced++;
        next[position] = { ...next[position], value };
      } else if (next.length < equipmentSpecLimit) {
        next.push(toRow({ label, value }));
        added++;
      }
    });
    setRows(next);
    if (current.origin === 'wikipedia') setSource({ url: current.sourceUrl, title: current.title });
    setReview(null);
    const parts = [
      added && `${added} ${added === 1 ? 'especificação adicionada' : 'especificações adicionadas'}`,
      replaced && `${replaced} ${replaced === 1 ? 'valor substituído' : 'valores substituídos'}`,
    ].filter(Boolean);
    setAnnouncement(`${parts.join(', ') || 'Nada mudou'}. Revê a ficha antes de guardar.`);
    const first = next.find((row) => !rows.includes(row));
    if (first) pendingFocus.current = { key: first.key, target: 'input[data-kind="value"]' };
  }

  // Os campos escondidos mudam sem eventos: avisa o formulário para poder detetar alterações por guardar.
  const serialized = JSON.stringify(filled);
  const fieldsetRef = useRef<HTMLFieldSetElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    fieldsetRef.current?.dispatchEvent(new Event('input', { bubbles: true }));
  }, [serialized, source.url]);

  const sourceName = source.url ? specSourceLabel(source.url, source.title) : null;
  const moveButton = 'size-8 text-quiet hover:text-ink disabled:opacity-30';

  return (
    <fieldset ref={fieldsetRef} className="@container grid min-w-0 gap-3" aria-describedby={`${id}-specs-nota`}>
      <legend className="float-left text-sm font-medium leading-none">
        Especificações <span className="font-normal text-quiet">(opcional)</span>
      </legend>
      <p id={`${id}-specs-nota`} className={cn('-mt-1', hint)}>
        Pares de nome e valor, como {labelExample} e {valueExample}. Aparecem por esta ordem na página do equipamento.
      </p>

      <input type="hidden" name="specs" value={JSON.stringify(filled)} />
      <input type="hidden" name="spec_source_url" value={filled.length ? source.url : ''} />

      {rows.length > 0 && (
        <div className="grid gap-1.5">
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,2fr)_minmax(0,3fr)_6.5rem] gap-1.5 text-[12px] text-quiet @md:grid">
            <span>Nome</span><span>Valor</span>
          </div>
          <ul ref={listRef} className="grid gap-3 @md:gap-1.5">
            {rows.map((row, index) => {
              const partial = Boolean(row.label.trim() || row.value.trim());
              const duplicate = duplicates.has(labelKey(row.label));
              const name = row.label.trim() || `especificação ${index + 1}`;
              return (
                <li key={row.key} data-row={row.key}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1.5 border-b border-dashed pb-3 last:border-b-0 @md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_6.5rem] @md:border-b-0 @md:pb-0">
                  <Input data-kind="label" value={row.label} maxLength={equipmentSpecLabelLimit}
                    onChange={(event) => update(row.key, 'label', event.target.value)} readOnly={disabled}
                    onKeyDown={(event) => onFieldKey(event, index, 'label')} enterKeyHint="next"
                    required={partial} aria-invalid={duplicate || undefined} autoComplete="off"
                    aria-label={`Nome da especificação ${index + 1}`} placeholder={index === 0 ? labelExample : undefined}
                    className="h-9 text-[14px] font-medium" />
                  <Input data-kind="value" value={row.value} maxLength={equipmentSpecValueLimit}
                    onChange={(event) => update(row.key, 'value', event.target.value)} readOnly={disabled}
                    onKeyDown={(event) => onFieldKey(event, index, 'value')} enterKeyHint="next"
                    required={partial} autoComplete="off" aria-label={`Valor de ${name}`}
                    placeholder={index === 0 ? valueExample : undefined}
                    className="col-start-1 row-start-2 h-9 text-[14px] @md:col-start-2 @md:row-start-1" />
                  <span className="col-start-2 row-start-1 flex items-center @md:col-start-3">
                    <Button type="button" variant="ghost" size="icon" data-move="up" disabled={disabled || index === 0}
                      onClick={() => move(index, 'up')} aria-label={`Subir ${name}`} className={moveButton}>
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" data-move="down" disabled={disabled || index === rows.length - 1}
                      onClick={() => move(index, 'down')} aria-label={`Descer ${name}`} className={moveButton}>
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" disabled={disabled} onClick={() => remove(index)}
                      aria-label={`Retirar ${name}`} className="size-8 text-quiet hover:text-danger">
                      <X aria-hidden="true" />
                    </Button>
                  </span>
                  {duplicate && (
                    <p className="col-span-full -mt-0.5 text-[12px] text-danger @md:col-span-2">Já há uma especificação com este nome.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button id={`${id}-specs-adicionar`} type="button" variant="ghost" size="sm" onClick={add}
          disabled={disabled || rows.length >= equipmentSpecLimit} className="-ml-2.5 text-quiet hover:text-ink">
          <Plus aria-hidden="true" /> Adicionar especificação
        </Button>
        <Button ref={bulkButton} type="button" variant="ghost" size="sm" disabled={disabled || review !== null}
          aria-expanded={bulkText !== null} aria-controls={`${id}-specs-bulk`}
          onClick={() => {
            if (bulkText !== null) void cancelBulk();
            else {
              setBulkText('');
              requestAnimationFrame(() => bulkInput.current?.focus());
            }
          }} className="text-quiet hover:text-ink">
          <ClipboardPaste aria-hidden="true" /> Adicionar em bulk
        </Button>
        {rows.length >= equipmentSpecLimit && <span className={hint}>Chegaste ao limite de {equipmentSpecLimit}.</span>}
        {sourceName && filled.length > 0 && (
          <span className={cn('min-w-0 [overflow-wrap:anywhere]', hint)}>
            Fonte:{' '}
            <a href={source.url} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-ink">
              {sourceName.title ? `${sourceName.title}, ${sourceName.site}` : sourceName.site}
            </a>
          </span>
        )}
      </div>

      <div id={`${id}-specs-bulk`} hidden={bulkText === null}
        className={cn(bulkText === null ? 'hidden' : 'grid', 'gap-2 rounded-md border border-dashed border-input p-3')}>
        <label htmlFor={`${id}-specs-bulk-texto`} className="text-[13px] font-medium">
          Colar especificações
        </label>
        <p id={`${id}-specs-bulk-nota`} className={hint}>
          Uma por linha, como «{labelExample}: {valueExample}», ou duas colunas copiadas de uma tabela ou folha de cálculo.
          Também aceita JSON. Revês tudo antes de entrar na ficha.
        </p>
        <Textarea ref={bulkInput} id={`${id}-specs-bulk-texto`} rows={6} maxLength={40_000}
          value={bulkText ?? ''} readOnly={disabled} spellCheck={false} autoComplete="off"
          placeholder={`${labelExample}: ${valueExample}\nPeso: 450 g`}
          aria-describedby={`${id}-specs-bulk-nota`} aria-invalid={Boolean(bulkError) || undefined}
          aria-errormessage={bulkError ? `${id}-specs-bulk-erro` : undefined}
          onChange={(event) => {
            setBulkText(event.target.value);
            setBulkError('');
          }}
          onKeyDown={(event) => {
            // Esc só fecha a caixa se estiver vazia; com texto, não descarta nada.
            if (event.key === 'Escape') {
              event.stopPropagation();
              if (!bulkText?.trim()) closeBulk();
            }
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              readBulk();
            }
          }} className="font-mono text-[13px]" />
        {bulkError && <p id={`${id}-specs-bulk-erro`} role="alert" className="text-[13px] text-danger">{bulkError}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={disabled || !bulkText?.trim()} onClick={readBulk}>Rever</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => void cancelBulk()}>Cancelar</Button>
        </div>
      </div>

      {review && (
        <SpecReview id={id} review={review} rows={rows}
          heading={review.origin === 'wikipedia' ? (
            <WikipediaHeading review={review} />
          ) : (
            <>Lido do {review.title}. Escolhe o que entra na ficha.</>
          )}
          onChange={setReview} onApply={apply}
          onDiscard={() => {
            const origin = review.origin;
            setReview(null);
            requestAnimationFrame(() => (origin === 'bulk' ? bulkButton.current : document.getElementById(`${id}-specs-pesquisa`))?.focus());
          }} />
      )}

      <div className="grid gap-2 rounded-md border border-dashed border-input p-3">
        <label htmlFor={`${id}-specs-pesquisa`} className="text-[13px] font-medium leading-none">
          Pesquisar na Wikipédia
        </label>
        <div className="flex flex-wrap gap-2">
          <Input id={`${id}-specs-pesquisa`} value={searchText} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={searchOnEnter} readOnly={disabled} autoComplete="off" type="search"
            aria-describedby={`${id}-specs-pesquisa-nota`} placeholder="Modelo exato"
            className="h-9 min-w-0 flex-[1_1_10rem] text-[14px]" />
          <Button type="button" variant="outline" disabled={disabled || lookup.state === 'loading' || review !== null}
            onClick={search} className="flex-[0_0_auto]">
            {lookup.state === 'loading'
              ? <LoaderCircle className="animate-spin" aria-hidden="true" />
              : <Search aria-hidden="true" />}
            {lookup.state === 'loading' ? 'A pesquisar…' : 'Pesquisar especificações'}
          </Button>
        </div>
        <p id={`${id}-specs-pesquisa-nota`} className={hint}>
          {query !== null && query !== name
            ? <>Pesquisa só por este texto; o nome do equipamento fica como está.{' '}
              <button type="button" onClick={() => setQuery(null)} className="underline underline-offset-2 hover:text-ink">
                Voltar ao nome
              </button></>
            : 'Parte do nome. Podes tirar sufixos ou corrigir o modelo sem mudar o nome.'}
        </p>

        <div aria-live="polite" className="empty:hidden">
          {lookup.state === 'none' && (
            <p className="text-[13px] leading-snug">
              Não há especificações na Wikipédia para «{lookup.query}». Experimenta sem sufixos, com o nome do
              fabricante ou com o modelo exato, ou cola-as em bulk.
            </p>
          )}
          {lookup.state === 'error' && <p className="text-[13px] leading-snug text-danger">{lookup.message}</p>}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </fieldset>
  );
}

function WikipediaHeading({ review }: { review: Review }) {
  const { site, title } = specSourceLabel(review.sourceUrl, review.title);
  return (
    <>
      Encontrado em{' '}
      <a href={review.sourceUrl} target="_blank" rel="noreferrer noopener" className="font-medium underline underline-offset-2">
        {title || site}
      </a>
      {title && <span className="text-quiet">, {site}</span>}. Escolhe o que entra na ficha.
    </>
  );
}

/**
 * Revisão antes de aplicar: o que é novo vem marcado, o que já está igual fica de fora,
 * e o que substituiria um valor teu vem desmarcado até o escolheres.
 */
function SpecReview({
  id, review, rows, heading, onChange, onApply, onDiscard,
}: {
  id: string;
  review: Review;
  rows: Row[];
  heading: ReactNode;
  onChange: (review: Review) => void;
  onApply: (review: Review) => void;
  onDiscard: () => void;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const existing = new Map(rows.filter((row) => row.label.trim()).map((row) => [labelKey(row.label), row.value.trim()]));
  const status = review.specs.map((spec) => {
    const current = existing.get(labelKey(spec.label));
    return current === undefined ? 'new' : current === spec.value.trim() ? 'same' : 'conflict';
  });
  const slots = equipmentSpecLimit - existing.size;
  const newChosen = status.filter((value, index) => value === 'new' && review.chosen[index]).length;
  const replacements = status.filter((value, index) => value === 'conflict' && review.chosen[index]).length;
  const conflicts = status.filter((value) => value === 'conflict').length;
  const total = newChosen + replacements;
  const overflow = newChosen > slots;
  const headingId = `${id}-specs-revisao`;

  useEffect(() => { groupRef.current?.focus({ preventScroll: false }); }, []);

  function toggle(index: number, checked: boolean) {
    onChange({ ...review, chosen: review.chosen.map((value, position) => (position === index ? checked : value)) });
  }

  function setConflicts(checked: boolean) {
    onChange({ ...review, chosen: review.chosen.map((value, index) => (status[index] === 'conflict' ? checked : value)) });
  }

  return (
    <div ref={groupRef} tabIndex={-1} role="group" aria-labelledby={headingId}
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}
      className="grid gap-3 rounded-md border border-input bg-paper p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/15">
      <p id={headingId} className="text-[13px] leading-snug [overflow-wrap:anywhere]">{heading}</p>
      <ul className="grid gap-px">
        {review.specs.map((spec, index) => {
          const current = existing.get(labelKey(spec.label));
          const same = status[index] === 'same';
          const inputId = `${id}-revisao-${index}`;
          return (
            <li key={`${spec.label}-${index}`}>
              <label htmlFor={inputId}
                className={cn('group flex cursor-pointer items-start gap-2.5 rounded-[3px] px-1.5 py-1.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink',
                  same ? 'cursor-default text-quiet' : 'hover:bg-mat/70')}>
                <input id={inputId} type="checkbox" className="sr-only" checked={!same && review.chosen[index]}
                  disabled={same} onChange={(event) => toggle(index, event.target.checked)} />
                <span aria-hidden="true" className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-[3px] border transition-colors',
                  !same && review.chosen[index] ? 'border-ink bg-ink text-paper' : 'border-input bg-card text-transparent',
                  same && 'opacity-50')}>
                  <Check className="size-3" strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1 text-[13px] leading-snug [overflow-wrap:anywhere]">
                  <span className="font-medium">{spec.label}</span>
                  <span className="text-quiet">: </span>
                  {spec.value}
                  {same && <span className="block text-[12px]">Já está na ficha.</span>}
                  {status[index] === 'conflict' && (
                    <span className="block text-[12px] text-quiet">Substitui o valor atual, «{current}».</span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {review.skipped.length > 0 && (
        <details className="text-[12px] leading-snug text-quiet">
          <summary className="cursor-pointer hover:text-ink">
            {review.skipped.length === 1 ? '1 linha ignorada' : `${review.skipped.length} linhas ignoradas`}
          </summary>
          <ul className="mt-1 grid gap-0.5 pl-4">{review.skipped.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        </details>
      )}
      {conflicts > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 text-[12px] leading-snug text-quiet">
          {conflicts === 1 ? '1 nome já existe com outro valor' : `${conflicts} nomes já existem com outro valor`}; só são
          substituídos se os marcares.
          <button type="button" onClick={() => setConflicts(replacements < conflicts)}
            className="underline underline-offset-2 hover:text-ink">
            {replacements < conflicts ? 'Marcar substituições' : 'Desmarcar substituições'}
          </button>
        </p>
      )}
      {overflow && (
        <p className="text-[12px] leading-snug text-danger">
          Só cabem mais {slots} {slots === 1 ? 'especificação' : 'especificações'}. Desmarca algumas ou retira linhas da ficha.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" disabled={total === 0 || overflow} onClick={() => onApply(review)}>
          <Check aria-hidden="true" /> Aplicar à ficha
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDiscard}>Descartar</Button>
        <span className={cn('num', hint)} aria-live="polite">
          {total === 0 ? 'Nada escolhido' : [
            newChosen && `${newChosen} ${newChosen === 1 ? 'nova' : 'novas'}`,
            replacements && `${replacements} ${replacements === 1 ? 'substituição' : 'substituições'}`,
          ].filter(Boolean).join(', ')}
        </span>
      </div>
    </div>
  );
}

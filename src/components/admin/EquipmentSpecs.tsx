import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Braces, Check, LoaderCircle, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  equipmentSpecLabelLimit, equipmentSpecLimit, equipmentSpecValueLimit,
  type EquipmentKind, type EquipmentSpec,
} from '@/lib/equipment';
import { specSourceLabel } from '@/lib/equipment-source';
import { cn } from '@/lib/utils';

const hint = 'text-[13px] leading-snug text-quiet';

const labelExamples: Record<EquipmentKind, [string, string]> = {
  camera: ['Sensor', 'APS-C'],
  lens: ['Distância focal', '35 mm'],
  accessory: ['Carga máxima', '8 kg'],
};

interface Row extends EquipmentSpec { key: number }

interface Suggestion {
  title: string;
  sourceUrl: string;
  specs: EquipmentSpec[];
  chosen: boolean[];
}

type Lookup =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'none'; query: string }
  | { state: 'error'; message: string }
  | { state: 'review'; suggestion: Suggestion };

const labelKey = (label: string) => label.trim().toLocaleLowerCase('pt-PT');

function parseSpecsJson(text: string): EquipmentSpec[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('O JSON é inválido. Confirma as aspas e as vírgulas.');
  }
  if (!data || typeof data !== 'object') {
    throw new Error('Usa um objeto de nomes e valores ou uma lista de pares label e value.');
  }

  const entries: unknown[] = Array.isArray(data)
    ? data
    : Object.entries(data).map(([label, value]) => ({ label, value }));
  if (!entries.length) throw new Error('Inclui pelo menos uma especificação no JSON.');
  if (entries.length > equipmentSpecLimit) {
    throw new Error(`O JSON pode ter até ${equipmentSpecLimit} especificações.`);
  }

  const labels = new Set<string>();
  return entries.map((entry, index) => {
    const pair = entry as Partial<Record<'label' | 'value', unknown>> | null;
    const label = typeof pair?.label === 'string' ? pair.label.trim() : '';
    const value = typeof pair?.value === 'string' ? pair.value.trim()
      : typeof pair?.value === 'number' && Number.isFinite(pair.value) ? String(pair.value) : '';
    const position = index + 1;
    if (!label || !value || /[\r\n]/.test(label) || /[\r\n]/.test(value)) {
      throw new Error(`Na entrada ${position}, usa um nome e um valor numa única linha.`);
    }
    if (label.length > equipmentSpecLabelLimit || value.length > equipmentSpecValueLimit) {
      throw new Error(`Na entrada ${position}, o nome pode ter até ${equipmentSpecLabelLimit} caracteres e o valor até ${equipmentSpecValueLimit}.`);
    }
    const key = labelKey(label);
    if (labels.has(key)) throw new Error(`«${label}» aparece mais de uma vez no JSON.`);
    labels.add(key);
    return { label, value };
  });
}

let nextKey = 0;
const toRow = (spec: EquipmentSpec): Row => ({ ...spec, key: nextKey++ });

/**
 * Ficha de especificações em pares nome/valor. A pesquisa na Wikipédia só sugere: nada entra na ficha
 * sem ser revisto, e um valor escrito à mão nunca é trocado sem que isso esteja assinalado e escolhido.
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
  const [announcement, setAnnouncement] = useState('');
  const [jsonText, setJsonText] = useState<string | null>(null);
  const [jsonError, setJsonError] = useState('');
  const [jsonNotice, setJsonNotice] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const jsonButton = useRef<HTMLButtonElement>(null);
  const jsonInput = useRef<HTMLTextAreaElement>(null);
  const focusRow = useRef<number | null>(null);
  const request = useRef<AbortController | null>(null);
  const searchText = query ?? name;
  const [labelExample, valueExample] = labelExamples[kind];

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (focusRow.current === null) return;
    listRef.current?.querySelector<HTMLInputElement>(`[data-row="${focusRow.current}"]`)?.focus();
    focusRow.current = null;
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
    focusRow.current = row.key;
    setRows((current) => [...current, row]);
  }

  function remove(index: number) {
    const row = rows[index];
    const next = rows.filter((_, position) => position !== index);
    setRows(next);
    setAnnouncement(`${row.label.trim() || 'Especificação'} retirada da ficha.`);
    const neighbour = next[index] ?? next[index - 1];
    if (neighbour) focusRow.current = neighbour.key;
    else requestAnimationFrame(() => document.getElementById(`${id}-specs-adicionar`)?.focus());
  }

  function closeJson() {
    setJsonText(null);
    setJsonError('');
    jsonButton.current?.focus();
  }

  function importJson(text: string) {
    try {
      const specs = parseSpecsJson(text);
      const existing = rows.filter(({ label, value }) => label.trim() || value.trim());
      const labels = new Set(existing.map(({ label }) => labelKey(label)));
      const additions = specs.filter(({ label }) => !labels.has(labelKey(label)));
      const ignored = specs.length - additions.length;
      if (existing.length + additions.length > equipmentSpecLimit) {
        throw new Error(`A ficha só tem espaço para mais ${equipmentSpecLimit - existing.length} especificações. Reduz a lista no JSON ou retira linhas da ficha.`);
      }

      if (additions.length) setRows([...existing, ...additions.map(toRow)]);
      const added = additions.length === 1 ? '1 especificação adicionada.' : `${additions.length} especificações adicionadas.`;
      const preserved = ignored === 1 ? ' 1 campo existente mantido.'
        : ignored > 1 ? ` ${ignored} campos existentes mantidos.` : '';
      setJsonNotice(additions.length ? added + preserved : 'Todos os nomes do JSON já existem na ficha.');
      closeJson();
    } catch (error) {
      setJsonError(error instanceof Error ? error.message : 'Não foi possível ler o JSON.');
      jsonInput.current?.focus();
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
      const existing = new Map(rows.map((row) => [labelKey(row.label), row.value.trim()]));
      const specs = body.result.specs;
      setLookup({
        state: 'review',
        suggestion: {
          ...body.result,
          // Só vem marcado o que é novo; trocar um valor já escrito tem de ser escolhido.
          chosen: specs.map((spec) => !existing.has(labelKey(spec.label))),
        },
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      setLookup({ state: 'error', message: error instanceof Error ? error.message : 'A pesquisa falhou. Tenta novamente.' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function searchOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    // Esc limpa a pesquisa sem fechar a edição do equipamento.
    if (event.key === 'Escape' && event.currentTarget.value) event.stopPropagation();
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void search();
  }

  function apply(suggestion: Suggestion) {
    const next = [...rows];
    let added = 0;
    let replaced = 0;
    suggestion.specs.forEach((spec, index) => {
      if (!suggestion.chosen[index]) return;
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
    setSource({ url: suggestion.sourceUrl, title: suggestion.title });
    setLookup({ state: 'idle' });
    const parts = [
      added && `${added} ${added === 1 ? 'especificação adicionada' : 'especificações adicionadas'}`,
      replaced && `${replaced} ${replaced === 1 ? 'valor substituído' : 'valores substituídos'}`,
    ].filter(Boolean);
    setAnnouncement(`${parts.join(', ') || 'Nada mudou'}. Revê a ficha antes de guardar.`);
    const first = next.find((row) => !rows.includes(row));
    if (first) focusRow.current = first.key;
  }

  const sourceName = source.url ? specSourceLabel(source.url, source.title) : null;

  return (
    <fieldset className="@container grid min-w-0 gap-3" aria-describedby={`${id}-specs-nota`}>
      <legend className="float-left text-sm font-medium leading-none">
        Especificações <span className="font-normal text-quiet">(opcional)</span>
      </legend>
      <p id={`${id}-specs-nota`} className={cn('-mt-1', hint)}>
        Pares de nome e valor, como {labelExample} e {valueExample}. Aparecem na página do equipamento.
      </p>

      <input type="hidden" name="specs" value={JSON.stringify(filled)} />
      <input type="hidden" name="spec_source_url" value={filled.length ? source.url : ''} />

      {rows.length > 0 && (
        <div className="grid gap-1.5">
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2.25rem] gap-1.5 text-[12px] text-quiet @md:grid">
            <span>Nome</span><span>Valor</span>
          </div>
          <ul ref={listRef} className="grid gap-3 @md:gap-1.5">
            {rows.map((row, index) => {
              const partial = Boolean(row.label.trim() || row.value.trim());
              const duplicate = duplicates.has(labelKey(row.label));
              return (
                <li key={row.key} className="grid grid-cols-[minmax(0,1fr)_2.25rem] items-start gap-1.5 @md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2.25rem]">
                  <Input data-row={row.key} data-kind="label" value={row.label} maxLength={equipmentSpecLabelLimit}
                    onChange={(event) => update(row.key, 'label', event.target.value)} readOnly={disabled}
                    required={partial} aria-invalid={duplicate || undefined} autoComplete="off"
                    aria-label={`Nome da especificação ${index + 1}`} placeholder={index === 0 ? labelExample : undefined}
                    className="h-9 text-[14px] font-medium" />
                  <Input value={row.value} maxLength={equipmentSpecValueLimit}
                    onChange={(event) => update(row.key, 'value', event.target.value)} readOnly={disabled}
                    required={partial} autoComplete="off"
                    aria-label={`Valor de ${row.label.trim() || `especificação ${index + 1}`}`}
                    placeholder={index === 0 ? valueExample : undefined}
                    className="col-start-1 row-start-2 h-9 text-[14px] @md:col-start-2 @md:row-start-1" />
                  <Button type="button" variant="ghost" size="icon" disabled={disabled} onClick={() => remove(index)}
                    aria-label={`Retirar ${row.label.trim() || `especificação ${index + 1}`}`}
                    className="col-start-2 row-start-1 text-quiet hover:text-danger @md:col-start-3">
                    <X aria-hidden="true" />
                  </Button>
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
        <Button ref={jsonButton} type="button" variant="ghost" size="sm" disabled={disabled}
          aria-expanded={jsonText !== null} aria-controls={`${id}-specs-json`}
          onClick={() => {
            if (jsonText !== null) closeJson();
            else {
              setJsonText('');
              setJsonNotice('');
              requestAnimationFrame(() => jsonInput.current?.focus());
            }
          }} className="text-quiet hover:text-ink">
          <Braces aria-hidden="true" /> Adicionar em bulk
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

      <p role="status" className={cn('empty:sr-only', hint)}>{jsonNotice}</p>
      <div id={`${id}-specs-json`} hidden={jsonText === null}
        className={cn(jsonText === null ? 'hidden' : 'grid', 'gap-2 rounded-md border border-dashed border-input p-3')}>
        <label htmlFor={`${id}-specs-json-texto`} className="text-[13px] font-medium">
          Especificações em JSON
        </label>
        <p id={`${id}-specs-json-nota`} className={hint}>
          Cola um objeto de nomes e valores ou uma lista de pares <code>label</code> e <code>value</code>.
          Os campos que já existem na ficha são mantidos.
        </p>
        <Textarea ref={jsonInput} id={`${id}-specs-json-texto`} rows={4} maxLength={40_000}
          value={jsonText ?? ''} readOnly={disabled} spellCheck={false} autoComplete="off"
          placeholder={JSON.stringify({ [labelExample]: valueExample }, null, 2)}
          aria-describedby={`${id}-specs-json-nota`} aria-invalid={Boolean(jsonError) || undefined}
          aria-errormessage={jsonError ? `${id}-specs-json-erro` : undefined}
          onChange={(event) => {
            setJsonText(event.target.value);
            setJsonError('');
          }} onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              closeJson();
            }
          }} className="font-mono text-[13px]" />
        {jsonError && <p id={`${id}-specs-json-erro`} role="alert" className="text-[13px] text-danger">{jsonError}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={disabled || !jsonText?.trim()}
            onClick={() => importJson(jsonText ?? '')}>Juntar à ficha</Button>
          <Button type="button" variant="ghost" size="sm" onClick={closeJson}>Cancelar</Button>
        </div>
      </div>

      <div className="grid gap-2 rounded-md border border-dashed border-input p-3">
        <label htmlFor={`${id}-specs-pesquisa`} className="text-[13px] font-medium leading-none">
          Pesquisar na Wikipédia
        </label>
        <div className="flex flex-wrap gap-2">
          <Input id={`${id}-specs-pesquisa`} value={searchText} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={searchOnEnter} readOnly={disabled} autoComplete="off" type="search"
            aria-describedby={`${id}-specs-pesquisa-nota`} placeholder="Modelo exato"
            className="h-9 min-w-0 flex-[1_1_10rem] text-[14px]" />
          <Button type="button" variant="outline" disabled={disabled || lookup.state === 'loading'} onClick={search}
            className="flex-[0_0_auto]">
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
              fabricante ou com o modelo exato, ou escreve-as à mão.
            </p>
          )}
          {lookup.state === 'error' && <p className="text-[13px] leading-snug text-danger">{lookup.message}</p>}
          {lookup.state === 'review' && (
            <SuggestionReview suggestion={lookup.suggestion} rows={rows} slots={equipmentSpecLimit - rows.length}
              onChange={(suggestion) => setLookup({ state: 'review', suggestion })}
              onApply={apply} onDiscard={() => setLookup({ state: 'idle' })} id={id} />
          )}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </fieldset>
  );
}

/** Revisão do que veio da Wikipédia: escolhe-se o que entra, e o que substituiria um valor teu vem desmarcado. */
function SuggestionReview({
  id, suggestion, rows, slots, onChange, onApply, onDiscard,
}: {
  id: string;
  suggestion: Suggestion;
  rows: Row[];
  slots: number;
  onChange: (suggestion: Suggestion) => void;
  onApply: (suggestion: Suggestion) => void;
  onDiscard: () => void;
}) {
  const existing = new Map(rows.map((row) => [labelKey(row.label), row.value.trim()]));
  const { site, title } = specSourceLabel(suggestion.sourceUrl, suggestion.title);
  const newChosen = suggestion.specs.filter((spec, index) => suggestion.chosen[index] && !existing.has(labelKey(spec.label))).length;
  const total = suggestion.chosen.filter(Boolean).length;
  const overflow = newChosen > slots;
  const headingId = `${id}-specs-sugestoes`;

  function toggle(index: number, checked: boolean) {
    onChange({ ...suggestion, chosen: suggestion.chosen.map((value, position) => (position === index ? checked : value)) });
  }

  return (
    <div role="group" aria-labelledby={headingId} className="mt-1 grid gap-3 rounded-[3px] bg-paper p-3">
      <p id={headingId} className="text-[13px] leading-snug [overflow-wrap:anywhere]">
        Encontrado em{' '}
        <a href={suggestion.sourceUrl} target="_blank" rel="noreferrer noopener" className="font-medium underline underline-offset-2">
          {title || site}
        </a>
        {title && <span className="text-quiet">, {site}</span>}. Escolhe o que entra na ficha.
      </p>
      <ul className="grid gap-px">
        {suggestion.specs.map((spec, index) => {
          const current = existing.get(labelKey(spec.label));
          const same = current !== undefined && current === spec.value.trim();
          const inputId = `${id}-sugestao-${index}`;
          return (
            <li key={`${spec.label}-${index}`}>
              <label htmlFor={inputId}
                className={cn('group flex cursor-pointer items-start gap-2.5 rounded-[3px] px-1.5 py-1.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink',
                  same ? 'cursor-default text-quiet' : 'hover:bg-mat/70')}>
                <input id={inputId} type="checkbox" className="sr-only" checked={!same && suggestion.chosen[index]}
                  disabled={same} onChange={(event) => toggle(index, event.target.checked)} />
                <span aria-hidden="true" className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-[3px] border transition-colors',
                  !same && suggestion.chosen[index] ? 'border-ink bg-ink text-paper' : 'border-input bg-card text-transparent',
                  same && 'opacity-50')}>
                  <Check className="size-3" strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1 text-[13px] leading-snug [overflow-wrap:anywhere]">
                  <span className="font-medium">{spec.label}</span>
                  <span className="text-quiet">: </span>
                  {spec.value}
                  {same && <span className="block text-[12px]">Já está na ficha.</span>}
                  {current !== undefined && !same && (
                    <span className="block text-[12px] text-quiet">
                      Substitui o teu valor, «{current}».
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {overflow && (
        <p className="text-[12px] leading-snug text-danger">
          Só cabem mais {slots} {slots === 1 ? 'especificação' : 'especificações'}. Desmarca algumas ou retira linhas da ficha.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={total === 0 || overflow} onClick={() => onApply(suggestion)}>
          <Plus aria-hidden="true" /> Juntar à ficha{total > 0 && ` (${total})`}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDiscard}>Descartar</Button>
      </div>
    </div>
  );
}

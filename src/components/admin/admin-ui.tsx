import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/* Peças repetidas em várias vistas do painel: filtros das listas, estados vazios e zona de remoção. */

export const hint = 'text-[13px] leading-snug text-quiet';

export const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Guarda o endereço da lista (filtros e pesquisa) para a ligação de regresso das vistas de detalhe. */
export function rememberListAddress(key: string, address: string) {
  try { sessionStorage.setItem(key, address); } catch {}
}

/** Filtro de uma só escolha, com a contagem de cada opção. Em ecrãs estreitos faz scroll na horizontal. */
export function Segmented<T extends string>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: [T, string, number?][];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 overflow-x-auto rounded-md bg-mat p-[3px]">
      {options.map(([option, text, total]) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}
          className="inline-flex h-8 flex-1 shrink-0 items-center justify-center gap-1 rounded-[3px] px-2 text-[13px] whitespace-nowrap text-quiet transition-colors outline-none hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-[0_1px_2px_rgb(0_0_0/0.08)] sm:flex-none sm:gap-1.5 sm:px-3 sm:text-sm">
          {text} {total !== undefined && <span className="num font-normal text-quiet">{total}</span>}
        </button>
      ))}
    </div>
  );
}

/** Pesquisa das listas. Escape limpa o texto. */
export function SearchField({
  label, value, onChange, className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('relative', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-quiet" />
      <Input type="search" aria-label={label} placeholder={label} value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Escape' && value) { event.preventDefault(); onChange(''); } }}
        className="pl-9" />
    </div>
  );
}

/** Barra de filtros por cima de uma lista: pesquisa primeiro, depois os filtros. */
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 border-y py-3 md:flex md:flex-wrap md:items-center">{children}</div>;
}

/** Linha de resultado por baixo dos filtros, com «Limpar filtros» quando há algum ativo. */
export function ResultSummary({ children, onClear }: { children: ReactNode; onClear?: () => void }) {
  return (
    <div className="mt-3 mb-6 flex min-h-8 items-center justify-between gap-4 text-[13px] text-quiet" aria-live="polite">
      <p className="num">{children}</p>
      {onClear && (
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          <X aria-hidden="true" /> Limpar filtros
        </Button>
      )}
    </div>
  );
}

/** Lista vazia ou sem resultados: o que se passa e o que fazer a seguir. */
export function EmptyState({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-1 border-t pt-6">
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-[56ch] text-quiet">{children}</div>}
      {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Ação destrutiva no fim de uma ficha, separada do formulário. */
export function DangerZone({ id, title, description, children, className }: {
  id: string;
  title: string;
  description: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn('mt-16 grid max-w-[40rem] justify-items-start gap-2 border-t pt-6', className)}>
      <h2 id={id} className="text-[15px] font-medium">{title}</h2>
      <p className={hint}>{description}</p>
      <div className="mt-2">{children}</div>
    </section>
  );
}

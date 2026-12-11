import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Cabeçalho de todas as vistas do painel: ligação de regresso (com navegação opcional à direita),
 * título, uma linha de contexto e as ações da vista.
 *
 * `back.listKey` indica onde a lista guardou os filtros em sessionStorage; o layout troca o endereço
 * da ligação no momento do clique, para voltar à lista tal como estava.
 */
export function PageHeader({
  title, back, meta, actions, nav, muted = false,
}: {
  title: ReactNode;
  back?: { href: string; label: string; listKey?: string };
  meta?: ReactNode;
  actions?: ReactNode;
  nav?: ReactNode;
  /** Título esbatido, por exemplo para equipamento que já não faz parte da coleção. */
  muted?: boolean;
}) {
  return (
    <header className="mb-8 grid gap-3 md:mb-10">
      {(back || nav) && (
        <div className="flex min-h-8 items-center justify-between gap-4">
          {back ? (
            <a href={back.href} data-back-key={back.listKey}
              className="-ml-0.5 inline-flex items-center gap-1 text-sm text-quiet underline-offset-4 hover:text-ink hover:underline">
              <ChevronLeft className="size-4" aria-hidden="true" /> {back.label}
            </a>
          ) : <span />}
          {nav}
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-[48rem]">
          <h1 className={cn('text-[1.75rem] leading-[1.15] font-[460] tracking-[-0.025em] [overflow-wrap:anywhere] md:text-[2.125rem]',
            muted && 'text-quiet')}>
            {title}
          </h1>
          {meta && <div className="mt-1.5 text-[14px] leading-snug text-quiet">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 empty:hidden">{actions}</div>}
      </div>
    </header>
  );
}

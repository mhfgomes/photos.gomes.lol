import type { ReactNode } from 'react';

/** Página em branco com marcas de corte: o lugar onde a primeira fotografia vai ficar. */
export function EmptyPage({ title, children }: { title: string; children?: ReactNode }) {
  const mark = 'absolute bg-ink';
  return (
    <section className="grid min-h-[62svh] place-items-center py-10">
      <div className="w-full max-w-[34rem]">
        <div className="relative aspect-[3/2] w-full" aria-hidden="true">
          {/* Marcas de corte nos quatro cantos, afastadas da área da imagem. */}
          {[
            'top-0 left-0', 'top-0 right-0 -scale-x-100', 'bottom-0 left-0 -scale-y-100', 'bottom-0 right-0 -scale-100',
          ].map((corner) => (
            <span key={corner} className={`absolute ${corner} size-0`}>
              <span className={`${mark} -top-px -left-7 h-px w-5`} />
              <span className={`${mark} -top-7 -left-px h-5 w-px`} />
            </span>
          ))}
          <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_11px,var(--rule)_11px_12px)] opacity-60" />
        </div>
        <div className="mt-10 max-w-[44ch]">
          <h2 className="text-[15px] font-medium">{title}</h2>
          <div className="mt-1 text-quiet">{children}</div>
        </div>
      </div>
    </section>
  );
}

import type { ReactNode } from 'react';

/** Barra de ações que acompanha o formulário ao fazer scroll, para guardar sem voltar ao fundo. */
export function FormActions({ children, message }: { children: ReactNode; message?: string }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 border-t bg-background/92 px-5 py-3 backdrop-blur-sm sm:mx-0 sm:px-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-3 [&>a]:flex-1 [&>button]:flex-1 sm:[&>a]:flex-none sm:[&>button]:flex-none">
        {children}
        <p aria-live="polite" className="basis-full text-sm text-danger empty:hidden sm:ml-2 sm:basis-auto">{message}</p>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { photoCount, photoImage, slugify, type Category } from '@/lib/photo';
import { ConfirmSubmit } from './ConfirmSubmit';

export interface CategorySummary extends Category {
  total: number;
  published: number;
  cover: { id: string; width: number; height: number } | null;
}

function Cover({ cover }: { cover: CategorySummary['cover'] }) {
  return (
    <span className="flex size-16 shrink-0 items-center justify-center bg-mat p-1.5 sm:size-20">
      {cover && (
        <img src={photoImage(cover.id, 'grelha', true)} alt="" loading="lazy" decoding="async"
          width={cover.width} height={cover.height} className="max-h-full max-w-full object-contain" />
      )}
    </span>
  );
}

function CategoryRow({ category }: { category: CategorySummary }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const inputRef = useRef<HTMLInputElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const inputId = `categoria-${category.id}`;
  const newSlug = slugify(name);

  useEffect(() => {
    if (editing) inputRef.current?.select();
    else if (wasEditing.current) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function cancel() {
    setName(category.name);
    setEditing(false);
  }

  const detail = category.total === 0
    ? 'Sem fotografias'
    : category.published === category.total
      ? `${photoCount(category.total)}, todas publicadas`
      : `${photoCount(category.total)}, ${category.published} ${category.published === 1 ? 'publicada' : 'publicadas'}`;

  return (
    <li className="flex items-center gap-4 py-4 sm:gap-6">
      <Cover cover={category.cover} />

      {editing ? (
        <form action="/admin/guardar" method="post" data-admin-save data-astro-reload className="grid min-w-0 flex-1 gap-2"
          onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancel(); } }}>
          <input type="hidden" name="action" value="save-category" />
          <input type="hidden" name="id" value={category.id} />
          <Label htmlFor={inputId} className="sr-only">Novo nome para {category.name}</Label>
          <div className="flex flex-wrap gap-2">
            <Input ref={inputRef} id={inputId} name="name" value={name} maxLength={70} required
              aria-describedby={`${inputId}-endereco`}
              onChange={(event) => setName(event.target.value)} className="h-10 min-w-0 flex-1 basis-48 text-[17px] font-medium" />
            <Button type="submit" size="lg" disabled={!newSlug || name.trim() === category.name}>Guardar nome</Button>
            <Button type="button" variant="ghost" size="lg" onClick={cancel}>Cancelar</Button>
          </div>
          <p id={`${inputId}-endereco`} className="truncate text-[13px] text-quiet">
            {newSlug ? <>O endereço passa a ser /categoria/{newSlug}</> : 'O nome precisa de letras ou números.'}
          </p>
        </form>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] leading-snug font-medium tracking-[-0.01em]">{category.name}</p>
            <p className="mt-0.5 truncate text-[13px] text-quiet">
              {category.total > 0
                ? <a href={`/admin?categoria=${category.slug}`} className="underline-offset-4 hover:text-ink hover:underline">{detail}</a>
                : detail}
            </p>
            <p className="truncate text-[13px] text-quiet">
              {category.published > 0
                ? <a href={`/categoria/${category.slug}`} className="underline-offset-4 hover:text-ink hover:underline">/categoria/{category.slug}</a>
                : <>/categoria/{category.slug}</>}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button ref={editButton} type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}
              aria-label={`Mudar o nome de ${category.name}`}>
              <Pencil aria-hidden="true" /> <span className="hidden sm:inline">Mudar nome</span>
            </Button>
            {category.total > 0 ? (
              <Button type="button" variant="ghost" size="sm" disabled aria-describedby="remover-nota"
                aria-label={`Remover ${category.name}`}>
                <Trash2 aria-hidden="true" /> <span className="hidden sm:inline">Remover</span>
              </Button>
            ) : (
              <ConfirmSubmit
                fields={{ action: 'delete-category', id: category.id }}
                title={`Remover a categoria «${category.name}»?`}
                description="Deixa de aparecer na navegação da galeria. Não tem fotografias associadas."
                confirmLabel="Remover categoria"
              >
                <Button type="button" variant="ghost" size="sm" aria-label={`Remover ${category.name}`}
                  className="text-quiet hover:text-danger">
                  <Trash2 aria-hidden="true" /> <span className="hidden sm:inline">Remover</span>
                </Button>
              </ConfirmSubmit>
            )}
          </div>
        </>
      )}
    </li>
  );
}

export function CategoryManager({ categories }: { categories: CategorySummary[] }) {
  const [name, setName] = useState('');
  const slug = slugify(name);

  return (
    <div className="grid gap-12">
      <form action="/admin/guardar" method="post" data-admin-save data-astro-reload aria-labelledby="nova-categoria-titulo"
        className="grid gap-3 rounded-md border bg-card p-5 sm:p-6">
        <input type="hidden" name="action" value="save-category" />
        <h2 id="nova-categoria-titulo" className="text-[15px] font-medium">Nova categoria</h2>
        <Label htmlFor="nova-categoria" className="sr-only">Nome da nova categoria</Label>
        <div className="flex flex-wrap gap-2">
          <Input id="nova-categoria" name="name" maxLength={70} required placeholder="Por exemplo, Viagens"
            value={name} onChange={(event) => setName(event.target.value)} aria-describedby="nova-categoria-endereco"
            className="h-10 min-w-0 flex-1 basis-56 text-[15px]" />
          <Button type="submit" size="lg" disabled={!slug}><Plus aria-hidden="true" /> Criar categoria</Button>
        </div>
        <p id="nova-categoria-endereco" className="text-[13px] text-quiet">
          {slug ? <>Fica em /categoria/{slug}</> : 'O endereço público é criado a partir do nome.'}
        </p>
      </form>

      <section aria-labelledby="lista-categorias">
        <h2 id="lista-categorias" className="sr-only">Lista de categorias</h2>
        {categories.length > 0 ? (
          <>
            <ul className="divide-y border-y">
              {categories.map((category) => <CategoryRow key={category.id} category={category} />)}
            </ul>
            {categories.some(({ total }) => total > 0) && (
              <p id="remover-nota" className="mt-4 text-[13px] text-quiet">
                Só é possível remover categorias sem fotografias. Move-as para outra categoria ou apaga-as primeiro.
              </p>
            )}
          </>
        ) : (
          <p className="border-y py-8 text-quiet">Ainda não há categorias. Cria a primeira acima.</p>
        )}
      </section>
    </div>
  );
}

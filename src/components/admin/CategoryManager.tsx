import { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { photoCount, photoImage, slugify, type Category } from '@/lib/photo';
import { EmptyState, hint } from './admin-ui';
import { ConfirmSubmit } from './ConfirmSubmit';
import { useDirty } from './use-dirty';

export interface CategorySummary extends Category {
  total: number;
  published: number;
  cover: { id: string; width: number; height: number } | null;
}

/** A fotografia mais recente da categoria, na mesma moldura que as capas do equipamento. */
function Cover({ cover }: { cover: CategorySummary['cover'] }) {
  return (
    <span aria-hidden="true" className="relative block size-12 shrink-0 bg-mat sm:size-14">
      {cover && (
        <img src={photoImage(cover.id, 'grelha', true)} alt="" loading="lazy" decoding="async"
          width={cover.width} height={cover.height}
          className="absolute inset-0 m-auto h-auto max-h-[86%] w-auto max-w-[86%]" />
      )}
    </span>
  );
}

function RenameForm({ category, onCancel }: { category: CategorySummary; onCancel: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(category.name);
  const { guard } = useDirty(formRef, `o nome de «${category.name}»`);
  const inputId = `categoria-${category.id}`;
  const newSlug = slugify(name);
  const cancel = () => void guard(onCancel);

  useEffect(() => inputRef.current?.select(), []);

  return (
    <form ref={formRef} action="/admin/guardar" method="post" data-admin-save data-astro-reload className="grid min-w-0 flex-1 gap-1.5"
      onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancel(); } }}>
      <input type="hidden" name="action" value="save-category" />
      <input type="hidden" name="id" value={category.id} />
      <Label htmlFor={inputId} className="sr-only">Novo nome para {category.name}</Label>
      <div className="flex flex-wrap gap-2">
        <Input ref={inputRef} id={inputId} name="name" value={name} maxLength={70} required
          aria-describedby={`${inputId}-endereco`}
          onChange={(event) => setName(event.target.value)} className="min-w-0 flex-1 basis-48 text-[16px] font-medium" />
        <Button type="submit" disabled={!newSlug || name.trim() === category.name}>Guardar nome</Button>
        <Button type="button" variant="ghost" onClick={cancel}>Cancelar</Button>
      </div>
      <p id={`${inputId}-endereco`} className={`truncate ${hint}`}>
        {newSlug ? <>O endereço passa a ser /categoria/{newSlug}</> : 'O nome precisa de letras ou números.'}
      </p>
    </form>
  );
}

function CategoryRow({ category }: { category: CategorySummary }) {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  useEffect(() => {
    if (!editing && wasEditing.current) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const detail = category.total === 0
    ? 'Sem fotografias'
    : category.published === category.total
      ? `${photoCount(category.total)}, todas publicadas`
      : `${photoCount(category.total)}, ${category.published} ${category.published === 1 ? 'publicada' : 'publicadas'}`;

  return (
    <li className="flex items-center gap-3 py-2 sm:gap-4">
      <Cover cover={category.cover} />

      {editing ? <RenameForm category={category} onCancel={() => setEditing(false)} /> : (
        <>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="truncate text-[16px] leading-snug font-medium tracking-[-0.01em]">{category.name}</p>
            <p className="flex flex-wrap gap-x-3 text-[13px] leading-snug text-quiet">
              <span className="num">
                {category.total > 0
                  ? <a href={`/admin?categoria=${category.slug}`} className="underline-offset-4 hover:text-ink hover:underline">{detail}</a>
                  : detail}
              </span>
              <span className="min-w-0 truncate">
                {category.published > 0
                  ? <a href={`/categoria/${category.slug}`} target="_blank" rel="noopener" className="underline-offset-4 hover:text-ink hover:underline">/categoria/{category.slug}</a>
                  : <>/categoria/{category.slug}</>}
              </span>
            </p>
          </div>
          <div className="-mr-2 flex shrink-0 items-center">
            <Button ref={editButton} type="button" variant="ghost" size="sm" className="text-quiet" onClick={() => setEditing(true)}
              aria-label={`Mudar o nome de ${category.name}`}>
              <Pencil aria-hidden="true" /> <span className="hidden sm:inline">Mudar nome</span>
            </Button>
            {category.total > 0 ? (
              <Button type="button" variant="ghost" size="sm" className="text-quiet" disabled aria-describedby="remover-nota"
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
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState('');
  const slug = slugify(name);
  useDirty(formRef, 'a categoria nova');

  return (
    <div className="grid gap-8">
      <form ref={formRef} action="/admin/guardar" method="post" data-admin-save data-astro-reload aria-labelledby="nova-categoria-titulo">
        <input type="hidden" name="action" value="save-category" />
        <h2 id="nova-categoria-titulo" className="sr-only">Nova categoria</h2>
        <div className="flex flex-wrap gap-2 border-y py-3">
          <Label htmlFor="nova-categoria" className="sr-only">Nome da nova categoria</Label>
          <Input id="nova-categoria" name="name" maxLength={70} required placeholder="Nome da nova categoria, por exemplo Viagens"
            value={name} onChange={(event) => setName(event.target.value)} aria-describedby="nova-categoria-endereco"
            className="min-w-0 flex-1 basis-56 md:max-w-md" />
          <Button type="submit" disabled={!slug} className="flex-1 sm:flex-none"><Plus aria-hidden="true" /> Criar categoria</Button>
        </div>
        <p id="nova-categoria-endereco" className={`mt-3 ${hint}`}>
          {slug ? <>Fica em /categoria/{slug}</> : 'O endereço público é criado a partir do nome.'}
        </p>
      </form>

      <section aria-labelledby="lista-categorias">
        <div className="mb-1 flex min-h-9 items-center">
          <h2 id="lista-categorias" className="text-[15px] font-medium">
            Categorias <span className="num font-normal text-quiet">{categories.length}</span>
          </h2>
        </div>
        {categories.length > 0 ? (
          <>
            <ul className="divide-y border-y">
              {categories.map((category) => <CategoryRow key={category.id} category={category} />)}
            </ul>
            {categories.some(({ total }) => total > 0) && (
              <p id="remover-nota" className={`mt-3 ${hint}`}>
                Só é possível remover categorias sem fotografias. Move-as para outra categoria ou apaga-as primeiro.
              </p>
            )}
          </>
        ) : (
          <EmptyState title="Ainda não há categorias.">
            <p>Cria a primeira acima. As fotografias precisam de uma categoria para poderem ser adicionadas.</p>
          </EmptyState>
        )}
      </section>
    </div>
  );
}

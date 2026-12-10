import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { photoCount, type Category } from '@/lib/photo';
import { ConfirmSubmit } from './ConfirmSubmit';

function CategoryRow({ category, count }: { category: Category; count: number }) {
  const [name, setName] = useState(category.name);
  const changed = name.trim() !== category.name;
  return (
    <li className="flex items-center gap-2 py-2">
      <form action="/admin/guardar" method="post" className="flex min-w-0 flex-1 items-center gap-2">
        <input type="hidden" name="action" value="save-category" />
        <input type="hidden" name="id" value={category.id} />
        <Label htmlFor={`categoria-${category.id}`} className="sr-only">Nome de {category.name}</Label>
        <Input id={`categoria-${category.id}`} name="name" value={name} maxLength={70} required
          onChange={(event) => setName(event.target.value)} className="min-w-0 flex-1" />
        {changed ? (
          <Button type="submit" size="sm">Guardar</Button>
        ) : (
          <span className="w-24 shrink-0 text-right text-[13px] text-muted-foreground num">{photoCount(count)}</span>
        )}
      </form>
      {count > 0 ? (
        <Button type="button" variant="ghost" size="icon" disabled title="Move ou apaga as fotografias desta categoria antes de a remover"
          aria-label={`Remover ${category.name} (tem fotografias)`}>
          <Trash2 aria-hidden="true" />
        </Button>
      ) : (
        <ConfirmSubmit
          fields={{ action: 'delete-category', id: category.id }}
          title={`Remover a categoria «${category.name}»?`}
          description="A categoria deixa de aparecer na galeria. Não tem fotografias associadas."
          confirmLabel="Remover categoria"
        >
          <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${category.name}`}
            className="text-muted-foreground hover:text-destructive">
            <Trash2 aria-hidden="true" />
          </Button>
        </ConfirmSubmit>
      )}
    </li>
  );
}

export function CategoryManager({ categories, counts }: { categories: Category[]; counts: Record<string, number> }) {
  return (
    <section aria-labelledby="categorias">
      <h2 id="categorias" className="text-sm font-medium">Categorias</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">Aparecem na navegação da galeria, por ordem alfabética.</p>
      {categories.length > 0 && (
        <ul className="mt-3 divide-y border-y">
          {categories.map((category) => (
            <CategoryRow key={category.id} category={category} count={counts[category.id] ?? 0} />
          ))}
        </ul>
      )}
      <form action="/admin/guardar" method="post" className="mt-5 grid gap-2">
        <input type="hidden" name="action" value="save-category" />
        <Label htmlFor="nova-categoria">Nova categoria</Label>
        <div className="flex gap-2">
          <Input id="nova-categoria" name="name" maxLength={70} required placeholder="Por exemplo, Viagens" />
          <Button type="submit" variant="outline">Criar</Button>
        </div>
      </form>
    </section>
  );
}

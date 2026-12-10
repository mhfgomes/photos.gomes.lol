import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { technicalFields, type Category, type Photo, type TechnicalField } from '@/lib/photo';

export type PhotoValues = Record<'title' | 'category' | 'caption' | 'alt' | TechnicalField, string> & {
  status: 'draft' | 'published';
};

export function initialValues(photo?: Photo): PhotoValues {
  return {
    title: photo?.title ?? '',
    category: photo?.category_id ?? '',
    caption: photo?.caption ?? '',
    alt: photo?.alt ?? '',
    camera: photo?.camera ?? '',
    lens: photo?.lens ?? '',
    aperture: photo?.aperture ?? '',
    focal_length: photo?.focal_length ?? '',
    shutter: photo?.shutter ?? '',
    iso: photo?.iso ?? '',
    status: photo?.status === 'published' ? 'published' : 'draft',
  };
}

const hint = 'text-[13px] leading-snug text-quiet';

/** Um grupo do formulário: título e nota à esquerda em ecrãs largos, campos à direita. */
function Group({ id, title, note, children }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id}
      className="grid gap-x-10 gap-y-5 border-t pt-6 xl:grid-cols-[11rem_minmax(0,1fr)]">
      <div>
        <h2 id={id} className="text-[15px] font-medium">{title}</h2>
        {note && <p className={`mt-1 ${hint}`}>{note}</p>}
      </div>
      <div className="grid content-start gap-5">{children}</div>
    </div>
  );
}

export function PhotoFields({
  categories, values, onChange, idPrefix, autoFilled,
}: {
  categories: Category[];
  values: PhotoValues;
  onChange: <K extends keyof PhotoValues>(name: K, value: PhotoValues[K]) => void;
  idPrefix: string;
  autoFilled?: ReadonlySet<string>;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <div className="grid gap-10">
      <Group id={id('grupo-identificacao')} title="Identificação">
        <div className="grid gap-2">
          <Label htmlFor={id('title')}>Título</Label>
          <Input id={id('title')} name="title" required maxLength={120} value={values.title}
            className="h-11 text-[17px] font-medium tracking-[-0.01em]"
            onChange={(event) => onChange('title', event.target.value)} />
        </div>
        <div className="grid gap-2 sm:max-w-[18rem]">
          <Label htmlFor={id('category')}>Categoria</Label>
          <Select name="category" required value={values.category}
            onValueChange={(value) => onChange('category', value)}>
            <SelectTrigger id={id('category')} className="w-full"><SelectValue placeholder="Escolher categoria" /></SelectTrigger>
            <SelectContent>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Group>

      <Group id={id('grupo-texto')} title="Texto" note="Ambos são opcionais.">
        <div className="grid gap-2">
          <Label htmlFor={id('caption')}>Legenda</Label>
          <Textarea id={id('caption')} name="caption" rows={4} maxLength={3000} value={values.caption}
            aria-describedby={id('caption-hint')}
            onChange={(event) => onChange('caption', event.target.value)} />
          <p id={id('caption-hint')} className={hint}>Aparece por baixo da fotografia, na página da galeria.</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id('alt')}>Descrição da imagem</Label>
          <Input id={id('alt')} name="alt" maxLength={250} value={values.alt}
            aria-describedby={id('alt-hint')}
            onChange={(event) => onChange('alt', event.target.value)} />
          <p id={id('alt-hint')} className={hint}>Descreve o que se vê, para quem usa um leitor de ecrã.</p>
        </div>
      </Group>

      <Group id={id('grupo-ficha')} title="Ficha técnica" note="Preenchida a partir do EXIF quando a imagem o tem. Os campos vazios não aparecem na galeria.">
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          {technicalFields.map(([name, label]) => (
            <div key={name} className="grid gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor={id(name)}>{label}</Label>
                {autoFilled?.has(name) && values[name] && <span className="text-xs text-quiet">Do EXIF</span>}
              </div>
              <Input id={id(name)} name={name} maxLength={150} value={values[name]} className="num"
                onChange={(event) => onChange(name, event.target.value)} />
            </div>
          ))}
        </div>
      </Group>

      <Group id={id('grupo-visibilidade')} title="Visibilidade">
        <RadioGroup name="status" value={values.status} aria-labelledby={id('grupo-visibilidade')} className="gap-3 sm:grid-cols-2"
          onValueChange={(value) => onChange('status', value as PhotoValues['status'])}>
          {([
            ['draft', 'Rascunho', 'Só aparece neste painel.'],
            ['published', 'Publicada', 'Aparece na galeria e na categoria.'],
          ] as const).map(([value, label, description]) => (
            <Label key={value} htmlFor={id(`status-${value}`)}
              className="cursor-pointer items-start gap-3 rounded-md border bg-card p-4 font-normal transition-colors hover:border-quiet has-[[data-state=checked]]:border-ink has-[[data-state=checked]]:shadow-[inset_0_0_0_1px_var(--ink)]">
              <RadioGroupItem value={value} id={id(`status-${value}`)} className="mt-0.5" />
              <span className="grid gap-1 leading-snug">
                <span className="font-medium">{label}</span>
                <span className={hint}>{description}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
      </Group>
    </div>
  );
}

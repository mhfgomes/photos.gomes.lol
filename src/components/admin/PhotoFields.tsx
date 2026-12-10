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

const hint = 'text-[13px] text-muted-foreground';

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
    <div className="grid gap-8">
      <div className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <div className="grid gap-2">
            <Label htmlFor={id('title')}>Título</Label>
            <Input id={id('title')} name="title" required maxLength={120} value={values.title}
              onChange={(event) => onChange('title', event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={id('category')}>Categoria</Label>
            <Select name="category" required value={values.category}
              onValueChange={(value) => onChange('category', value)}>
              <SelectTrigger id={id('category')}><SelectValue placeholder="Escolher" /></SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor={id('caption')}>Legenda</Label>
          <Textarea id={id('caption')} name="caption" rows={4} maxLength={3000} value={values.caption}
            onChange={(event) => onChange('caption', event.target.value)} />
          <p className={hint}>Aparece por baixo da fotografia. Opcional.</p>
        </div>

        <div className="grid gap-2">
          <Label htmlFor={id('alt')}>Descrição da imagem</Label>
          <Input id={id('alt')} name="alt" maxLength={250} value={values.alt}
            onChange={(event) => onChange('alt', event.target.value)} />
          <p className={hint}>Descreve o que se vê na fotografia para quem usa um leitor de ecrã.</p>
        </div>
      </div>

      <fieldset className="grid gap-4">
        <legend className="mb-4 text-sm font-medium">Ficha técnica</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {technicalFields.map(([name, label]) => (
            <div key={name} className="grid gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor={id(name)}>{label}</Label>
                {autoFilled?.has(name) && values[name] && <span className="text-xs text-muted-foreground">Do EXIF</span>}
              </div>
              <Input id={id(name)} name={name} maxLength={150} value={values[name]}
                onChange={(event) => onChange(name, event.target.value)} />
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-medium">Visibilidade</legend>
        <RadioGroup name="status" value={values.status} className="gap-2 sm:grid-cols-2"
          onValueChange={(value) => onChange('status', value as PhotoValues['status'])}>
          {([
            ['draft', 'Rascunho', 'Só aparece neste painel.'],
            ['published', 'Publicada', 'Aparece na galeria.'],
          ] as const).map(([value, label, description]) => (
            <Label key={value} htmlFor={id(`status-${value}`)}
              className="items-start gap-3 rounded-md border bg-card p-3 font-normal has-[[data-state=checked]]:border-ink">
              <RadioGroupItem value={value} id={id(`status-${value}`)} className="mt-0.5" />
              <span className="grid gap-1 leading-snug">
                <span className="font-medium">{label}</span>
                <span className={hint}>{description}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
      </fieldset>
    </div>
  );
}

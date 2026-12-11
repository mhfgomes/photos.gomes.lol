import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { technicalFields, type Album, type Photo, type TechnicalField } from '@/lib/photo';

export type PhotoValues = Record<'title' | 'album' | 'alt' | TechnicalField, string> & {
  status: 'draft' | 'published';
};

export function initialValues(photo?: Photo): PhotoValues {
  return {
    title: photo?.title ?? '',
    album: photo?.album_id ?? '',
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
  albums, values, onChange, idPrefix,
}: {
  albums: Pick<Album, 'id' | 'title' | 'category_name'>[];
  values: PhotoValues;
  onChange: <K extends keyof PhotoValues>(name: K, value: PhotoValues[K]) => void;
  idPrefix: string;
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
          <Label htmlFor={id('album')}>Álbum</Label>
          <Select name="album" required value={values.album}
            onValueChange={(value) => onChange('album', value)}>
            <SelectTrigger id={id('album')} className="w-full"><SelectValue placeholder="Escolher álbum" /></SelectTrigger>
            <SelectContent>
              {albums.map((album) => (
                <SelectItem key={album.id} value={album.id}>{album.title} · {album.category_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Group>

      <Group id={id('grupo-acessibilidade')} title="Acessibilidade">
        <div className="grid gap-2">
          <Label htmlFor={id('alt')}>Texto alternativo (opcional)</Label>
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
            ['draft', 'Oculta', 'Só aparece neste painel.'],
            ['published', 'Visível', 'Aparece na galeria quando o álbum é publicado.'],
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

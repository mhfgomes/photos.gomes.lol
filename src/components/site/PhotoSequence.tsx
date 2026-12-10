import { cn } from '@/lib/utils';
import { monthYear, orientation, photoImage, type Photo } from '@/lib/photo';

/**
 * Sequência de fotolivro: as fotos ao baixo alternam de margem, as verticais e quadradas seguidas
 * ficam lado a lado. Tudo numa grelha de 12 colunas; em ecrãs pequenos é uma só coluna.
 */

type Row = { kind: 'single'; photo: Photo } | { kind: 'pair'; photos: [Photo, Photo] };

function rows(photos: Photo[]) {
  const result: Row[] = [];
  for (let i = 0; i < photos.length; i += 1) {
    const photo = photos[i];
    const next = photos[i + 1];
    if (next && orientation(photo) !== 'landscape' && orientation(next) !== 'landscape') {
      result.push({ kind: 'pair', photos: [photo, next] });
      i += 1;
    } else {
      result.push({ kind: 'single', photo });
    }
  }
  return result;
}

const landscapeSpots = [
  'md:col-start-1 md:col-span-8',
  'md:col-start-5 md:col-span-8',
  'md:col-start-2 md:col-span-9',
  'md:col-start-4 md:col-span-7',
];
const portraitSpots = [
  'md:col-start-7 md:col-span-5',
  'md:col-start-2 md:col-span-5',
  'md:col-start-8 md:col-span-4',
  'md:col-start-3 md:col-span-4',
];

export function Caption({ photo, showCategory = true, className }: { photo: Photo; showCategory?: boolean; className?: string }) {
  const when = monthYear(photo.published_at);
  const detail = [showCategory ? photo.category_name : '', when].filter(Boolean).join(', ');
  return (
    <figcaption className={cn('mt-3 max-w-[38ch] text-[13px] leading-snug', className)}>
      <span className="font-medium text-ink group-hover:underline group-hover:underline-offset-4">{photo.title}</span>
      {detail && <span className="block text-quiet first-letter:uppercase">{detail}</span>}
    </figcaption>
  );
}

function Plate({ photo, className, eager, showCategory }: { photo: Photo; className?: string; eager?: boolean; showCategory: boolean }) {
  return (
    <a href={`/foto/${photo.slug}`} className={cn('group block min-w-0', className)}>
      <figure>
        <img
          src={photoImage(photo.id, 'grelha')}
          alt={photo.alt || photo.title}
          width={photo.width}
          height={photo.height}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="block h-auto w-full bg-mat"
        />
        <Caption photo={photo} showCategory={showCategory} />
      </figure>
    </a>
  );
}

export function PhotoSequence({ photos, showCategory = true, eagerCount = 0 }: { photos: Photo[]; showCategory?: boolean; eagerCount?: number }) {
  let landscape = 0;
  let portrait = 0;
  let seen = 0;

  return (
    <div className="grid grid-cols-1 gap-y-20 md:grid-cols-12 md:gap-x-6 md:gap-y-32 lg:gap-x-8 lg:gap-y-40">
      {rows(photos).map((row) => {
        if (row.kind === 'pair') {
          const [a, b] = row.photos;
          const eager = seen < eagerCount;
          seen += 2;
          return (
            <div key={a.id} className="grid grid-cols-1 gap-y-20 md:col-span-12 md:grid-cols-12 md:gap-x-6 lg:gap-x-8">
              <Plate photo={a} eager={eager} showCategory={showCategory} className="md:col-span-5 md:col-start-1" />
              <Plate photo={b} eager={eager} showCategory={showCategory} className="md:col-span-5 md:col-start-7 md:mt-24" />
            </div>
          );
        }
        const isLandscape = orientation(row.photo) === 'landscape';
        const spot = isLandscape
          ? landscapeSpots[landscape++ % landscapeSpots.length]
          : portraitSpots[portrait++ % portraitSpots.length];
        const eager = seen < eagerCount;
        seen += 1;
        return <Plate key={row.photo.id} photo={row.photo} eager={eager} showCategory={showCategory} className={spot} />;
      })}
    </div>
  );
}

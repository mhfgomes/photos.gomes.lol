import { cn } from '@/lib/utils';
import { monthYear, photoCount, photoImage, type AlbumSummary } from '@/lib/photo';

export function AlbumGallery({ albums, featured = false, showCategory = true }: {
  albums: AlbumSummary[];
  featured?: boolean;
  showCategory?: boolean;
}) {
  return (
    <ul className="grid gap-x-8 gap-y-14 md:grid-cols-2 md:gap-y-20">
      {albums.map(({ id, slug, title, total, cover, category_name, published_at }, index) => {
        if (!cover) return null;
        const lead = featured && index === 0;
        const detail = [showCategory ? category_name : '', monthYear(published_at), photoCount(total)].filter(Boolean).join(' · ');
        return (
          <li key={id} className={cn('min-w-0', lead && 'md:col-span-2')}>
            <a href={`/album/${slug}`} className="group block">
              <figure>
                <img src={photoImage(cover.id, lead ? 'detalhe' : 'grelha')} alt={cover.alt}
                  width={cover.width} height={cover.height} decoding="async" loading={index < 2 ? 'eager' : 'lazy'}
                  fetchPriority={lead ? 'high' : undefined}
                  className={cn('block bg-mat', lead ? 'h-auto max-h-[76svh] w-auto max-w-full' : 'aspect-[4/3] w-full object-contain')} />
                <figcaption className="mt-3 grid gap-1">
                  <span className="font-medium group-hover:underline group-hover:underline-offset-4">{title}</span>
                  <span className="text-[13px] text-quiet">{detail}</span>
                </figcaption>
              </figure>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

import { photoImage, type Photo } from '@/lib/photo';
import { Caption } from './PhotoSequence';

/** A fotografia mais recente, a abrir a página. */
export function LeadPlate({ photo }: { photo: Photo }) {
  return (
    <a href={`/foto/${photo.slug}`} className="group block">
      <figure className="grid grid-cols-1 gap-x-8 md:grid-cols-12 md:items-end">
        <div className="md:col-span-9">
          <img
            src={photoImage(photo.id, 'detalhe')}
            alt={photo.alt || photo.title}
            width={photo.width}
            height={photo.height}
            fetchPriority="high"
            decoding="async"
            className="plate-reveal block h-auto max-h-[80svh] w-auto max-w-full bg-mat"
          />
        </div>
        <Caption photo={photo} className="md:col-span-3" />
      </figure>
    </a>
  );
}

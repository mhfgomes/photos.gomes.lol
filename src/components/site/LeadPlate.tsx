import { photoImage, type Photo } from '@/lib/photo';
import { Caption } from './PhotoSequence';

/** A fotografia mais recente, a abrir a página. */
export function LeadPlate({ photo }: { photo: Photo }) {
  return (
    <div className="grid gap-x-8 md:grid-cols-12">
      <a href={`/foto/${photo.slug}`} className="group block min-w-0 md:col-span-9">
        <figure>
          <img
            src={photoImage(photo.id, 'detalhe')}
            alt={photo.alt || photo.title}
            width={photo.width}
            height={photo.height}
            fetchPriority="high"
            decoding="async"
            className="block h-auto max-h-[80svh] w-auto max-w-full bg-mat"
          />
          <Caption photo={photo} />
        </figure>
      </a>
    </div>
  );
}

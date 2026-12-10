import { monthYear, photoImage, technicalFields, type Photo } from '@/lib/photo';

type Link = Pick<Photo, 'slug' | 'title'> | null;

export function PhotoDetail({ photo, newer, older }: { photo: Photo; newer: Link; older: Link }) {
  const metadata = technicalFields.filter(([name]) => photo[name]);
  const when = monthYear(photo.published_at);

  return (
    <article>
      <div className="flex justify-center">
        <img
          src={photoImage(photo.id, 'detalhe')}
          alt={photo.alt || photo.title}
          width={photo.width}
          height={photo.height}
          fetchPriority="high"
          decoding="async"
          className="block h-auto max-h-[calc(100svh-9rem)] w-auto max-w-full bg-mat"
        />
      </div>

      <div className="mt-10 grid grid-cols-1 gap-y-12 md:mt-14 md:grid-cols-12 md:gap-x-8">
        <header className="md:col-span-6 lg:col-span-5">
          <h1 className="text-[clamp(1.5rem,2.6vw,2.125rem)] leading-tight font-[460] tracking-[-0.02em]">{photo.title}</h1>
          <p className="mt-1 text-quiet">
            <a href={`/categoria/${photo.category_slug}`} className="underline-offset-4 hover:text-ink hover:underline">
              {photo.category_name}
            </a>
            {when && <>, {when}</>}
          </p>
          {photo.caption && (
            <p className="mt-6 max-w-[62ch] text-[16px] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{photo.caption}</p>
          )}
        </header>

        {metadata.length > 0 && (
          <section className="md:col-span-5 md:col-start-8 lg:col-span-4 lg:col-start-9" aria-labelledby="ficha">
            <h2 id="ficha" className="text-[13px] font-medium">Ficha técnica</h2>
            <dl className="mt-3 text-[13px]">
              {metadata.map(([name, label]) => (
                <div key={name} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-4 border-t py-2">
                  <dt className="text-quiet">{label}</dt>
                  <dd className="num [overflow-wrap:anywhere]">{photo[name]}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>

      {(newer || older) && (
        <nav aria-label="Outras fotografias" className="mt-20 grid grid-cols-2 gap-6 border-t pt-5 text-[13px] md:mt-28">
          <div>
            {newer && (
              <a href={`/foto/${newer.slug}`} className="group inline-block max-w-[34ch]">
                <span className="block text-quiet">Anterior</span>
                <span className="font-medium group-hover:underline group-hover:underline-offset-4">{newer.title}</span>
              </a>
            )}
          </div>
          <div className="text-right">
            {older && (
              <a href={`/foto/${older.slug}`} className="group inline-block max-w-[34ch]">
                <span className="block text-quiet">Seguinte</span>
                <span className="font-medium group-hover:underline group-hover:underline-offset-4">{older.title}</span>
              </a>
            )}
          </div>
        </nav>
      )}
    </article>
  );
}

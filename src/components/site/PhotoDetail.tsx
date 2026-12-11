import type { ReactNode } from 'react';
import { equipmentPath, type EquipmentLink, type EquipmentPhotoNavigation } from '@/lib/equipment';
import { monthYear, photoImage, technicalFields, type Album, type Photo } from '@/lib/photo';

type Link = Pick<Photo, 'slug' | 'title'> | null;

const equipmentLinkClass = 'underline decoration-rule underline-offset-[3px] transition-colors hover:decoration-current';

function EquipmentAnchor({ item, children }: { item: EquipmentLink; children: ReactNode }) {
  return <a href={equipmentPath(item)} className={equipmentLinkClass}>{children}</a>;
}

export function PhotoDetail({ photo, newer, older, equipment, album }: {
  photo: Photo; newer: Link; older: Link; equipment: EquipmentPhotoNavigation; album: Pick<Album, 'slug' | 'title'> | null;
}) {
  // Câmara e objetiva: o texto EXIF manda; em branco, vale o nome do equipamento associado.
  const linkedGear = { camera: equipment.camera, lens: equipment.lens } as const;
  const metadata = technicalFields
    .map(([name, label]) => {
      const item = name === 'camera' || name === 'lens' ? linkedGear[name] : undefined;
      return { name, label, value: photo[name] || item?.name || '', item };
    })
    .filter(({ value }) => value);
  const { accessories, back } = equipment;
  const when = monthYear(photo.published_at);
  const hasSheet = metadata.length > 0 || accessories.length > 0;

  return (
    <article>
      {(album || back) && (
        <nav aria-label="Voltar" className="-mt-4 mb-6 flex flex-wrap gap-x-6 text-[13px] text-quiet md:-mt-6">
          {album && <a href={`/album/${album.slug}`} className="inline-flex max-w-full items-center gap-2 py-1 underline-offset-4 hover:text-ink hover:underline">
            <span aria-hidden="true">←</span> <span className="truncate">{album.title}</span>
          </a>}
          {back && <a href={equipmentPath(back)} className="group inline-flex max-w-full items-center gap-2 py-1 hover:text-ink">
            <span aria-hidden="true" className="inline-block transition-transform group-hover:-translate-x-0.5">←</span>
            <span className="truncate underline-offset-4 group-hover:underline">{back.name}</span>
          </a>}
        </nav>
      )}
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
        </header>

        {hasSheet && (
          <section className="md:col-span-5 md:col-start-8 lg:col-span-4 lg:col-start-9" aria-labelledby="ficha">
            <h2 id="ficha" className="text-[13px] font-medium">Ficha técnica</h2>
            <dl className="mt-3 text-[13px]">
              {metadata.map(({ name, label, value, item }) => (
                <div key={name} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-4 border-t py-2">
                  <dt className="text-quiet">{label}</dt>
                  <dd className="num [overflow-wrap:anywhere]">
                    {item ? <EquipmentAnchor item={item}>{value}</EquipmentAnchor> : value}
                  </dd>
                </div>
              ))}
              {accessories.length > 0 && (
                <div className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-4 border-t py-2">
                  <dt className="text-quiet">{accessories.length === 1 ? 'Acessório' : 'Acessórios'}</dt>
                  <dd className="[overflow-wrap:anywhere]">
                    <ul>
                      {accessories.map((item) => (
                        <li key={item.id}><EquipmentAnchor item={item}>{item.name}</EquipmentAnchor></li>
                      ))}
                    </ul>
                  </dd>
                </div>
              )}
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

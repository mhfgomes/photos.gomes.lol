import { parse } from 'exifr';
import { maxOriginalBytes } from './photo';

export function validateOriginal(file: File) {
  if (file.size > maxOriginalBytes) throw new Error('Escolhe uma imagem com até 45 MB.');
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 150) : '';
}

export async function readTechnicalFields(file: File) {
  validateOriginal(file);
  const exif = await parse(file, {
    pick: ['Make', 'Model', 'LensModel', 'FNumber', 'FocalLength', 'ExposureTime', 'ISO'],
    gps: false,
  }).catch(() => undefined);

  if (!exif) return {};

  const make = clean(exif.Make);
  const model = clean(exif.Model);
  const camera = model.toLowerCase().startsWith(make.toLowerCase())
    ? model : [make, model].filter(Boolean).join(' ');
  const exposure = Number(exif.ExposureTime);

  return {
    camera: clean(camera),
    lens: clean(exif.LensModel),
    aperture: exif.FNumber > 0 ? `ƒ/${exif.FNumber}` : '',
    focal_length: exif.FocalLength > 0 ? `${exif.FocalLength} mm` : '',
    shutter: exposure > 0 && exposure < 1 ? `1/${Math.round(1 / exposure)} s`
      : exposure >= 1 ? `${exposure} s` : '',
    iso: exif.ISO > 0 ? String(exif.ISO) : '',
  };
}

function webp(bitmap: ImageBitmap, limit: number, quality: number) {
  const ratio = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Este browser não conseguiu preparar a imagem.');

  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.type === 'image/webp') resolve(blob);
      else reject(new Error('Este browser não conseguiu converter a imagem para WebP.'));
    }, 'image/webp', quality);
  });
}

export async function preparePhoto(file: File) {
  validateOriginal(file);
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Não foi possível abrir a imagem. Experimenta um ficheiro JPEG, PNG ou WebP.');
  });
  try {
    const grelha = await webp(bitmap, 800, 0.81);
    const detalhe = await webp(bitmap, 2200, 0.87);
    return { grelha, detalhe };
  } finally {
    bitmap.close();
  }
}

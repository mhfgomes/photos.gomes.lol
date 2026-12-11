import { equipmentSpecValueLimit, type EquipmentKind, type EquipmentSpec } from './equipment';

const wikipedia = 'https://en.wikipedia.org';
const wikiHeaders = { 'User-Agent': 'photos.gomes.lol (equipment specifications; https://photos.gomes.lol)' };

const cameraFields = [
  [['sensor size'], 'Dimensões do sensor'],
  [['sensor type'], 'Tecnologia do sensor'],
  [['lens mount'], 'Montagem'],
  [['video recording'], 'Vídeo'],
  [['image processor'], 'Processador'],
] as const;
const lensFields = [
  [['lens mount'], 'Montagem'],
  [['focal length'], 'Distância focal'],
  [['image format'], 'Formato de imagem'],
  [['aperture (max/min)', 'maximum aperture'], 'Abertura'],
  [['close focus distance', 'minimum focus distance'], 'Distância mínima de focagem'],
  [['filter diameter'], 'Diâmetro do filtro'],
  [['lens-based stabilization'], 'Estabilização'],
] as const;
const accessoryFields = [
  [['max. load', 'maximum load', 'load capacity'], 'Carga máxima'],
  [['material'], 'Material'],
  [['battery', 'power supply'], 'Alimentação'],
  [['connectivity', 'data port'], 'Ligações'],
] as const;
const commonFields = [
  [['weight', 'mass'], 'Peso'],
  [['dimensions'], 'Dimensões'],
] as const;

function modelKey(name: string) {
  return name.normalize('NFKD').toLowerCase().replace(/\bnikon\s+nikkor\b/, 'nikkor').replace(/[^a-z0-9]/g, '');
}

async function infobox(response: Response) {
  const cells = new Map<string, string>();
  let heading = '';
  let value = '';
  const skip = { element(element: Element) { element.remove(); } };
  const table = new HTMLRewriter()
    .on('table.infobox tr', {
      element(row) {
        heading = '';
        value = '';
        row.onEndTag(() => {
          const label = cleanText(heading).toLowerCase();
          const data = cleanText(value);
          if (label && data && !cells.has(label)) cells.set(label, data);
        });
      },
    })
    .on('table.infobox tr > th', { text(chunk) { heading += chunk.text; } })
    .on('table.infobox tr > td', { text(chunk) { value += chunk.text; } })
    .on('table.infobox td br', { element() { value += ' · '; } })
    .on('table.infobox sup.reference', skip)
    .on('table.infobox style', skip);

  await table.transform(response).text();
  return cells;
}

function cleanText(text: string) {
  return text.replace(/\[\d+\]/g, '').replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&times;/g, '×').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

function specsFromInfobox(cells: Map<string, string>, kind: EquipmentKind) {
  if ((kind === 'camera' && ![...cells.keys()].some((key) => key.startsWith('sensor'))) ||
    (kind === 'lens' && !cells.has('focal length') && !cells.has('aperture (max/min)'))) return [];

  const specs: EquipmentSpec[] = [];
  if (kind === 'camera') {
    const sensor = cells.get('sensor') ?? cells.get('sensor size') ?? '';
    const format = sensor.match(/APS[-\s]?[CH]|full[-\s]frame|micro four thirds|four thirds|medium format|1-inch/i)?.[0];
    if (format) specs.push({ label: 'Formato do sensor', value: format.replace(/^full[-\s]frame$/i, 'Full frame') });
    const resolution = cells.get('maximum resolution') ?? cells.get('resolution') ?? '';
    const megapixels = resolution.match(/(\d+(?:[.,]\d+)?)\s*(?:(?:effective|efetivos?)\s+)?(?:megapixels?|MP)\b/i)?.[1];
    if (megapixels) {
      const number = Number(megapixels.replace(',', '.')).toLocaleString('pt-PT', { maximumFractionDigits: 2 });
      specs.push({ label: 'Resolução', value: `${number} MP` });
    }
  }
  const fields = kind === 'camera' ? cameraFields : kind === 'lens' ? lensFields : accessoryFields;
  for (const [keys, label] of [...fields, ...commonFields]) {
    const value = keys.map((key) => cells.get(key)).find(Boolean);
    if (value && value.length <= equipmentSpecValueLimit) specs.push({ label, value });
  }
  return specs;
}

export async function lookupEquipmentSpecs(name: string, kind: EquipmentKind) {
  const search = new URL('/w/rest.php/v1/search/page', wikipedia);
  search.search = new URLSearchParams({ q: name, limit: '6' }).toString();
  const options = { headers: wikiHeaders, signal: AbortSignal.timeout(8500), redirect: 'manual' as const };
  const response = await fetch(search, options);
  if (!response.ok) throw new Error(`Wikipedia search returned ${response.status}`);
  const { pages } = await response.json<{ pages: { title: string; key: string }[] }>();
  const key = modelKey(name);
  const matches = pages.filter((page) => modelKey(page.title) === key);
  if (matches.length !== 1) return null;

  const [match] = matches;
  const articleKey = encodeURIComponent(match.key);
  const article = await fetch(`${wikipedia}/w/rest.php/v1/page/${articleKey}/html`, options);
  if (article.status === 404) return null;
  if (!article.ok) throw new Error(`Wikipedia article returned ${article.status}`);

  const specs = specsFromInfobox(await infobox(article), kind);
  return specs.length > 0 ? {
    specs, title: match.title, sourceUrl: `${wikipedia}/wiki/${articleKey}`,
  } : null;
}

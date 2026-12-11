import { equipmentSpecLabelLimit, equipmentSpecLimit, equipmentSpecValueLimit, type EquipmentSpec } from './equipment';

export const specLabelKey = (label: string) => label.trim().toLocaleLowerCase('pt-PT');

export interface PastedSpecs {
  specs: EquipmentSpec[];
  /** Linhas ou entradas que não se conseguiram ler, com o motivo. */
  skipped: string[];
  format: 'json' | 'texto';
}

const headerLabels = new Set(['nome', 'name', 'label', 'especificacao', 'especificação', 'spec', 'campo', 'caracteristica', 'característica']);
const headerValues = new Set(['valor', 'value', 'valores']);

function clean(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

function checkPair(label: string, value: string, where: string): EquipmentSpec | string {
  if (!label || !value) return `${where}: falta o nome ou o valor.`;
  if (label.length > equipmentSpecLabelLimit) return `${where}: o nome tem mais de ${equipmentSpecLabelLimit} caracteres.`;
  if (value.length > equipmentSpecValueLimit) return `${where}: o valor tem mais de ${equipmentSpecValueLimit} caracteres.`;
  return { label, value };
}

function fromJson(text: string): PastedSpecs {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('O JSON é inválido. Confirma as aspas e as vírgulas, ou cola o texto como linhas «nome: valor».');
  }
  if (!data || typeof data !== 'object') {
    throw new Error('Usa um objeto de nomes e valores ou uma lista de pares label e value.');
  }
  const entries: unknown[] = Array.isArray(data)
    ? data
    : Object.entries(data).map(([label, value]) => ({ label, value }));
  const specs: EquipmentSpec[] = [];
  const skipped: string[] = [];
  entries.forEach((entry, index) => {
    const pair = entry as Partial<Record<'label' | 'value' | 'nome' | 'valor', unknown>> | null;
    const rawLabel = pair?.label ?? pair?.nome;
    const rawValue = pair?.value ?? pair?.valor;
    const label = typeof rawLabel === 'string' ? clean(rawLabel) : '';
    const value = typeof rawValue === 'string' ? clean(rawValue)
      : typeof rawValue === 'number' && Number.isFinite(rawValue) ? String(rawValue)
      : typeof rawValue === 'boolean' ? (rawValue ? 'Sim' : 'Não') : '';
    const result = checkPair(label, value, `Entrada ${index + 1}`);
    if (typeof result === 'string') skipped.push(result);
    else specs.push(result);
  });
  return { specs, skipped, format: 'json' };
}

/** Texto copiado de uma tabela (colunas separadas por tabulação) ou linhas «nome: valor». */
function fromLines(text: string): PastedSpecs {
  const specs: EquipmentSpec[] = [];
  const skipped: string[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const where = `Linha ${index + 1}`;
    let label = '';
    let value = '';
    if (raw.includes('\t')) {
      const cells = raw.split('\t').map(clean).filter(Boolean);
      const [first = '', ...rest] = cells;
      label = first;
      value = rest.join(' ');
    } else {
      const match = line.match(/^(.+?)\s*(?::|=|\s[–—-]\s)\s*(.+)$/);
      if (!match) {
        skipped.push(`${where}: separa o nome do valor com dois pontos ou uma tabulação.`);
        return;
      }
      label = clean(match[1]);
      value = clean(match[2]);
    }
    label = label.replace(/:$/, '').trim();
    // Cabeçalho de tabela («Nome | Valor»): ignora-se sem aviso.
    if (specs.length === 0 && headerLabels.has(label.toLocaleLowerCase('pt-PT')) && headerValues.has(value.toLocaleLowerCase('pt-PT'))) return;
    const result = checkPair(label, value, where);
    if (typeof result === 'string') skipped.push(result);
    else specs.push(result);
  });
  return { specs, skipped, format: 'texto' };
}

/** Lê especificações coladas: JSON, TSV de uma folha de cálculo ou linhas «nome: valor». */
export function parsePastedSpecs(text: string): PastedSpecs {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Cola as especificações primeiro.');
  const parsed = /^[[{]/.test(trimmed) ? fromJson(trimmed) : fromLines(trimmed);
  // Nomes repetidos no próprio texto: fica o primeiro.
  const seen = new Set<string>();
  const specs = parsed.specs.filter((spec) => {
    const key = specLabelKey(spec.label);
    if (seen.has(key)) {
      parsed.skipped.push(`«${spec.label}» aparece mais de uma vez; ficou o primeiro valor.`);
      return false;
    }
    seen.add(key);
    return true;
  });
  if (!specs.length) {
    throw new Error(parsed.skipped[0] ?? 'Não foi possível ler nenhuma especificação.');
  }
  if (specs.length > equipmentSpecLimit * 4) throw new Error('O texto tem demasiadas linhas. Cola só a tabela de especificações.');
  return { ...parsed, specs };
}

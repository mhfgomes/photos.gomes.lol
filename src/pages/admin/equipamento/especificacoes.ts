import type { APIRoute } from 'astro';
import { equipmentKinds, equipmentNameLimit } from '../../../lib/equipment';
import { lookupEquipmentSpecs } from '../../../lib/equipment-lookup';

export const GET: APIRoute = async ({ url }) => {
  const name = url.searchParams.get('nome')?.trim() ?? '';
  const kind = equipmentKinds.find(({ value }) => value === url.searchParams.get('tipo'));
  if (name.length < 3 || name.length > equipmentNameLimit || !kind) {
    return Response.json({ error: 'Indica o tipo e o nome completo do equipamento.' }, { status: 400 });
  }

  try {
    return Response.json({ result: await lookupEquipmentSpecs(name, kind.value) });
  } catch (error) {
    console.error('Equipment specification lookup failed', error);
    return Response.json({ error: 'A pesquisa está indisponível. Tenta novamente mais tarde.' }, { status: 503 });
  }
};

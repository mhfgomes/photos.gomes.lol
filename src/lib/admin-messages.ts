// Mensagens de resultado do painel, passadas pela query string depois de um POST.

export const savedMessages: Record<string, string> = {
  '1': 'Alterações guardadas.',
  'foto-adicionada': 'Fotografia adicionada.',
  'foto-guardada': 'Alterações guardadas.',
  'foto-apagada': 'Fotografia apagada.',
  'categoria-criada': 'Categoria criada.',
  'categoria-renomeada': 'Nome da categoria alterado.',
  'categoria-removida': 'Categoria removida.',
};

export function flashFrom(url: URL) {
  const error = url.searchParams.get('erro')?.slice(0, 300) || null;
  const savedKey = url.searchParams.get('guardado');
  const saved = savedKey === null ? null : savedMessages[savedKey] ?? savedMessages['1'];
  return { error, saved };
}

// Mensagens de resultado do painel, passadas pela query string depois de um POST.

export const savedMessages: Record<string, string> = {
  'album-criado': 'Álbum criado. Já podes adicionar fotografias.',
  'album-guardado': 'Álbum atualizado.',
  'album-apagado': 'Álbum apagado.',
  'fotos-album-adicionadas': 'Fotografias adicionadas ao álbum.',
  '1': 'Alterações guardadas.',
  'foto-adicionada': 'Fotografia adicionada.',
  'foto-guardada': 'Alterações guardadas.',
  'foto-apagada': 'Fotografia apagada.',
  'categoria-criada': 'Categoria criada.',
  'categoria-renomeada': 'Nome da categoria alterado.',
  'categoria-removida': 'Categoria removida.',
  'equipamento-adicionado': 'Equipamento adicionado.',
  'equipamento-guardado': 'Equipamento atualizado.',
  'equipamento-removido': 'Equipamento removido.',
  'equipamento-reordenado': 'Ordem do equipamento guardada.',
  'especificacoes-guardadas': 'Especificações guardadas.',
  'fotos-reordenadas': 'Ordem das fotos guardada.',
  'imagens-adicionadas': 'Fotos do equipamento adicionadas.',
  'fotografias-associadas': 'Fotografias associadas atualizadas.',
  'imagem-adicionada': 'Imagem do equipamento adicionada.',
  'imagem-atualizada': 'Informações da imagem atualizadas.',
  'imagem-removida': 'Imagem do equipamento removida.',
};

export function flashFrom(url: URL) {
  const error = url.searchParams.get('erro')?.slice(0, 300) || null;
  const savedKey = url.searchParams.get('guardado');
  const saved = savedKey === null ? null : savedMessages[savedKey] ?? savedMessages['1'];
  return { error, saved };
}

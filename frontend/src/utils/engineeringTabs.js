// Abas da tela de Engenharias. O servidor conta cada aba com os mesmos filtros que a tela usa para listar.
// Uma engenharia pode estar em mais de uma aba: uma avaliada que vence em 10 dias aparece em Avaliadas e em Vencendo.
export const ENGINEERING_TABS = [
  { key: 'all', label: 'Todas', filters: {} },
  { key: 'pending', label: 'Aguardando avaliação', filters: { avaliacao: 'pendente' } },
  { key: 'appraised', label: 'Avaliadas', filters: { avaliacao: 'avaliada' } },
  { key: 'expiring', label: 'Vencendo', filters: { validade: 'proximas' } },
  { key: 'expired', label: 'Vencidas', filters: { validade: 'vencidas' } },
  { key: 'archived', label: 'Arquivadas', filters: { situacao: 'arquivadas' } },
];

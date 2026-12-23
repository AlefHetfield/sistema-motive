// Abas da tela de Tarefas e filtros rápidos de "Minhas" e "Equipe".
export const TASK_TABS = [
  { key: 'day', label: 'Meu dia' },
  { key: 'mine', label: 'Minhas' },
  { key: 'team', label: 'Equipe', manager: true },
  { key: 'social', label: 'Redes sociais' },
  { key: 'done', label: 'Concluídas' },
];
export const TASK_FILTERS = [
  { key: 'important', label: 'Importantes' },
  { key: 'overdue', label: 'Atrasadas' },
  { key: 'waiting', label: 'Aguardando' },
  { key: 'delegated', label: 'Delegadas por mim', tab: 'team' },
];

// Aba e filtro pedidos pelo endereço (?view=...). Os nomes antigos continuam valendo para links já salvos.
export function readTaskView(params, manager) {
  const view = params.get('view');
  if (params.get('newProperty')) return { tab: 'social', filter: '' };
  if (['day', 'social', 'done'].includes(view)) return { tab: view, filter: '' };
  if (view === 'delegated' && manager) return { tab: 'team', filter: 'delegated' };
  const filter = ['important', 'overdue', 'waiting'].includes(view) ? view : '';
  // As tarefas de um cliente podem ser de qualquer pessoa.
  const team = manager && (view === 'team' || params.has('client'));
  return { tab: team ? 'team' : 'mine', filter };
}

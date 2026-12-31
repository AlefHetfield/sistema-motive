import { FOCUS } from './taskBoard.js';

// Abas da tela de Tarefas.
export const TASK_TABS = [
  { key: 'mine', label: 'Minhas' },
  { key: 'team', label: 'Equipe', manager: true },
  { key: 'social', label: 'Publicações' },
  { key: 'done', label: 'Concluídas' },
];

// Endereços de antes desta tela: continuam valendo nos links do Dashboard e nos já salvos.
const OLD_VIEWS = { day: 'today', overdue: 'late', waiting: 'waiting', important: 'important' };
const validFocus = value => (FOCUS[value] || ['today', 'later'].includes(value) || /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : '');

// O que o endereço pede: aba (?view), recorte (?show) e, na equipe, a pessoa (?person).
export function readTaskView(params, manager) {
  const view = params.get('view');
  const focus = validFocus(params.get('show'));
  const person = manager && Number(params.get('person')) || null;
  if (params.get('newProperty') || view === 'social') return { tab: 'social', focus, person: null };
  if (view === 'done') return { tab: 'done', focus, person };
  if (view === 'delegated' && manager) return { tab: 'team', focus: 'delegated', person: null };
  // As tarefas de um cliente podem ser de qualquer pessoa.
  if (manager && (view === 'team' || (params.has('client') && view !== 'mine' && !OLD_VIEWS[view]))) return { tab: 'team', focus, person };
  return { tab: 'mine', focus: OLD_VIEWS[view] || focus, person: null };
}

// O endereço de um lugar da tela, mantendo o cliente e a tarefa aberta.
export function taskViewParams(current, { tab, focus = '', person = null }) {
  const next = new URLSearchParams(current);
  ['view', 'show', 'person', 'mine', 'newProperty'].forEach(key => next.delete(key));
  // Com um cliente no endereço, "Minhas" precisa ser dita: sem nada, ele abre a equipe.
  if (tab !== 'mine' || next.has('client')) next.set('view', tab);
  if (focus) next.set('show', focus);
  if (person) next.set('person', String(person));
  return next;
}

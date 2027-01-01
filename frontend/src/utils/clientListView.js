// O que a página Clientes estava mostrando: aba, filtros, busca e ordem voltam quando a pessoa volta para a tela.
import { PATHS } from './clientPath.js';
import { CLIENT_TABS, EMPTY_FILTERS, quickFor, sortsFor } from './clientList.js';
import { loadView, savedChoice, savedText, saveView } from './savedView.js';

const KEY = 'motive-clients-list';
const FIRST_SORTS = { active: 'progress', signed: 'signature', archived: 'signature' };
export const START_VIEW = { tab: 'active', query: '', filters: EMPTY_FILTERS, quick: '', phase: null, sorts: FIRST_SORTS };

/** Só o que ainda existe na tela vale: o resto volta ao começo. */
export function cleanListView(saved, money = true) {
  const tab = savedChoice(saved.tab, CLIENT_TABS.map(item => item.value), 'active');
  return {
    tab, query: savedText(saved.query),
    filters: Object.fromEntries(Object.keys(EMPTY_FILTERS).map(key => [key, savedText(saved.filters?.[key])])),
    quick: quickFor(tab, money).some(item => item.key === saved.quick) ? saved.quick : '',
    phase: Number.isInteger(saved.phase) && PATHS[tab]?.phases[saved.phase] ? saved.phase : null,
    sorts: Object.fromEntries(Object.entries(FIRST_SORTS).map(([key, first]) => [key, savedChoice(saved.sorts?.[key], sortsFor(key, money).map(item => item.value), first)])),
  };
}

export const loadListView = (storage, userId, money) => loadView(storage, KEY, userId, saved => cleanListView(saved, money));
export const saveListView = (storage, userId, view) => saveView(storage, KEY, userId, view);

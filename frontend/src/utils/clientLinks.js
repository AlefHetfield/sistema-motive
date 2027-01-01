import { CLIENT_STATUS_PHASES } from './clientStatus.js';

const TABS = ['active', 'signed', 'archived'];
const VIEW_PARAMS = ['tab', 'fase', 'mes', 'venda'];

// Endereço da tela de Clientes já filtrada: aba, fase do processo (posição), mês da assinatura e tipo. Sem nada no endereço, a
// tela voltaria com os filtros em que a pessoa a deixou: para a lista inteira, a aba vai escrita.
export function clientsLink({ tab, phase, month, sale } = {}) {
  const params = new URLSearchParams();
  if (tab) params.set('tab', tab);
  if (phase !== undefined) params.set('fase', String(phase + 1));
  if (month) params.set('mes', month);
  if (sale) params.set('venda', 'sim');
  return `/clients?${params.size ? params : 'tab=active'}`;
}

// O caminho de volta: o que o endereço pede, ou null quando não pede nada. Valores inválidos são ignorados.
export function readClientsLink(params) {
  if (!VIEW_PARAMS.some(name => params.has(name))) return null;
  const month = params.get('mes') || '';
  const phase = Number(params.get('fase')) - 1;
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'active';
  return {
    tab,
    phase: tab === 'active' && Number.isInteger(phase) && CLIENT_STATUS_PHASES[phase] ? phase : null,
    month: tab !== 'active' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : '',
    sale: params.get('venda') === 'sim' ? 'sim' : '',
  };
}

export function withoutClientsLink(params) {
  const next = new URLSearchParams(params);
  VIEW_PARAMS.forEach(name => next.delete(name));
  return next;
}

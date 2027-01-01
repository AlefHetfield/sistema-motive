// Busca, filtros, ordem e somas da página Clientes. Só regras: nada aqui fala com o servidor.
import { getClientCommissionBreakdown } from './clientCommission.js';
import { shortMoney } from './clientFormat.js';
import { clientNeedsAttention } from './clientStatus.js';
import { isStalledClient, stalledCount } from './clientStatusAge.js';
import { clientTab, pathStep, phaseAt, SCALES, stageDays } from './clientPath.js';
import { SIGNED_STAGE_IN_PROGRESS, signatureMonth, signedStageNeedsAttention, signedStageOrder } from './signedStage.js';

export const CLIENT_TABS = [{ value: 'active', label: 'Ativos' }, { value: 'signed', label: 'Assinados' }, { value: 'archived', label: 'Arquivados' }];
export const EMPTY_FILTERS = { responsavel: '', corretor: '', cidade: '', agencia: '', modalidade: '', venda: '', status: '', mes: '' };
export const FILTER_LABELS = { responsavel: 'Responsável', corretor: 'Corretor', cidade: 'Cidade', agencia: 'Agência', modalidade: 'Modalidade', venda: 'Venda', status: 'Etapa', mes: 'Assinatura' };
// Valor do filtro de etapa para assinados que ainda não têm etapa.
export const NO_STAGE = '__sem-etapa';

// Venda ainda não paga em que falta o valor da comissão, ou em que os descontos passam dela.
export const NEEDS_COMMISSION = 'completar';
function needsCommission(client) {
  if (client.venda !== true || client.comissaoPaga === true) return false;
  const { net, requiresReview } = getClientCommissionBreakdown(client);
  return net === null || requiresReview;
}

/** O que falta no cadastro para o processo andar. O valor só conta para quem vê valores. */
export const missingFields = (client, money = true) => [
  !client.propertyId && !String(client.imovel || '').trim() && 'imovel',
  money && !(Number(client.valorFinanciado) > 0) && 'valorFinanciado',
  !String(client.responsavel || '').trim() && 'responsavel',
].filter(Boolean);
const INCOMPLETE = { key: 'incomplete', label: 'Cadastro incompleto', hint: 'Sem imóvel, valor financiado ou responsável', hintWithoutMoney: 'Sem imóvel ou responsável', match: (client, money) => missingFields(client, money).length > 0 };

const owes = client => client.remuneracaoPaga !== true || (client.venda === true && client.comissaoPaga !== true);
// Atalhos de cada aba, um por vez. `money`: só para quem vê valores.
export const QUICK_FILTERS = {
  active: [
    { key: 'stalled', label: 'Parados', hint: 'Há 7 dias ou mais na mesma etapa', match: client => isStalledClient(client), alert: true },
    { key: 'attention', label: 'Aguardando ação', hint: 'Inconforme, aguardando reserva ou aguardando conformidade', match: clientNeedsAttention },
    { key: 'waiting', label: 'Em espera', hint: 'Atendimento pausado', match: client => Boolean(client.emEspera) },
    INCOMPLETE,
  ],
  signed: [
    { key: 'attention', label: 'Aguardando ação', hint: 'Exigência no registro ou garantia inconforme', match: signedStageNeedsAttention, alert: true },
    { key: 'progress', label: 'Em andamento', hint: 'Em registro no cartório ou com a garantia enviada ao banco', match: client => SIGNED_STAGE_IN_PROGRESS.includes(client.etapaPosAssinatura) },
    { key: 'owed', label: 'A receber', hint: 'Remuneração ou comissão ainda não paga', match: owes, money: true },
    INCOMPLETE,
  ],
  archived: [
    { key: 'owed', label: 'A receber', hint: 'Remuneração ou comissão ainda não paga', match: owes, money: true },
  ],
};

export const SORTS = {
  active: [
    { value: 'progress', label: 'Mais perto da assinatura' }, { value: 'oldest', label: 'Há mais tempo na etapa' }, { value: 'name', label: 'Nome' },
    { value: 'person', label: 'Responsável' }, { value: 'amount', label: 'Maior financiamento', money: true }, { value: 'newest', label: 'Cadastro mais recente' },
  ],
  signed: [
    { value: 'signature', label: 'Assinatura mais recente' }, { value: 'progress', label: 'Mais perto da chave' }, { value: 'oldest', label: 'Há mais tempo na etapa' },
    { value: 'name', label: 'Nome' }, { value: 'person', label: 'Responsável' }, { value: 'amount', label: 'Maior financiamento', money: true },
  ],
  archived: [
    { value: 'signature', label: 'Assinatura mais recente' }, { value: 'name', label: 'Nome' }, { value: 'person', label: 'Responsável' }, { value: 'amount', label: 'Maior financiamento', money: true },
  ],
};
export const sortsFor = (tab, money) => SORTS[tab].filter(sort => money || !sort.money);
export const quickFor = (tab, money) => QUICK_FILTERS[tab].filter(quick => money || !quick.money).map(({ hintWithoutMoney, ...quick }) => (money || !hintWithoutMoney ? quick : { ...quick, hint: hintWithoutMoney }));

// "joao" encontra "João".
export const searchable = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

function matchesQuery(client, query) {
  const term = searchable(query.trim());
  if (!term) return true;
  if ([client.nome, client.imovel, client.cidade, client.corretor, client.responsavel].some(value => searchable(value).includes(term))) return true;
  // CPF e WhatsApp só quando a busca é número: "CA0001" não acha quem tem 0001 no meio do CPF.
  const digits = /[a-z]/.test(term) ? '' : term.replace(/\D/g, '');
  return digits.length > 0 && [client.cpf, client.telefone].some(value => String(value || '').replace(/\D/g, '').includes(digits));
}

function matchesFilters(client, tab, filters) {
  const same = ['responsavel', 'corretor', 'cidade', 'agencia', 'modalidade'].every(key => !filters[key] || searchable(client[key]).trim() === searchable(filters[key]).trim());
  if (!same) return false;
  if (filters.venda === NEEDS_COMMISSION) { if (!needsCommission(client)) return false; }
  else if (filters.venda && Boolean(client.venda) !== (filters.venda === 'sim')) return false;
  if (filters.mes && tab !== 'active' && signatureMonth(client) !== filters.mes) return false;
  if (!filters.status) return true;
  if (tab === 'signed') return filters.status === NO_STAGE ? !client.etapaPosAssinatura : client.etapaPosAssinatura === filters.status;
  return tab !== 'active' || client.status === filters.status;
}

const text = value => String(value || '');
const byName = (a, b) => text(a.nome).localeCompare(text(b.nome), 'pt-BR');
const time = value => (value ? new Date(value).getTime() : 0);
// Quem acabou de mudar de etapa continua no lugar em que estava (`placedAs`) até a lista ser reordenada.
const placed = client => (client.placedAs ? { ...client, ...client.placedAs } : client);
const COMPARE = {
  progress: (a, b) => pathStep(placed(b)) - pathStep(placed(a)) || signedStageOrder(placed(b).etapaPosAssinatura) - signedStageOrder(placed(a).etapaPosAssinatura) || (stageDays(placed(b)) ?? -1) - (stageDays(placed(a)) ?? -1),
  oldest: (a, b) => (stageDays(placed(b)) ?? -1) - (stageDays(placed(a)) ?? -1),
  name: () => 0,
  // Sem responsável, no fim.
  person: (a, b) => Number(!a.responsavel) - Number(!b.responsavel) || text(a.responsavel).localeCompare(text(b.responsavel), 'pt-BR'),
  amount: (a, b) => (Number(b.valorFinanciado) || 0) - (Number(a.valorFinanciado) || 0),
  newest: (a, b) => time(b.createdAt) - time(a.createdAt),
  signature: (a, b) => time(b.dataAssinaturaContrato) - time(a.dataAssinaturaContrato),
};

/** Em espera vai sempre para o fim dos ativos. */
export function sortClients(clients, sort) {
  const compare = COMPARE[sort] || COMPARE.name;
  return [...clients].sort((a, b) => Number(Boolean(a.emEspera)) - Number(Boolean(b.emEspera)) || compare(a, b) || byName(a, b) || a.id - b.id);
}

/**
 * O que a página mostra. `shown`: a lista pronta; `total`: quantos há na aba; `phases` e `quick`: as contagens da régua e
 * dos atalhos (cada uma considera a outra, mas não a si mesma).
 */
export function clientView(clients, { tab, query = '', filters = EMPTY_FILTERS, quick = '', phase = null, sort, money = true }) {
  const inTab = clients.filter(client => clientTab(client) === tab);
  const base = inTab.filter(client => matchesFilters(client, tab, filters) && matchesQuery(client, query));
  const quickFilters = quickFor(tab, money);
  const chosen = quickFilters.find(item => item.key === quick);
  const inPhase = (client, index) => phaseAt(tab, pathStep(client)) === index;
  const candidates = chosen ? base.filter(client => chosen.match(client, money)) : base;
  const measure = list => (tab === 'signed' ? list.filter(signedStageNeedsAttention).length : stalledCount(list));
  const shown = phase === null || !SCALES[tab] ? candidates : candidates.filter(client => inPhase(client, phase));
  return {
    total: inTab.length,
    shown: sortClients(shown, sort),
    phases: (SCALES[tab]?.phases || []).map((item, index) => { const list = candidates.filter(client => inPhase(client, index)); return { ...item, count: list.length, alerts: measure(list) }; }),
    quick: quickFilters.map(({ match, ...item }) => ({ ...item, count: base.filter(client => match(client, money) && (phase === null || !SCALES[tab] || inPhase(client, phase))).length })),
  };
}

export const tabCounts = clients => clients.reduce((counts, client) => { counts[clientTab(client)] += 1; return counts; }, { active: 0, signed: 0, archived: 0 });

/** Financiamento somado e a remuneração estimada: 0,8%, com o FGTS limitado a R$ 200 mil. */
export function clientTotals(clients) {
  return clients.reduce((sum, client) => {
    const amount = Number(client.valorFinanciado) || 0;
    const base = text(client.modalidade).toUpperCase() === 'FGTS' ? Math.min(amount, 200000) : amount;
    return { financing: sum.financing + amount, remuneration: sum.remuneration + base * 0.008 };
  }, { financing: 0, remuneration: 0 });
}

/** Quanto é cada pagamento de um cliente, já escrito. A comissão é a líquida. */
export function paymentText(client, field) {
  if (field === 'remuneracaoPaga') { const { remuneration } = clientTotals([client]); return remuneration ? shortMoney(remuneration) : ''; }
  const { net, requiresReview } = getClientCommissionBreakdown(client);
  return net === null ? 'a informar' : requiresReview ? 'a revisar' : shortMoney(net);
}

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const monthLabel = value => (value ? `${MONTHS[Number(value.slice(5)) - 1]} de ${value.slice(0, 4)}` : 'Sem data de assinatura');

/** Os assinados por mês da assinatura, na ordem em que a lista já está. */
export function groupByMonth(clients) {
  const groups = new Map();
  clients.forEach(client => { const month = signatureMonth(client); groups.set(month, [...(groups.get(month) || []), client]); });
  return [...groups].map(([month, list]) => ({ key: month || 'sem-data', label: monthLabel(month), clients: list }));
}

/** As opções dos filtros, tiradas dos próprios clientes: a grafia mais usada de cada nome, sem repetir. */
export function filterOptions(clients, key) {
  const names = new Map();
  clients.forEach(client => {
    const name = text(key === 'mes' ? signatureMonth(client) : client[key]).trim();
    if (!name) return;
    const known = names.get(searchable(name)) || new Map();
    names.set(searchable(name), known.set(name, (known.get(name) || 0) + 1));
  });
  const values = [...names.values()].map(known => [...known].sort((a, b) => b[1] - a[1])[0][0]);
  return key === 'mes' ? values.sort().reverse() : values.sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
}

export const filterValueLabel = (key, value) => ({ venda: { sim: 'Com venda', [NEEDS_COMMISSION]: 'Comissão a completar' }[value] || 'Sem venda', mes: monthLabel(value), status: value === NO_STAGE ? 'Sem etapa' : value }[key] || value);

/** Outros clientes com o mesmo CPF, para avisar antes de cadastrar duas vezes. */
export function sameCpf(clients, cpf, id = null) {
  const digits = String(cpf || '').replace(/\D/g, '');
  return digits.length === 11 ? clients.filter(client => client.id !== id && String(client.cpf || '').replace(/\D/g, '') === digits) : [];
}

const LINK_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const nameWords = value => searchable(value).split(/[^a-z]+/).filter(word => word && !LINK_WORDS.has(word));
/** A mesma palavra, ou com uma letra a mais, a menos ou trocada: Luis e Luiz, Tiago e Thiago. Fernando e Fernanda não. */
function sameWord(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (a[start] && a[start] === b[start]) start += 1;
  if (a.length !== b.length) { const [short, long] = a.length < b.length ? [a, b] : [b, a]; return short.slice(start) === long.slice(start + 1); }
  return a.slice(start + 1) === b.slice(start + 1) && !(start === a.length - 1 && [a[start], b[start]].sort().join('') === 'ao');
}
/** O mesmo primeiro nome, e todas as palavras do nome mais curto aparecem no outro: "Ana Souza" e "Ana Paula de Sousa". */
function similarName(a, b) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 2 || !sameWord(short[0], long[0])) return false;
  let place = 0;
  return short.every(word => { while (place < long.length && !sameWord(word, long[place])) place += 1; place += 1; return place <= long.length; });
}
/** Clientes com nome parecido, para avisar antes de cadastrar a mesma pessoa duas vezes. */
export function similarNames(clients, name, id = null) {
  const words = nameWords(name);
  return words.length < 2 ? [] : clients.filter(client => client.id !== id && similarName(words, nameWords(client.nome)));
}

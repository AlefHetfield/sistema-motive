// Interessados: o que a lista mostra, em que ordem e com que palavras.
import { clientPropertyLabel } from './clientProperty.js';
import { isOpenStage, OPEN_STAGES, phoneDigits } from './leadOptions.js';
import { addTaskDays, taskDayDiff, taskShortDate, taskToday } from './taskDates.js';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const either = new Intl.ListFormat('pt-BR', { type: 'disjunction' });
const plain = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

/** "R$ 350 mil", "R$ 1,25 milhão"; valor quebrado aparece inteiro. */
export function roundMoney(value) {
  if (value >= 1e6 && value % 1e4 === 0) return `R$ ${decimal.format(value / 1e6)} ${value < 2e6 ? 'milhão' : 'milhões'}`;
  return value >= 1e3 && value < 1e6 && value % 1e3 === 0 ? `R$ ${value / 1e3} mil` : reais.format(value).replace(/\u00a0/g, ' ');
}

/** Para a tela: o valor não se separa do "R$" nem do "mil" na quebra de linha. */
export const unbroken = text => text.replace(/R\$ [\d.,]+(?: mil(?:hão|hões)?\b)?/g, money => money.replaceAll(' ', '\u00a0'));

export function formatPhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits && `(${digits}`;
  const number = digits.slice(2), cut = digits.length === 11 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${number.length > cut ? `${number.slice(0, cut)}-${number.slice(cut)}` : number}`;
}
/** O número como vai sendo digitado ou colado: "+55 19…" perde o 55. */
export const typePhone = value => formatPhone(phoneDigits(value) || value);
export const whatsappUrl = phone => `https://wa.me/55${phone}`;

/** O que a pessoa procura, em uma frase: "Casa ou sobrado com 3 quartos ou mais em Sumaré, até R$ 350 mil". '' sem nada informado. */
export function leadWish({ propertyTypes = [], cities = [], bedrooms, maxPrice }) {
  if (!propertyTypes.length && !cities.length && !bedrooms && !maxPrice) return '';
  const type = propertyTypes.length ? either.format(propertyTypes.map((item, index) => (index ? item.toLocaleLowerCase('pt-BR') : item))) : 'Imóvel';
  const where = [bedrooms && `com ${bedrooms} ${bedrooms === 1 ? 'quarto' : 'quartos'} ou mais`, cities.length && `em ${either.format(cities)}`].filter(Boolean);
  return `${[type, ...where].join(' ')}${maxPrice ? `${where.length ? ',' : ''} até ${roundMoney(maxPrice)}` : ''}`;
}
export const leadMoney = ({ income, downPayment }) => {
  const parts = [income && `renda de ${roundMoney(income)}`, downPayment && `entrada de ${roundMoney(downPayment)}`].filter(Boolean).join(' e ');
  return parts && parts[0].toLocaleUpperCase('pt-BR') + parts.slice(1);
};

/** O dia do próximo contato como se fala: "Há 3 dias", "Ontem", "Hoje", "Amanhã", "Quinta", "20 jan". */
export function contactDay(date, today = taskToday()) {
  const diff = taskDayDiff(date, today);
  if (diff === null) return 'Sem data';
  if (diff < 0) return diff === -1 ? 'Ontem' : `Há ${-diff} dias`;
  if (diff < 2) return diff ? 'Amanhã' : 'Hoje';
  return diff < 7 ? WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()] : taskShortDate(date, today);
}
/** A mesma data em uma frase, para a ficha. */
export function contactSentence(date, today = taskToday()) {
  const diff = taskDayDiff(date, today);
  if (diff === null) return 'Sem próximo contato marcado';
  const day = contactDay(date, today).toLocaleLowerCase('pt-BR');
  return diff < 0 ? `Era para falar ${day}` : `Próximo contato: ${day}`;
}
export function lastContact(lead, today = taskToday()) {
  if (!lead.lastContactAt) return 'Nenhum contato ainda';
  const days = -taskDayDiff(taskToday(new Date(lead.lastContactAt)), today);
  return days <= 0 ? 'Último contato hoje' : days === 1 ? 'Último contato ontem' : `Último contato há ${days} dias`;
}

/** Os dias que se escolhe com um toque. */
export const contactChoices = (today = taskToday(), { withToday = false } = {}) => [
  withToday && { value: today, label: 'Hoje' },
  { value: addTaskDays(today, 1), label: 'Amanhã' }, { value: addTaskDays(today, 3), label: 'Em 3 dias' },
  { value: addTaskDays(today, 7), label: 'Em 1 semana' }, { value: addTaskDays(today, 30), label: 'Em 1 mês' },
].filter(Boolean);

export const LEAD_TABS = [{ value: 'open', label: 'Em atendimento' }, { value: 'won', label: 'Viraram clientes' }, { value: 'lost', label: 'Desistiram' }];
export const leadTab = lead => (isOpenStage(lead.stage) ? 'open' : lead.stage === 'WON' ? 'won' : 'lost');

const GROUPS = [
  { key: 'late', label: 'Atrasados', alert: true, has: diff => diff !== null && diff < 0 },
  { key: 'today', label: 'Hoje', has: diff => diff === 0 },
  // Sem data ninguém lembra de ligar: aparece antes do que já está marcado.
  { key: 'none', label: 'Sem próximo contato marcado', alert: true, has: diff => diff === null },
  { key: 'week', label: 'Próximos 7 dias', has: diff => diff > 0 && diff <= 7 },
  { key: 'later', label: 'Mais para a frente', has: diff => diff > 7 },
];
const byContact = (a, b) => (a.nextContactAt || '').localeCompare(b.nextContactAt || '') || b.id - a.id;

function matches(lead, query) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const digits = query.replace(/\D/g, '');
  if (digits.length >= 4 && lead.phone?.includes(digits)) return true;
  const text = plain([lead.name, lead.ownerName, lead.source, ...lead.propertyTypes, ...lead.cities, lead.details, lead.property && `${clientPropertyLabel(lead.property)} ${lead.property.title}`].join(' '));
  return words.every(word => text.includes(word));
}

/** A lista na tela: as abas e as etapas com a contagem, e os grupos na ordem em que as pessoas precisam de um contato. */
export function leadView(leads, { tab = 'open', stage = '', owner = '', query = '', today = taskToday() } = {}) {
  const own = owner ? leads.filter(lead => String(lead.ownerId) === String(owner)) : leads;
  const counts = { open: 0, won: 0, lost: 0 };
  own.forEach(lead => { counts[leadTab(lead)] += 1; });
  const found = own.filter(lead => leadTab(lead) === tab && matches(lead, query));
  const stages = OPEN_STAGES.map(({ value, label }) => ({ key: value, label, count: found.filter(lead => lead.stage === value).length }));
  const shown = tab === 'open' && stage ? found.filter(lead => lead.stage === stage) : found;
  const groups = tab === 'open'
    ? GROUPS.map(({ has, ...group }) => ({ ...group, leads: shown.filter(lead => has(taskDayDiff(lead.nextContactAt, today))).sort(byContact) })).filter(group => group.leads.length)
    : shown.length ? [{ key: tab, leads: [...shown].sort((a, b) => String(b.closedAt).localeCompare(String(a.closedAt)) || b.id - a.id) }] : [];
  return { counts, stages, groups, total: shown.length };
}

/** Quem está em atendimento com o mesmo WhatsApp: { id: outro interessado }. */
export function samePhone(leads) {
  const open = leads.filter(lead => lead.phone && leadTab(lead) === 'open');
  return Object.fromEntries(open.map(lead => [lead.id, open.find(other => other.id !== lead.id && other.phone === lead.phone)]).filter(([, other]) => other));
}

/** O cadastro de cliente que começa com o que já se sabe da pessoa. O cadastro não tem telefone: ele vai nas observações. */
export const clientDraft = lead => ({
  leadId: lead.id, nome: lead.name, corretor: lead.ownerName,
  ...(lead.property ? { propertyId: lead.property.id, imovel: clientPropertyLabel(lead.property), cidade: lead.property.city || '' } : {}),
  observacoes: [lead.phone && `WhatsApp: ${formatPhone(lead.phone)}`, leadWish(lead) && `Procura: ${leadWish(lead)}`, leadMoney(lead), lead.details].filter(Boolean).join('\n'),
});

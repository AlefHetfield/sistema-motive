// Páginas do sistema e a divisão delas entre os menus do computador e do celular.
import { CalendarDays, FileSearch, FileSignature, FileText, ImagePlus, Landmark, LayoutDashboard, ListTodo, MapPinned, Receipt, Settings, StickyNote, UserRoundSearch, Users, WandSparkles } from 'lucide-react';
import { SIMULATOR_BRADESCO_ENABLED } from '../config/features.js';

// `label` é o título da página; `menuLabel`, quando existe, é o nome curto no menu. `roles` limita a página a
// alguns perfis; sem ele, todos veem. `ownHeader`: a página traz o próprio topo e dispensa o título padrão.
// A ordem da lista é a ordem dos menus, no computador e no celular, onde as quatro primeiras ficam na barra de baixo.
export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Operação', roles: ['ADM'], ownHeader: true, description: 'Acompanhe os principais indicadores e atividades da operação.' },
  { to: '/clients', label: 'Clientes', icon: Users, group: 'Operação', roles: ['ADM', 'ASSISTENTE'], ownHeader: true, description: 'Visualize e gerencie o progresso dos financiamentos em tempo real.' },
  { to: '/simulador', label: 'Simulador Habitacional', menuLabel: 'Simulador', icon: Landmark, group: 'Operação', ownHeader: true, description: SIMULATOR_BRADESCO_ENABLED ? 'Compare condições de financiamento e gere propostas para seus clientes.' : 'Simule financiamentos da CAIXA e gere propostas para seus clientes.' },
  // O corretor não acessa a captação: a descrição fala só do que ele vê.
  { to: '/properties-map', label: 'Imóveis', icon: MapPinned, group: 'Operação', ownHeader: true, description: 'Consulte os imóveis e acompanhe captações e engenharias.', descriptionFor: { CORRETOR: 'Consulte os imóveis e acompanhe as engenharias.' } },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays, group: 'Operação', roles: ['ADM', 'ASSISTENTE'], ownHeader: true, description: 'Organize visitas e compromissos sincronizados com o Google Agenda.' },
  { to: '/tasks', label: 'Tarefas', icon: ListTodo, group: 'Operação', ownHeader: true, description: 'Organize tarefas, responsáveis e pendências dos clientes.' },
  { to: '/interessados', label: 'Interessados', icon: UserRoundSearch, group: 'Operação', ownHeader: true, description: 'Quem está procurando imóvel e com quem falar hoje.' },
  { to: '/notes', label: 'Notas', icon: StickyNote, group: 'Operação', ownHeader: true, description: 'Guarde ideias, organize anotações e compartilhe com sua equipe.' },
  { to: '/contract-generator', label: 'Contratos', icon: FileSignature, group: 'Ferramentas comerciais', ownHeader: true, description: 'Contratos de compra e venda em Word, e os que já foram gerados.' },
  { to: '/receipt-generator', label: 'Gerador de Recibos', menuLabel: 'Recibos', icon: Receipt, group: 'Ferramentas comerciais', description: 'Calcule valores e gere recibos de pró-labore em PDF.' },
  { to: '/capa-post', label: 'Capa de Post', menuLabel: 'Capas de post', icon: ImagePlus, group: 'Ferramentas comerciais', ownHeader: true, description: 'Monte a capa das publicações com a foto e os dados do imóvel.' },
  { to: '/editor-fotos', label: 'Editor de Fotos', menuLabel: 'Editor de fotos', icon: WandSparkles, group: 'Ferramentas comerciais', ownHeader: true, description: 'Clareie, corrija a cor e endireite as fotos do imóvel para o anúncio.' },
  { to: '/pdf-editor', label: 'Editor de PDF', icon: FileText, group: 'Documentos', ownHeader: true, description: 'Edite e prepare documentos em PDF para os seus processos.' },
  { to: '/matriculas', label: 'Buscador de Matrículas', menuLabel: 'Matrículas', icon: FileSearch, group: 'Documentos', description: 'Encontre matrículas por rua, número, bairro, lote e quadra.' },
  { to: '/settings', label: 'Configurações', icon: Settings, group: 'Conta', account: true, ownHeader: true, description: 'Ajuste as preferências e configurações do sistema.' },
];

const MOBILE_TABS = 4;

export function navItemsFor(role, { notes }) {
  return NAV_ITEMS
    .filter(item => (!item.roles || item.roles.includes(role)) && (notes || item.to !== '/notes'))
    .map(item => ({ ...item, description: item.descriptionFor?.[role] || item.description }));
}

// Computador: as primeiras `limit` páginas ficam direto na barra e as demais abrem em "Ferramentas".
export function splitDesktop(items, limit) {
  const account = items.filter(item => item.account);
  const pages = items.filter(item => !item.account);
  // Um menu para uma página só seria um clique à toa: a última da barra desce junto.
  const cut = pages.length - limit === 1 ? limit - 1 : limit;
  return { direct: pages.slice(0, Math.max(0, cut)), more: pages.slice(Math.max(0, cut)), account };
}

// Celular: as quatro primeiras páginas na barra de baixo e o resto em "Menu".
export function splitMobile(items) {
  return { tabs: items.slice(0, MOBILE_TABS), rest: items.slice(MOBILE_TABS) };
}

export function groupItems(items) {
  const groups = new Map();
  for (const item of items) groups.set(item.group, [...(groups.get(item.group) || []), item]);
  return [...groups].map(([label, entries]) => ({ label, items: entries }));
}

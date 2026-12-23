import express from 'express';
import { addEngineeringDays, engineeringToday } from '../frontend/src/utils/engineeringValidity.js';
import { calculateEngineeringFinancing, getEngineeringEntry } from '../frontend/src/utils/engineeringEntry.js';
import { ENGINEERING_TABS } from '../frontend/src/utils/engineeringTabs.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const positiveId = value => {
  if (!['string', 'number'].includes(typeof value) || !/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) > 2147483647) throw fail('Identificador inválido.');
  return Number(value);
};

function text(value, label, max, required = false) {
  if (value === null || value === '') {
    if (required) throw fail(`Informe ${label}.`);
    return null;
  }
  if (typeof value !== 'string' || value.length > max || value.includes('\u0000')) throw fail(`${label} deve ter até ${max} caracteres.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw fail(`Informe ${label}.`);
  return trimmed || null;
}

function date(value) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01' || value > '9999-12-31') throw fail('Data do pedido de engenharia inválida.');
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw fail('Data do pedido de engenharia inválida.');
  return parsed;
}

function money(value, label) {
  if (value === null || value === '') return null;
  if (!['string', 'number'].includes(typeof value)) throw fail(`${label} inválido.`);
  // Decimal strings preserve cents and avoid rounding or coercing malformed input.
  const raw = String(value).trim();
  if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(raw)) throw fail(`${label} deve ser um valor não negativo, com até 2 casas decimais.`);
  const [whole, cents = ''] = raw.split('.');
  return `${whole.replace(/^0+(?=\d)/, '')}.${cents.padEnd(2, '0')}`;
}

export function engineeringData(body, creating = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('Dados da engenharia inválidos.');
  const allowed = new Set(['imovel', 'matricula', 'cidade', 'dataPedido', 'valorImovel', 'valorAvaliado', 'valorEntradaManual', 'descricao', 'propertyId']);
  if (Object.keys(body).some(key => !allowed.has(key))) throw fail('Campo de engenharia inválido.');
  const data = {};
  if (creating || body.imovel !== undefined) data.imovel = text(body.imovel, 'o imóvel', 250, true);
  for (const [key, label, max] of [['matricula', 'Matrícula', 100], ['cidade', 'Cidade', 150], ['descricao', 'Descrição', 10000]]) {
    if (body[key] !== undefined) data[key] = text(body[key], label, max);
  }
  if (body.dataPedido !== undefined) data.dataPedido = date(body.dataPedido);
  for (const [key, label] of [['valorImovel', 'Valor do imóvel'], ['valorAvaliado', 'Valor avaliado'], ['valorEntradaManual', 'Valor de entrada manual']]) {
    if (body[key] !== undefined) data[key] = money(body[key], label);
  }
  if (body.propertyId !== undefined) data.propertyId = body.propertyId === null ? null : positiveId(body.propertyId);
  if (!creating && !Object.keys(data).length) throw fail('Informe os dados para atualizar a engenharia.');
  return data;
}

const propertySelect = { id: true, code: true, title: true, address: true, neighborhood: true, city: true, price: true, photoUrl: true, driveCoverFileId: true, status: true, ownerName: true };
const include = { property: { select: propertySelect } };
const present = item => ({ ...item, valorFinanciado: calculateEngineeringFinancing(item.valorAvaliado), valorEntrada: getEngineeringEntry(item) });

function lookupPrice(query) {
  let raw = query.replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (raw.includes(',')) raw = raw.replaceAll('.', '').replace(',', '.');
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) raw = raw.replaceAll('.', '');
  return /^\d{1,13}(?:\.\d{1,2})?$/.test(raw) && Number.isFinite(Number(raw)) ? Number(raw) : null;
}

// "Sumaré" e "sumaré" são a mesma cidade para o filtro: fica uma só, de preferência a escrita com maiúsculas e minúsculas.
export function uniqueCities(names) {
  const cities = new Map();
  const wellWritten = name => name !== name.toLocaleLowerCase('pt-BR') && name !== name.toLocaleUpperCase('pt-BR');
  for (const name of names) {
    const key = name.toLocaleLowerCase('pt-BR');
    if (!cities.has(key) || (wellWritten(name) && !wellWritten(cities.get(key)))) cities.set(key, name);
  }
  return [...cities.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

// Mais urgentes primeiro: dentro do prazo, do pedido mais antigo ao mais novo; depois sem data; por fim as vencidas,
// das mais recentes às mais antigas, para as esquecidas não tomarem o topo da lista.
export function sortByUrgency(rows, today = engineeringToday()) {
  const limit = date(addEngineeringDays(today, -180)).getTime();
  const group = row => !row.dataPedido ? 1 : row.dataPedido.getTime() < limit ? 2 : 0;
  return [...rows].sort((a, b) => {
    const order = group(a);
    if (order !== group(b)) return order - group(b);
    const days = order === 1 ? 0 : a.dataPedido.getTime() - b.dataPedido.getTime();
    return (order === 2 ? -days : days) || b.id - a.id;
  });
}

export function engineeringFilters(query, today = engineeringToday()) {
  const value = key => {
    if (query[key] === undefined) return '';
    if (typeof query[key] !== 'string') throw fail('Filtro inválido.');
    return query[key].trim();
  };
  const page = value('page') ? positiveId(value('page')) : 1;
  const pageSize = value('pageSize') ? positiveId(value('pageSize')) : 20;
  if (pageSize > 100 || page > 1000000) throw fail('Paginação inválida.');
  const q = value('q');
  const cidade = value('cidade');
  const avaliacao = value('avaliacao');
  const validade = value('validade');
  const sort = value('sort') || 'recentes';
  const situacao = value('situacao') || 'ativas';
  const ordem = value('ordem');
  if (q.length > 200 || cidade.length > 150 || !['', 'pendente', 'avaliada'].includes(avaliacao) || !['', 'validas', 'proximas', 'vencidas'].includes(validade) || !['recentes', 'antigos'].includes(sort) || !['', 'urgentes'].includes(ordem)) throw fail('Filtro inválido.');
  if (!['ativas', 'arquivadas', 'historico'].includes(situacao) || (situacao === 'historico' && query.propertyId === undefined)) throw fail('Filtro de arquivo inválido.');
  const where = {};
  if (situacao !== 'historico') where.archivedAt = situacao === 'arquivadas' ? { not: null } : null;
  if (query.propertyId !== undefined) where.propertyId = positiveId(value('propertyId'));
  if (q) where.OR = [
    ...['imovel', 'matricula', 'cidade', 'descricao'].map(field => ({ [field]: { contains: q, mode: 'insensitive' } })),
    ...['title', 'code', 'address'].map(field => ({ property: { is: { [field]: { contains: q, mode: 'insensitive' } } } })),
  ];
  if (cidade) where.cidade = { equals: cidade, mode: 'insensitive' };
  if (avaliacao) where.valorAvaliado = avaliacao === 'pendente' ? null : { not: null };
  if (validade) {
    const firstValidRequest = date(addEngineeringDays(today, -180));
    where.dataPedido = validade === 'vencidas' ? { lt: firstValidRequest }
      : validade === 'proximas' ? { gte: firstValidRequest, lte: date(addEngineeringDays(today, -150)) }
        : { gte: firstValidRequest };
  }
  const direction = sort === 'recentes' ? 'desc' : 'asc';
  const orderBy = [{ dataPedido: { sort: direction, nulls: 'last' } }, { id: direction }];
  if (situacao === 'historico') orderBy.unshift({ archivedAt: { sort: 'desc', nulls: 'first' } });
  return { page, pageSize, where, orderBy, ...(ordem ? { urgent: true } : {}) };
}

export function createEngineeringRouter(prisma, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);
  router.use(async (req, res, next) => {
    let user;
    try {
      user = await prisma.user.findUnique({ where: { id: positiveId(req.user?.id) }, select: { id: true, role: true, isActive: true } });
    } catch { return res.status(503).json({ error: 'Não foi possível verificar seu acesso.' }); }
    if (!user?.isActive) return res.status(401).json({ error: 'Sessão inválida. Entre novamente.' });
    // Corretores também acompanham as engenharias (decidido em 2026-12-11).
    if (!['ADM', 'ASSISTENTE', 'CORRETOR'].includes(user.role)) return res.status(403).json({ error: 'Acesso negado.' });
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  const checkProperty = async data => {
    if (data.propertyId && !await prisma.property.findUnique({ where: { id: data.propertyId }, select: { id: true } })) throw fail('O imóvel vinculado não foi encontrado.', 404);
  };

  const listPage = async ({ page, pageSize, where, orderBy, urgent }) => {
    const skip = (page - 1) * pageSize;
    if (!urgent) return prisma.engineering.findMany({ where, include, orderBy, skip, take: pageSize });
    const rows = await prisma.engineering.findMany({ where, select: { id: true, dataPedido: true } });
    const ids = sortByUrgency(rows).slice(skip, skip + pageSize).map(row => row.id);
    if (!ids.length) return [];
    const items = await prisma.engineering.findMany({ where: { id: { in: ids } }, include });
    return items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  };
  // Os números das abas seguem a busca e a cidade, para mostrar em qual aba está o que se procura.
  const countTabs = async ({ q, cidade }) => Object.fromEntries(await Promise.all(ENGINEERING_TABS.map(async tab => [
    tab.key, await prisma.engineering.count({ where: engineeringFilters({ q, cidade, ...tab.filters }).where }),
  ])));

  router.get('/', async (req, res) => {
    const filters = engineeringFilters(req.query);
    const { page, pageSize, where } = filters;
    const scope = where.archivedAt === undefined ? { propertyId: where.propertyId } : { archivedAt: where.archivedAt };
    const [items, total, cities, all, pendentes, tabs] = await Promise.all([
      listPage(filters),
      prisma.engineering.count({ where }),
      prisma.engineering.findMany({ where: { ...scope, cidade: { not: null } }, select: { cidade: true }, distinct: ['cidade'], orderBy: { cidade: 'asc' } }),
      prisma.engineering.count({ where: scope }),
      prisma.engineering.count({ where: { ...scope, valorAvaliado: null } }),
      where.propertyId === undefined ? countTabs(req.query) : undefined,
    ]);
    res.json({ items: items.map(present), total, page, pageSize, cidades: uniqueCities(cities.map(item => item.cidade)), summary: { total: all, pendentes, avaliadas: all - pendentes }, tabs });
  });
  router.get('/properties', async (req, res) => {
    if (req.query.id !== undefined) {
      const property = await prisma.property.findUnique({ where: { id: positiveId(req.query.id) }, select: propertySelect });
      return res.json(property ? [property] : []);
    }
    const q = req.query.q === undefined ? '' : req.query.q;
    if (typeof q !== 'string' || q.length > 200) throw fail('Busca de imóvel inválida.');
    const term = q.trim();
    if (term.length < 2) return res.json([]);
    const price = lookupPrice(term);
    const OR = ['title', 'code', 'address', 'ownerName'].map(field => ({ [field]: { contains: term, mode: 'insensitive' } }));
    if (price !== null) OR.push({ price });
    res.json(await prisma.property.findMany({ where: { OR }, select: propertySelect, orderBy: [{ title: 'asc' }, { id: 'asc' }], take: 20 }));
  });
  router.get('/:id', async (req, res) => {
    const item = await prisma.engineering.findUnique({ where: { id: positiveId(req.params.id) }, include });
    if (!item) throw fail('Engenharia não encontrada.', 404);
    res.json(present(item));
  });
  router.post('/', async (req, res) => {
    const data = engineeringData(req.body, true);
    await checkProperty(data);
    res.status(201).json(present(await prisma.engineering.create({ data, include })));
  });
  router.patch('/:id', async (req, res) => {
    const id = positiveId(req.params.id);
    const data = engineeringData(req.body);
    await checkProperty(data);
    res.json(present(await prisma.engineering.update({ where: { id }, data, include })));
  });
  const setArchived = async (id, archived) => {
    const updated = await prisma.engineering.updateMany({
      where: { id, archivedAt: archived ? null : { not: null } },
      data: { archivedAt: archived ? new Date() : null },
    });
    if (!updated.count && !await prisma.engineering.findUnique({ where: { id }, select: { id: true } })) {
      throw fail('Engenharia não encontrada.', 404);
    }
  };
  router.patch('/:id/archive', async (req, res) => {
    const { archived } = req.body ?? {};
    if (typeof archived !== 'boolean') throw fail('Informe se a engenharia deve ser arquivada.');
    await setArchived(positiveId(req.params.id), archived);
    res.sendStatus(204);
  });
  // Keep clients on the previous API safe from permanent deletion.
  router.delete('/:id', async (req, res) => {
    await setArchived(positiveId(req.params.id), true);
    res.sendStatus(204);
  });
  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === 'P2025') return res.status(404).json({ error: 'Engenharia não encontrada.' });
    if (error.code === 'P2003') return res.status(409).json({ error: 'O imóvel vinculado foi removido. Atualize o cadastro e tente novamente.' });
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao acessar engenharias:', error);
    res.status(500).json({ error: 'Não foi possível acessar as engenharias.' });
  });
  return router;
}

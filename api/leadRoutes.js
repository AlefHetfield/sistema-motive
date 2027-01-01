import express from 'express';
import { clientName } from '../frontend/src/utils/clientName.js';
import { isOpenStage, LEAD_PROPERTY_TYPES, LEAD_SOURCES, LOST_REASONS, OPEN_STAGES, phoneDigits } from '../frontend/src/utils/leadOptions.js';

const MAX_MONEY = 9999999999.99;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function positiveId(value, message = 'Identificador inválido.') {
  if (!['number', 'string'].includes(typeof value) || !/^[1-9]\d*$/.test(String(value)) || Number(value) > 2147483647) throw fail(message);
  return Number(value);
}
function text(value, label, max) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > max || value.includes('\u0000')) throw fail(`${label}: informe até ${max} caracteres.`);
  return value.trim() || null;
}
function amount(value, label) {
  if (value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_MONEY) throw fail(`${label}: informe um valor válido.`);
  return Math.round(value * 100) / 100;
}
function choice(value, options, label) {
  if (value === null || value === '') return null;
  if (!options.includes(value)) throw fail(`${label}: escolha uma das opções.`);
  return value;
}
function list(value, label, clean) {
  if (!Array.isArray(value) || value.length > 20) throw fail(`${label}: informe uma lista com até 20 itens.`);
  return [...new Set(value.map(clean).filter(Boolean))];
}
/** "AAAA-MM-DD" que existe no calendário; null tira a data. */
function day(value) {
  if (value === null || value === '') return null;
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00.000Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || date.getUTCFullYear() < 2020 || date.getUTCFullYear() > 2100) throw fail('Próximo contato: informe uma data válida.');
  return date;
}

const FIELDS = {
  name: value => { const name = clientName(text(value, 'Nome', 160)); if (!name) throw fail('Informe o nome.'); return name; },
  phone: value => { if (value === null || value === '') return null; const digits = typeof value === 'string' ? phoneDigits(value) : ''; if (!digits) throw fail('WhatsApp: informe o número com DDD.'); return digits; },
  source: value => choice(value, LEAD_SOURCES, 'De onde veio'),
  propertyTypes: value => list(value, 'Tipo de imóvel', item => choice(item, LEAD_PROPERTY_TYPES, 'Tipo de imóvel')),
  cities: value => list(value, 'Cidades', item => text(item, 'Cidade', 120)),
  bedrooms: value => { if (value === null || value === '') return null; if (!Number.isInteger(value) || value < 1 || value > 9) throw fail('Quartos: informe de 1 a 9.'); return value; },
  maxPrice: value => amount(value, 'Valor máximo'),
  details: value => text(value, 'Detalhes', 2000),
  income: value => amount(value, 'Renda'),
  downPayment: value => amount(value, 'Entrada'),
  propertyId: value => (value === null || value === '' ? null : positiveId(value, 'Imóvel inválido.')),
  nextContactAt: day,
  stage: value => { if (!isOpenStage(value) && value !== 'LOST') throw fail('Etapa inválida.'); return value; },
  lostReason: value => choice(value, LOST_REASONS, 'Motivo'),
  ownerId: value => positiveId(value, 'Escolha quem atende.'),
};

/** Os dados do cadastro, conferidos. Só um administrador escolhe quem atende. */
export function leadData(body, user, { creating = false } = {}) {
  if (!isObject(body)) throw fail('Dados do interessado inválidos.');
  const unknown = Object.keys(body).find(key => !Object.hasOwn(FIELDS, key));
  if (unknown) throw fail('Campo do interessado inválido.');
  if (Object.hasOwn(body, 'ownerId') && user.role !== 'ADM') throw fail('Só um administrador escolhe quem atende.', 403);
  if (creating && !Object.hasOwn(body, 'name')) throw fail('Informe o nome.');
  const data = Object.fromEntries(Object.entries(body).map(([key, value]) => [key, FIELDS[key](value)]));
  if (!Object.keys(data).length) throw fail('Informe o que mudou.');
  return data;
}

/** O que cada um alcança: administradores, todos; os outros, só os que atendem. Vale para ler e para gravar. */
export const leadScope = user => (user.role === 'ADM' ? {} : { ownerId: user.id });

/** O que muda junto com a etapa: encerrar tira o próximo contato, e retomar apaga o motivo. */
export function stageData(stage, { lostReason = null } = {}) {
  return stage === 'LOST'
    ? { stage, lostReason, closedAt: new Date(), nextContactAt: null }
    : { stage, lostReason: null, closedAt: null };
}

const select = {
  id: true, ownerId: true, name: true, phone: true, source: true, propertyTypes: true, cities: true, bedrooms: true, maxPrice: true, details: true,
  income: true, downPayment: true, propertyId: true, stage: true, lostReason: true, nextContactAt: true, lastContactAt: true, closedAt: true, createdByName: true, createdAt: true, updatedAt: true,
  owner: { select: { nome: true } },
  property: { select: { id: true, code: true, title: true, address: true, neighborhood: true, city: true, propertyType: true, price: true } },
  client: { select: { id: true, excluidoEm: true } },
};
const number = value => (value === null || value === undefined ? null : Number(value));
/** Como o interessado vai para a tela. Cliente na lixeira não conta: dá para retomar. */
export function presentLead({ owner, client, ...lead }) {
  return {
    ...lead, maxPrice: number(lead.maxPrice), income: number(lead.income), downPayment: number(lead.downPayment),
    nextContactAt: lead.nextContactAt ? lead.nextContactAt.toISOString().slice(0, 10) : null,
    ownerName: owner?.nome || '', clientId: client && !client.excluidoEm ? client.id : null,
  };
}

const notFound = () => fail('Este interessado não está mais na sua lista.', 404);
const event = (tx, user, leadId, data) => tx.leadEvent.create({ data: { leadId, userName: user.nome.slice(0, 160), ...data } });
const find = (db, user, id) => db.lead.findFirst({ where: { id, ...leadScope(user) }, select });

/** O cadastro virou cliente: encerra o interessado na mesma gravação que cria o cliente. */
export async function closeLeadAsClient(tx, user, leadId, clientId) {
  const id = positiveId(leadId);
  const { count } = await tx.lead.updateMany({
    where: { id, ...leadScope(user), stage: { in: OPEN_STAGES.map(({ value }) => value) } },
    data: { stage: 'WON', clientId, closedAt: new Date(), nextContactAt: null, lostReason: null },
  });
  if (!count) throw fail('Este interessado já foi encerrado ou não está mais na sua lista. Atualize a página de Interessados.', 409);
  await event(tx, user, id, { kind: 'STAGE', stage: 'WON' });
}

export function createLeadRouter(prisma, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);
  router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });

  // Confere o que aponta para outras tabelas: a pessoa que vai atender precisa estar ativa.
  async function checkLinks(tx, { ownerId, propertyId }) {
    if (ownerId && !await tx.user.findFirst({ where: { id: ownerId, isActive: true }, select: { id: true } })) throw fail('Quem atende precisa ter o acesso ativo.');
    if (propertyId && !await tx.property.findUnique({ where: { id: propertyId }, select: { id: true } })) throw fail('Este imóvel não está mais no sistema.');
  }

  router.get('/', async (req, res, next) => {
    try {
      const [leads, owners] = await Promise.all([
        prisma.lead.findMany({ where: leadScope(req.user), select, orderBy: { id: 'desc' } }),
        req.user.role === 'ADM'
          ? prisma.user.findMany({ where: { OR: [{ isActive: true }, { leads: { some: {} } }] }, select: { id: true, nome: true, isActive: true }, orderBy: { nome: 'asc' } })
          : [],
      ]);
      res.json({ leads: leads.map(presentLead), owners });
    } catch (error) { next(error); }
  });

  router.get('/:id/events', async (req, res, next) => {
    try {
      const lead = await prisma.lead.findFirst({ where: { id: positiveId(req.params.id), ...leadScope(req.user) }, select: { events: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 200 } } });
      if (!lead) throw notFound();
      res.json(lead.events);
    } catch (error) { next(error); }
  });

  router.post('/', async (req, res, next) => {
    try {
      const data = leadData(req.body, req.user, { creating: true });
      if (data.stage === 'LOST') throw fail('Comece por uma etapa em atendimento.');
      const lead = await prisma.$transaction(async tx => {
        await checkLinks(tx, data);
        const created = await tx.lead.create({ data: { ownerId: req.user.id, ...data, lostReason: null, createdByName: req.user.nome.slice(0, 160) }, select });
        await event(tx, req.user, created.id, { kind: 'CREATED' });
        return created;
      });
      res.status(201).json(presentLead(lead));
    } catch (error) { next(error); }
  });

  // Grava `data` em quem a pessoa pode ver, com o que isso registra no histórico. `contact`: o texto do contato feito.
  const write = (user, id, data, { contact } = {}) => prisma.$transaction(async tx => {
    const before = await find(tx, user, id);
    if (!before) throw notFound();
    const moved = data.stage && data.stage !== before.stage;
    if (moved && presentLead(before).clientId) throw fail('Esta pessoa já virou cliente. Acompanhe pela página Clientes.', 409);
    const { stage, lostReason, ...fields } = data;
    // Encerrado não tem próximo contato: o dia escolhido junto só vale se a etapa estiver aberta.
    const change = { ...fields, ...(moved ? { ...stageData(stage, { lostReason }), ...(isOpenStage(stage) && before.stage === 'WON' ? { clientId: null } : {}) } : {}) };
    if (!isOpenStage(stage || before.stage) && change.nextContactAt) throw fail('Retome o atendimento antes de marcar o próximo contato.', 409);
    if (data.ownerId === before.ownerId) delete change.ownerId;
    await checkLinks(tx, change);
    const { count } = await tx.lead.updateMany({ where: { id, ...leadScope(user) }, data: { ...change, ...(contact === undefined ? {} : { lastContactAt: new Date() }) } });
    if (!count) throw notFound();
    const after = await tx.lead.findUnique({ where: { id }, select });
    if (contact !== undefined) await event(tx, user, id, { kind: 'CONTACT', text: contact, stage: moved ? stage : null });
    else if (moved) await event(tx, user, id, { kind: 'STAGE', stage, text: stage === 'LOST' ? lostReason || null : null });
    if (after.ownerId !== before.ownerId) await event(tx, user, id, { kind: 'OWNER', text: `${before.owner.nome} → ${after.owner.nome}`.slice(0, 1000) });
    return presentLead(after);
  });

  router.patch('/:id', async (req, res, next) => {
    try { res.json(await write(req.user, positiveId(req.params.id), leadData(req.body, req.user))); } catch (error) { next(error); }
  });

  router.post('/:id/contacts', async (req, res, next) => {
    try {
      const id = positiveId(req.params.id);
      if (!isObject(req.body) || Object.keys(req.body).some(key => !['text', 'nextContactAt', 'stage'].includes(key)) || !Object.hasOwn(req.body, 'nextContactAt')) throw fail('Informe quando falar de novo.');
      const { text: note = null, ...fields } = req.body;
      if (fields.stage !== undefined && !isOpenStage(fields.stage)) throw fail('Etapa inválida.');
      res.json(await write(req.user, id, leadData(fields, req.user), { contact: text(note, 'Anotação', 1000) }));
    } catch (error) { next(error); }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      if (req.user.role !== 'ADM') throw fail('Só um administrador exclui. Você pode marcar que a pessoa desistiu.', 403);
      const { count } = await prisma.lead.deleteMany({ where: { id: positiveId(req.params.id) } });
      if (!count) throw notFound();
      res.status(204).end();
    } catch (error) { next(error); }
  });

  router.use((error, _req, res, _next) => {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro em interessados:', error.code || error.name);
    res.status(500).json({ error: 'Não foi possível salvar ou consultar os interessados. Tente novamente.' });
  });
  return router;
}

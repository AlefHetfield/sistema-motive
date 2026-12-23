import 'dotenv/config';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { PrismaClient } from '@prisma/client';
import { engineeringData, engineeringFilters, createEngineeringRouter, sortByUrgency, uniqueCities } from '../api/engineeringRoutes.js';
import { addEngineeringDays, engineeringSituation, engineeringToday, engineeringValidity } from '../frontend/src/utils/engineeringValidity.js';
import { appraisalShortfall, calculateEngineeringFinancing, calculateEngineeringEntry, getEngineeringEntry } from '../frontend/src/utils/engineeringEntry.js';

test('engenharias: entrada usa 80% da avaliação, preserva centavos e permite substituição manual', () => {
  assert.equal(calculateEngineeringFinancing('300000.00'), '240000.00');
  assert.equal(calculateEngineeringFinancing('370000.00'), '296000.00');
  assert.equal(calculateEngineeringFinancing('100.01'), '80.01');
  assert.equal(calculateEngineeringFinancing('0.00'), '0.00');
  assert.equal(calculateEngineeringFinancing(null), null);
  assert.equal(calculateEngineeringEntry('280000.00', '300000.00'), '40000.00', 'Entrada é o complemento do financiamento até o valor final.');
  assert.equal(calculateEngineeringEntry('326000.00', '370000.00'), '30000.00');
  assert.equal(calculateEngineeringEntry('100.00', '100.01'), '19.99');
  assert.equal(calculateEngineeringEntry('100.00', '200.00'), '0.00', 'Entrada mínima é zero quando a avaliação cobre o preço.');
  assert.equal(calculateEngineeringEntry('338000.00', '550000.00'), '0.00', 'Cenário do imóvel existente não produz entrada negativa.');
  assert.equal(calculateEngineeringEntry('0.00', '0.00'), '0.00');
  assert.equal(calculateEngineeringEntry('326000.00', null), null);
  assert.equal(calculateEngineeringEntry(null, '370000.00'), null);
  assert.equal(getEngineeringEntry({ valorImovel: '326000.00', valorAvaliado: '370000.00', valorEntradaManual: '0.00' }), '0.00');
  assert.equal(getEngineeringEntry({ valorImovel: '326000.00', valorAvaliado: '370000.00', valorEntradaManual: null }), '30000.00');
});

test('engenharias: vencimento soma 180 dias corridos e usa calendário de São Paulo', () => {
  assert.equal(addEngineeringDays('2026-10-28', 180), '2027-04-26');
  assert.equal(addEngineeringDays('2024-01-01', 180), '2024-06-29', 'Ano bissexto conta fevereiro com 29 dias.');
  assert.equal(addEngineeringDays('2026-10-28T00:00:00.000Z', 180), '2027-04-26');
  assert.equal(addEngineeringDays('2026-02-29', 180), null);
  assert.equal(addEngineeringDays(null, 180), null);
  assert.equal(addEngineeringDays(new Date('invalid'), 180), null);
  assert.equal(engineeringToday(new Date('2026-10-29T02:59:59Z')), '2026-10-28');
  assert.equal(engineeringToday(new Date('2026-10-29T03:00:00Z')), '2026-10-29');
  const today = '2026-10-28';
  for (const [remaining, state] of [[-1, 'expired'], [0, 'soon'], [1, 'soon'], [30, 'soon'], [31, 'valid'], [180, 'valid']]) {
    const requested = addEngineeringDays(today, remaining - 180);
    assert.deepEqual(engineeringValidity(requested, today), { expiresOn: addEngineeringDays(today, remaining), daysRemaining: remaining, state });
  }
  assert.deepEqual(engineeringValidity(null, today), { expiresOn: null, daysRemaining: null, state: 'undefined' });
});

test('engenharias: situação mostra a espera de quem não tem avaliação e o vencimento de quem tem', () => {
  const today = '2026-12-23';
  const situation = (daysAgo, valorAvaliado, more = {}) => engineeringSituation({ dataPedido: daysAgo === null ? null : addEngineeringDays(today, -daysAgo), valorAvaliado, ...more }, today);
  for (const [daysAgo, value, tone, label] of [
    [0, null, 'neutral', 'Pedida hoje'], [1, null, 'neutral', 'Aguardando há 1 dia'], [14, '', 'neutral', 'Aguardando há 14 dias'],
    [15, null, 'attention', 'Aguardando há 15 dias'], [27, null, 'attention', 'Aguardando há 27 dias'], [181, null, 'expired', 'Vencida há 1 dia'],
    [-2, null, 'neutral', 'Pedido ainda não feito'], [61, '1.00', 'neutral', 'Vence em 119 dias'], [150, '1.00', 'attention', 'Vence em 30 dias'],
    [179, '1.00', 'attention', 'Vence amanhã'], [180, '0.00', 'attention', 'Vence hoje'], [203, '1.00', 'expired', 'Vencida há 23 dias'],
    [null, null, 'muted', 'Aguardando avaliação'], [null, '1.00', 'muted', 'Sem vencimento'],
  ]) {
    const result = situation(daysAgo, value);
    assert.deepEqual([result.tone, result.label], [tone, label], `Pedido há ${daysAgo} dias, avaliação ${value}`);
  }
  assert.equal(situation(158, null).detail, 'Vence em 22 dias,', 'Pendente perto do prazo também avisa o vencimento.');
  assert.equal(situation(300, null, { archivedAt: '2026-12-01' }).label, 'Arquivada', 'Arquivada não cobra prazo.');
});

test('engenharias: avaliação abaixo do valor final informa a diferença exata', () => {
  assert.equal(appraisalShortfall({ valorImovel: '410000.00', valorAvaliado: '380000.10' }), '29999.90');
  for (const item of [{ valorImovel: '100.00', valorAvaliado: '100.00' }, { valorImovel: '100.00', valorAvaliado: '200.00' }, { valorImovel: null, valorAvaliado: '1.00' }, { valorImovel: '1.00', valorAvaliado: null }]) {
    assert.equal(appraisalShortfall(item), null);
  }
});

test('engenharias: cidade repetida só na caixa das letras aparece uma vez', () => {
  assert.deepEqual(uniqueCities(['sumaré', 'SUMARÉ', 'Sumaré', 'hortolândia', 'Americana']), ['Americana', 'hortolândia', 'Sumaré']);
  assert.deepEqual(uniqueCities([]), []);
});

test('engenharias: ordem de urgência deixa vencidas antigas no fim', () => {
  const today = '2026-12-23';
  const row = (id, daysAgo) => ({ id, dataPedido: daysAgo === null ? null : new Date(`${addEngineeringDays(today, -daysAgo)}T00:00:00Z`) });
  const rows = [row(1, 4), row(2, null), row(3, 400), row(4, 171), row(5, 181), row(6, 180), row(7, 171)];
  assert.deepEqual(sortByUrgency(rows, today).map(item => item.id), [6, 7, 4, 1, 2, 5, 3]);
});

test('engenharias: filtros de validade incluem limites antes de paginar e combinam com avaliação', () => {
  const today = '2026-10-28';
  const first = new Date(`${addEngineeringDays(today, -180)}T00:00:00.000Z`);
  const last = new Date(`${addEngineeringDays(today, -150)}T00:00:00.000Z`);
  assert.deepEqual(engineeringFilters({ validade: 'validas' }, today).where, { archivedAt: null, dataPedido: { gte: first } });
  assert.deepEqual(engineeringFilters({ validade: 'vencidas' }, today).where, { archivedAt: null, dataPedido: { lt: first } });
  assert.deepEqual(engineeringFilters({ validade: 'proximas', cidade: 'Sumaré', avaliacao: 'avaliada', page: '2', pageSize: '1' }, today), {
    page: 2, pageSize: 1, where: { archivedAt: null, cidade: { equals: 'Sumaré', mode: 'insensitive' }, valorAvaliado: { not: null }, dataPedido: { gte: first, lte: last } },
    orderBy: [{ dataPedido: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
  });
  for (const validade of ['invalid', ['validas'], { value: 'validas' }]) assert.throws(() => engineeringFilters({ validade }, today));
});

test('engenharias: filtro do imóvel vinculado aceita somente identificadores positivos e combina filtros', () => {
  assert.deepEqual(engineeringFilters({ propertyId: '27', cidade: 'Sumaré', avaliacao: 'avaliada', pageSize: '1' }).where, {
    archivedAt: null, propertyId: 27, cidade: { equals: 'Sumaré', mode: 'insensitive' }, valorAvaliado: { not: null },
  });
  assert.deepEqual(engineeringFilters({}).where, { archivedAt: null }, 'A lista inicial inclui ativas com e sem vínculo.');
  assert.deepEqual(engineeringFilters({ situacao: 'arquivadas', propertyId: '27' }).where, { archivedAt: { not: null }, propertyId: 27 });
  assert.throws(() => engineeringFilters({ situacao: 'historico' }));
  for (const propertyId of ['', '0', '-1', '27x', '1.5', '2147483648', ['27', '28'], { id: '27' }]) {
    assert.throws(() => engineeringFilters({ propertyId }), undefined, `Identificador inválido: ${JSON.stringify(propertyId)}`);
  }
});

test('engenharias: valores monetários mantêm centavos, zero e limites sem coerção', () => {
  assert.deepEqual(engineeringData({ imovel: ' Casa ', valorImovel: '222000.10', valorAvaliado: 0 }, true), {
    imovel: 'Casa', valorImovel: '222000.10', valorAvaliado: '0.00',
  });
  assert.equal(engineeringData({ valorImovel: '9999999999999.99' }).valorImovel, '9999999999999.99');
  assert.equal(engineeringData({ valorAvaliado: '' }).valorAvaliado, null);
  assert.equal(engineeringData({ valorEntradaManual: 0 }).valorEntradaManual, '0.00');
  assert.equal(engineeringData({ valorEntradaManual: null }).valorEntradaManual, null);
  assert.throws(() => engineeringData({ valorEntradaManual: '-1.00' }), /Valor de entrada manual/);
  for (const value of [-1, Infinity, '1e3', '1000,00', '1.234', true, [], {}, '10000000000000.00']) {
    assert.throws(() => engineeringData({ valorImovel: value }), /Valor do imóvel/);
  }
});

test('engenharias: datas reais, campos permitidos e identificadores são validados', () => {
  assert.equal(engineeringData({ dataPedido: '2028-02-29' }).dataPedido.toISOString(), '2028-02-29T00:00:00.000Z');
  assert.deepEqual(engineeringData({ dataPedido: null, propertyId: null, matricula: '  ' }), { dataPedido: null, propertyId: null, matricula: null });
  for (const value of ['2026-02-29', '2026-04-31', '2026-1-01', '2026-01-01T00:00:00Z', true, 12]) {
    assert.throws(() => engineeringData({ dataPedido: value }), /Data/);
  }
  for (const data of [{}, { imovel: '' }, { imovel: null }, { imovel: ' '.repeat(10) }, { imovel: 'x'.repeat(251) }]) {
    assert.throws(() => engineeringData(data, true));
  }
  for (const data of [{ propertyId: 0 }, { propertyId: '2abc' }, { propertyId: '' }, { propertyId: [] }, { propertyId: [1] }, { propertyId: 2147483648 }, { id: 2 }, { createdAt: '2026-01-01' }, { descricao: 'x'.repeat(10001) }, {}]) {
    assert.throws(() => engineeringData(data));
  }
  assert.throws(() => engineeringData([]));
  for (const query of [{ page: '0' }, { page: '1x' }, { pageSize: '101' }, { pageSize: '2.5' }, { sort: 'unknown' }, { avaliacao: 'unknown' }, { q: ['one', 'two'] }]) {
    assert.throws(() => engineeringFilters(query));
  }
});

function fixture() {
  const users = new Map([[1, { id: 1, role: 'ADM', isActive: true }], [2, { id: 2, role: 'ASSISTENTE', isActive: true }], [3, { id: 3, role: 'CORRETOR', isActive: true }], [4, { id: 4, role: 'ADM', isActive: false }]]);
  const properties = new Map([[10, { id: 10, title: 'Casa do mapa', code: 'CA0010', city: 'Sumaré', address: 'Rua Dez', neighborhood: 'Centro', price: 300000, status: 'Disponível', photoUrl: null, driveCoverFileId: null, ownerName: 'Privado' }]]);
  const records = new Map();
  let sequence = 0;
  const matches = (row, where = {}) => Object.entries(where).every(([key, filter]) => {
    if (key === 'OR') return filter.some(item => matches(row, item));
    if (key === 'property') return !!properties.get(row.propertyId) && matches(properties.get(row.propertyId), filter.is);
    const value = row[key];
    if (filter === null) return value === null;
    if (typeof filter === 'object') {
      if ('in' in filter) return filter.in.includes(value);
      if ('gte' in filter || 'lte' in filter || 'lt' in filter) return value !== null && value !== undefined
        && (!('gte' in filter) || value >= filter.gte) && (!('lte' in filter) || value <= filter.lte) && (!('lt' in filter) || value < filter.lt);
      if ('not' in filter) return value !== filter.not;
      if ('contains' in filter) return String(value || '').toLowerCase().includes(filter.contains.toLowerCase());
      if ('equals' in filter) return String(value || '').toLowerCase() === filter.equals.toLowerCase();
    }
    return value === filter;
  });
  const missing = () => { throw Object.assign(new Error('missing'), { code: 'P2025' }); };
  const present = (row, include) => {
    if (!row) return null;
    const property = properties.get(row.propertyId);
    return structuredClone({ ...row, ...(include ? { property: property ? Object.fromEntries(Object.keys(include.property.select).map(key => [key, property[key]])) : null } : {}) });
  };
  const prisma = {
    user: { findUnique: async ({ where }) => users.get(where.id) || null },
    property: {
      findUnique: async ({ where, select }) => {
        const property = properties.get(where.id);
        return property ? Object.fromEntries(Object.keys(select).map(key => [key, property[key]])) : null;
      },
      findMany: async ({ where, select, take = 20 }) => [...properties.values()].filter(item => matches(item, where))
        .sort((a, b) => a.title.localeCompare(b.title) || a.id - b.id).slice(0, take)
        .map(item => Object.fromEntries(Object.keys(select).map(key => [key, item[key]]))),
    },
    engineering: {
      findUnique: async ({ where, include }) => present(records.get(where.id), include),
      findMany: async ({ where, include, orderBy, skip = 0, take, distinct, select }) => {
        let rows = [...records.values()].filter(item => matches(item, where));
        if (distinct) return [...new Set(rows.map(item => item.cidade))].sort().map(cidade => ({ cidade }));
        if (!orderBy) return rows.reverse().map(item => select ? { id: item.id, dataPedido: item.dataPedido } : present(item, include));
        const direction = orderBy.find(sort => sort.dataPedido).dataPedido.sort === 'desc' ? -1 : 1;
        rows.sort((a, b) => {
          if (orderBy[0].archivedAt) {
            if (Boolean(a.archivedAt) !== Boolean(b.archivedAt)) return a.archivedAt ? 1 : -1;
            if (a.archivedAt && b.archivedAt && +a.archivedAt !== +b.archivedAt) return b.archivedAt - a.archivedAt;
          }
          if (a.dataPedido === null && b.dataPedido !== null) return 1;
          if (b.dataPedido === null && a.dataPedido !== null) return -1;
          return ((a.dataPedido?.getTime() || 0) - (b.dataPedido?.getTime() || 0) || a.id - b.id) * direction;
        });
        return rows.slice(skip, take === undefined ? undefined : skip + take).map(item => select ? { cidade: item.cidade } : present(item, include));
      },
      count: async ({ where } = {}) => [...records.values()].filter(item => matches(item, where)).length,
      create: async ({ data, include }) => {
        const row = { id: ++sequence, propertyId: null, archivedAt: null, cidade: null, matricula: null, dataPedido: null, valorImovel: null, valorAvaliado: null, valorEntradaManual: null, descricao: null, createdAt: new Date(), updatedAt: new Date(), ...data };
        records.set(row.id, row);
        return present(row, include);
      },
      update: async ({ where, data, include }) => {
        const current = records.get(where.id) || missing();
        records.set(current.id, { ...current, ...data, updatedAt: new Date() });
        return present(records.get(current.id), include);
      },
      updateMany: async ({ where, data }) => {
        const row = records.get(where.id);
        if (!row || !matches(row, where)) return { count: 0 };
        records.set(row.id, { ...row, ...data, updatedAt: new Date() });
        return { count: 1 };
      },
    },
  };
  return { prisma, users, properties, records };
}

test('API: autenticação, perfil atual e usuário ativo protegem todas as operações', async t => {
  const { prisma, users } = fixture();
  const app = express();
  app.use(express.json());
  app.use('/engineerings', createEngineeringRouter(prisma, (req, res, next) => {
    if (!req.headers['x-user']) return res.sendStatus(401);
    req.user = { id: Number(req.headers['x-user']), role: 'ADM' };
    next();
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/engineerings`;
  const request = (user, path = '', method = 'GET') => fetch(`${base}${path}`, { method, headers: { ...(user ? { 'X-User': user } : {}), 'Content-Type': 'application/json' }, ...(method === 'POST' || method === 'PATCH' ? { body: JSON.stringify({ imovel: 'Casa' }) } : {}) });
  assert.equal((await request(null)).status, 401);
  assert.equal((await request(null, '?propertyId=10&pageSize=1')).status, 401);
  for (const user of [4, 99]) for (const [method, path] of [['GET', ''], ['GET', '?propertyId=10&pageSize=1'], ['GET', '/1'], ['GET', '/properties?q=Privado'], ['POST', ''], ['PATCH', '/1'], ['PATCH', '/1/archive'], ['DELETE', '/1']]) {
    assert.equal((await request(user, path, method)).status, 401);
  }
  assert.equal((await request(1)).status, 200);
  assert.equal((await request(2)).status, 200);
  assert.equal((await request(3)).status, 200, 'Corretor também acompanha as engenharias.');
  users.get(1).role = 'VISITANTE';
  assert.equal((await request(1)).status, 403, 'O perfil antigo do cookie não pode conceder acesso.');
});

test('API: CRUD independente, vínculo sem alterar mapa, filtros e paginação estável', async t => {
  const { prisma, properties } = fixture();
  const initialProperty = structuredClone(properties.get(10));
  const app = express();
  app.use(express.json());
  app.use('/engineerings', createEngineeringRouter(prisma, (req, res, next) => { req.user = { id: 1 }; next(); }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/engineerings`;
  const request = async (path = '', method = 'GET', body) => {
    const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  const independent = await request('', 'POST', { imovel: 'Exclusivo sem mapa', matricula: '12345', cidade: 'Hortolândia', valorImovel: '250000.90', descricao: 'Aguardando avaliação', dataPedido: '2026-10-20' });
  assert.equal(independent.status, 201);
  assert.equal(independent.data.property, null);
  assert.equal(independent.data.valorEntrada, null, 'Sem avaliação não há entrada automática.');
  assert.equal(independent.data.valorFinanciado, null, 'Sem avaliação não há financiamento calculado.');
  const id = independent.data.id;
  assert.equal((await request(`/${id}`)).data.valorImovel, '250000.90');
  const linked = await request('', 'POST', { imovel: 'Outro imóvel', cidade: 'Sumaré', propertyId: 10, dataPedido: '2026-10-21', valorAvaliado: 0 });
  assert.equal(linked.data.property.code, 'CA0010');
  assert.equal(linked.data.property.ownerName, 'Privado');
  assert.equal(linked.data.valorFinanciado, '0.00', 'Avaliação zero é diferente de não informada.');
  assert.deepEqual(properties.get(10), initialProperty, 'Vincular não muda preço, status ou dados do mapa.');
  const third = await request('', 'POST', { imovel: 'Sem pedido ainda' });
  const page1 = (await request('?pageSize=1')).data;
  assert.equal(page1.items[0].id, linked.data.id);
  assert.equal(page1.total, 3);
  assert.deepEqual(page1.summary, { total: 3, pendentes: 2, avaliadas: 1 });
  assert.deepEqual(page1.cidades, ['Hortolândia', 'Sumaré']);
  assert.equal((await request('?pageSize=1&page=2')).data.items[0].id, id);
  assert.equal((await request('?sort=antigos&pageSize=1&page=3')).data.items[0].id, third.data.id, 'Sem data fica por último nas duas ordens.');
  assert.equal((await request('?q=CA0010')).data.total, 1, 'Busca inclui referência do mapa.');
  assert.equal((await request('?q=aguardando')).data.total, 1, 'Busca inclui descrição.');
  assert.equal((await request('?cidade=sumar%C3%A9&avaliacao=avaliada')).data.total, 1);
  assert.equal((await request('?avaliacao=pendente')).data.total, 2);
  assert.equal((await request('', 'POST', { imovel: 'Inválido', propertyId: 999 })).status, 404);
  assert.equal((await request('?pageSize=0')).status, 400);
  const linkedFilter = (await request('?propertyId=10&pageSize=1')).data;
  assert.equal(linkedFilter.total, 1);
  assert.equal(linkedFilter.items[0].id, linked.data.id);
  assert.equal((await request('?propertyId=10&cidade=sumar%C3%A9&avaliacao=avaliada')).data.total, 1);
  assert.equal((await request('?propertyId=10&avaliacao=pendente')).data.total, 0);
  assert.equal((await request('?propertyId=999')).data.total, 0);
  for (const query of ['propertyId=', 'propertyId=0', 'propertyId=10x', 'propertyId=10&propertyId=11']) {
    assert.equal((await request(`?${query}`)).status, 400, `Filtro inválido recebe 400: ${query}`);
  }
  assert.equal((await request(`/${id}`, 'PATCH', { valorAvaliado: '260001.12', propertyId: 10 })).data.valorAvaliado, '260001.12');
  const multipleLinked = (await request('?propertyId=10&pageSize=1')).data;
  assert.equal(multipleLinked.total, 2, 'O total inclui todas as engenharias do imóvel, mesmo com uma por página.');
  assert.equal(multipleLinked.items[0].id, linked.data.id, 'Filtro mantém a ordem dos pedidos mais recentes.');
  assert.equal((await request('?propertyId=10&pageSize=1&page=2')).data.items[0].id, id);
  assert.equal((await request('?propertyId=10&sort=antigos&pageSize=1')).data.items[0].id, id);
  const unlinked = await request(`/${id}`, 'PATCH', { propertyId: null, dataPedido: null, descricao: '' });
  assert.equal(unlinked.data.propertyId, null);
  assert.equal(unlinked.data.property, null);
  assert.equal(unlinked.data.dataPedido, null);
  assert.equal(unlinked.data.descricao, null);
  const automatic = await request(`/${id}`, 'PATCH', { valorImovel: '326000.00', valorAvaliado: '370000.00' });
  assert.equal(automatic.data.valorEntrada, '30000.00');
  assert.equal(automatic.data.valorFinanciado, '296000.00');
  assert.equal(automatic.data.valorEntradaManual, null);
  const manualEntry = await request(`/${id}`, 'PATCH', { valorEntradaManual: '45123.19' });
  assert.equal(manualEntry.data.valorEntrada, '45123.19');
  const changedValues = await request(`/${id}`, 'PATCH', { valorAvaliado: '400000.00' });
  assert.equal(changedValues.data.valorEntrada, '45123.19', 'Alterar avaliação preserva a entrada manual.');
  assert.equal(changedValues.data.valorFinanciado, '320000.00', 'Financiamento acompanha avaliação mesmo com entrada manual.');
  assert.equal((await request(`/${id}`, 'PATCH', { valorEntradaManual: 0 })).data.valorEntrada, '0.00');
  const automaticAgain = await request(`/${id}`, 'PATCH', { valorEntradaManual: null });
  assert.equal(automaticAgain.data.valorEntrada, '6000.00', 'Remover substituição volta ao cálculo atual.');
  assert.equal((await request(`?q=Exclusivo`)).data.items[0].valorEntrada, '6000.00', 'Listagem inclui entrada calculada.');
  assert.equal((await request(`/${id}`)).data.valorFinanciado, '320000.00', 'Detalhe inclui financiamento calculado.');
  assert.equal((await request(`?q=Exclusivo`)).data.items[0].valorFinanciado, '320000.00', 'Listagem inclui financiamento calculado.');
  const fullyCovered = await request(`/${id}`, 'PATCH', { valorImovel: '338000.00', valorAvaliado: '550000.00' });
  assert.equal(fullyCovered.data.valorEntrada, '0.00', 'Resposta de edição limita a entrada automática ao mínimo zero.');
  assert.equal((await request(`/${id}`)).data.valorEntrada, '0.00', 'Consulta de detalhe não retorna entrada negativa.');
  assert.equal((await request('?q=Exclusivo')).data.items[0].valorEntrada, '0.00', 'Listagem também não retorna entrada negativa.');
  assert.equal((await request(`/${id}`, 'PATCH', { valorEntrada: '999.00' })).status, 400, 'Cliente não grava um valor calculado duplicado.');
  assert.equal((await request(`/${id}`, 'PATCH', { valorFinanciado: '999.00' })).status, 400, 'Cliente não grava financiamento derivado.');
  assert.equal((await request(`/${id}`, 'DELETE')).status, 204);
  assert.ok((await request(`/${id}`)).data.archivedAt, 'O fluxo antigo de exclusão também preserva o registro.');
  assert.equal((await request('?q=Exclusivo')).data.total, 0);
  assert.equal((await request('?q=Exclusivo&situacao=arquivadas')).data.items[0].id, id);
  assert.equal((await request(`/${id}/archive`, 'PATCH', { archived: 'false' })).status, 400);
  assert.equal((await request(`/${id}/archive`, 'PATCH', { archived: false })).status, 204);
  assert.equal((await request('?q=Exclusivo')).data.items[0].id, id);
  assert.equal((await request('/999/archive', 'PATCH', { archived: false })).status, 404);
  assert.deepEqual(properties.get(10), initialProperty);
});

test('API: pesquisa de imóveis inclui proprietário, preço e dados de miniatura', async t => {
  const { prisma, properties } = fixture();
  properties.get(10).photoUrl = 'https://example.test/property.jpg';
  properties.get(10).driveCoverFileId = 'drive-cover-test';
  const app = express();
  app.use(express.json());
  app.use('/engineerings', createEngineeringRouter(prisma, (req, res, next) => { req.user = { id: 2 }; next(); }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/engineerings/properties`;
  const lookup = async query => {
    const response = await fetch(`${base}?${query}`);
    assert.equal(response.status, 200);
    return response.json();
  };
  const found = await lookup(`q=${encodeURIComponent('privado')}`);
  assert.equal(found.length, 1);
  assert.equal(found[0].ownerName, 'Privado');
  assert.equal(found[0].price, 300000);
  assert.equal(found[0].photoUrl, 'https://example.test/property.jpg');
  assert.equal(found[0].driveCoverFileId, 'drive-cover-test');
  assert.equal('ownerWhatsapp' in found[0], false, 'Busca só inclui o nome do proprietário, sem contato.');
  for (const query of ['CA0010', 'Casa do mapa', 'Rua Dez', '300000', '300.000', '300.000,00', 'R$ 300.000,00', '300000.00']) {
    assert.equal((await lookup(`q=${encodeURIComponent(query)}`))[0]?.id, 10, `Busca reconhece ${query}`);
  }
  assert.equal((await lookup('id=10'))[0].ownerName, 'Privado');
  assert.deepEqual(await lookup('id=999'), []);
  assert.deepEqual(await lookup('q=P'), []);
  assert.equal((await fetch(`${base}?id=0`)).status, 400);
  assert.equal((await fetch(`${base}?q=a&q=b`)).status, 400);
});

test('API: validade filtra todas as páginas e distingue vencida, hoje, 30 e 31 dias', async t => {
  const { prisma } = fixture();
  const today = engineeringToday();
  const ids = new Map();
  for (const days of [-1, 0, 30, 31, null]) {
    const record = await prisma.engineering.create({ data: {
      imovel: `Prazo ${days}`, cidade: 'Sumaré', valorAvaliado: days === 30 ? null : '100.00',
      dataPedido: days === null ? null : new Date(`${addEngineeringDays(today, days - 180)}T00:00:00Z`),
    } });
    ids.set(days, record.id);
  }
  const app = express();
  app.use(express.json());
  app.use('/engineerings', createEngineeringRouter(prisma, (req, res, next) => { req.user = { id: 1 }; next(); }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/engineerings`;
  const get = async query => {
    const response = await fetch(`${base}?${query}`);
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.deepEqual((await get('validade=vencidas')).items.map(item => item.id), [ids.get(-1)]);
  assert.deepEqual((await get('validade=validas')).items.map(item => item.id), [ids.get(31), ids.get(30), ids.get(0)]);
  const first = await get('validade=proximas&pageSize=1');
  const second = await get('validade=proximas&pageSize=1&page=2');
  assert.equal(first.total, 2);
  assert.equal(first.items[0].id, ids.get(30));
  assert.equal(second.items[0].id, ids.get(0));
  assert.equal((await get('validade=proximas&avaliacao=avaliada&cidade=Sumar%C3%A9&q=Prazo')).items[0].id, ids.get(0));
  assert.equal((await get('validade=proximas&avaliacao=pendente')).items[0].id, ids.get(30));
  assert.equal((await get('')).total, 5, 'Sem data continua no filtro Todas.');
  await prisma.engineering.create({ data: { imovel: 'Outra', cidade: 'sumaré', archivedAt: new Date() } });
  await prisma.engineering.create({ data: { imovel: 'Longe', cidade: 'Americana' } });
  assert.deepEqual((await get('')).tabs, { all: 6, pending: 2, appraised: 4, expiring: 2, expired: 1, archived: 1 });
  assert.deepEqual((await get('q=Prazo&situacao=arquivadas')).tabs, { all: 5, pending: 1, appraised: 4, expiring: 2, expired: 1, archived: 0 }, 'As abas contam a busca inteira, não a aba aberta.');
  assert.equal((await get('propertyId=10')).tabs, undefined, 'O cartão do imóvel não pede contagem de abas.');
  const urgent = ['1', '2', '3'].map(page => get(`q=Prazo&ordem=urgentes&pageSize=2&page=${page}`));
  assert.deepEqual((await Promise.all(urgent)).flatMap(data => data.items.map(item => item.id)), [0, 30, 31, null, -1].map(days => ids.get(days)), 'A urgência vale para todas as páginas.');
  assert.equal((await fetch(`${base}?ordem=unknown`)).status, 400);
  assert.equal((await fetch(`${base}?validade=unknown`)).status, 400);
});

test('PostgreSQL local: arquivamento preserva o imóvel e a engenharia vinculada', async () => {
  const database = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(database.hostname), 'Este teste só pode usar banco local.');
  assert.equal(database.port, '5433');
  assert.equal(database.pathname, '/motive_local');
  const prisma = new PrismaClient();
  const prefix = `engineering-test-${randomUUID()}`;
  let userId, propertyId, server;
  try {
    userId = (await prisma.user.create({ data: { nome: prefix, email: `${prefix}@example.test`, passwordHash: 'not-a-login-hash', role: 'ASSISTENTE' } })).id;
    propertyId = (await prisma.property.create({ data: { title: prefix, address: 'Endereço de teste', code: prefix, city: 'Sumaré', price: 350000, ownerName: `owner-${prefix}`, photoUrl: 'https://example.test/photo.jpg' } })).id;
    const app = express();
    app.use(express.json());
    app.use('/engineerings', createEngineeringRouter(prisma, (req, res, next) => { req.user = { id: userId, role: 'ADM' }; next(); }));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/engineerings`;
    const request = async (path = '', method = 'GET', body) => {
      const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, data: await response.json().catch(() => null) };
    };
    const created = await request('', 'POST', { imovel: `${prefix}-linked`, propertyId, matricula: '0000123', cidade: 'Sumaré', dataPedido: '2026-10-28', valorImovel: '350000.91', valorAvaliado: '360000.12' });
    assert.equal(created.status, 201);
    assert.equal(created.data.valorImovel, '350000.91');
    assert.equal(created.data.valorAvaliado, '360000.12');
    assert.equal(created.data.valorEntrada, '62000.81');
    assert.equal(created.data.valorFinanciado, '288000.10');
    assert.equal(created.data.dataPedido.slice(0, 10), '2026-10-28');
    assert.equal(created.data.property.id, propertyId);
    assert.equal(created.data.property.ownerName, `owner-${prefix}`);
    assert.equal((await request(`/properties?q=owner-${prefix}`)).data[0].photoUrl, 'https://example.test/photo.jpg');
    assert.equal(created.data.matricula, '0000123');
    const independent = await request('', 'POST', { imovel: `${prefix}-independent`, dataPedido: '2026-10-27' });
    assert.equal(independent.status, 201);
    assert.equal(independent.data.propertyId, null);
    const firstPage = (await request(`?q=${prefix}&pageSize=1`)).data;
    const secondPage = (await request(`?q=${prefix}&pageSize=1&page=2`)).data;
    assert.equal(firstPage.total, 2);
    assert.equal(firstPage.items[0].id, created.data.id);
    assert.equal(secondPage.items[0].id, independent.data.id);
    const linkedPage = (await request(`?propertyId=${propertyId}&pageSize=1`)).data;
    assert.equal(linkedPage.total, 1, 'Filtro do imóvel é aplicado pelo PostgreSQL antes da paginação.');
    assert.equal(linkedPage.items[0].id, created.data.id);
    assert.equal((await request(`?q=${prefix}&avaliacao=pendente`)).data.total, 1);
    assert.equal((await request(`?q=${prefix}&cidade=Sumar%C3%A9&avaliacao=avaliada`)).data.total, 1);
    const today = engineeringToday();
    const expiryIds = new Map();
    for (const days of [-1, 0, 30, 31, null]) {
      const edge = await request('', 'POST', { imovel: `${prefix}-validity-${days}`, cidade: 'Sumaré',
        dataPedido: days === null ? null : addEngineeringDays(today, days - 180), valorAvaliado: days === 30 ? null : '100.00' });
      assert.equal(edge.status, 201);
      expiryIds.set(days, edge.data.id);
    }
    const expiryQuery = `q=${prefix}-validity`;
    const expiring = (await request(`?${expiryQuery}&validade=proximas&pageSize=1`)).data;
    assert.equal(expiring.total, 2);
    assert.equal(expiring.items[0].id, expiryIds.get(30));
    assert.equal((await request(`?${expiryQuery}&validade=proximas&pageSize=1&page=2`)).data.items[0].id, expiryIds.get(0));
    assert.equal((await request(`?${expiryQuery}&validade=validas`)).data.total, 3);
    const urgent = (await request(`?${expiryQuery}&ordem=urgentes&pageSize=4`)).data;
    assert.deepEqual(urgent.items.map(item => item.id), [0, 30, 31, null].map(days => expiryIds.get(days)));
    assert.equal((await request(`?${expiryQuery}&ordem=urgentes&pageSize=4&page=2`)).data.items[0].id, expiryIds.get(-1));
    assert.deepEqual(urgent.tabs, { all: 5, pending: 1, appraised: 4, expiring: 2, expired: 1, archived: 0 });
    assert.deepEqual((await request(`?${expiryQuery}&validade=vencidas`)).data.items.map(item => item.id), [expiryIds.get(-1)]);
    assert.equal((await request(`?${expiryQuery}&validade=proximas&avaliacao=avaliada&cidade=Sumar%C3%A9`)).data.items[0].id, expiryIds.get(0));
    await request(`/${expiryIds.get(-1)}`, 'PATCH', { dataPedido: today });
    assert.equal((await request(`?${expiryQuery}&validade=vencidas`)).data.total, 0, 'Alterar pedido recalcula validade automaticamente.');
    assert.equal((await request(`?${expiryQuery}`)).data.total, 5, 'Registro sem data só participa de Todas.');
    assert.equal((await request(`/${created.data.id}`, 'PATCH', { valorEntradaManual: '45123.19' })).data.valorEntrada, '45123.19');
    assert.equal((await prisma.engineering.findUnique({ where: { id: created.data.id } })).valorEntradaManual.toFixed(2), '45123.19');
    assert.equal((await request(`/${created.data.id}`, 'PATCH', { valorEntradaManual: 0 })).data.valorEntrada, '0.00');
    const updated = await request(`/${created.data.id}`, 'PATCH', { valorAvaliado: '370000.02', descricao: 'Laudo recebido' });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.valorEntrada, '0.00', 'Entrada manual zero continua definida ao mudar avaliação.');
    assert.equal(updated.data.valorFinanciado, '296000.02');
    const automaticAgain = await request(`/${created.data.id}`, 'PATCH', { valorEntradaManual: null });
    assert.equal(automaticAgain.data.valorEntrada, '54000.89');
    const saved = await prisma.engineering.findUnique({ where: { id: created.data.id } });
    assert.equal(saved.valorAvaliado.toFixed(2), '370000.02');
    assert.equal(saved.descricao, 'Laudo recebido');
    assert.equal(saved.valorEntradaManual, null);
    const originalProperty = await prisma.property.findUnique({ where: { id: propertyId } });
    assert.equal(originalProperty.price, 350000);
    assert.equal(originalProperty.status, 'Disponível');
    const linkedPath = `/${created.data.id}`;
    assert.equal((await request(`${linkedPath}/archive`, 'PATCH', { archived: true })).status, 204);
    const archived = (await request(linkedPath)).data;
    assert.ok(archived.archivedAt);
    assert.equal(archived.propertyId, propertyId);
    assert.equal(archived.matricula, created.data.matricula);
    assert.equal(archived.valorAvaliado, '370000.02');
    assert.equal(archived.descricao, 'Laudo recebido');
    assert.deepEqual(await prisma.property.findUnique({ where: { id: propertyId } }), originalProperty);
    assert.equal((await request(`?propertyId=${propertyId}`)).data.total, 0);
    assert.equal((await request(`?propertyId=${propertyId}&situacao=arquivadas`)).data.items[0].id, archived.id);
    const history = `?propertyId=${propertyId}&situacao=historico&pageSize=1`;
    assert.equal((await request(history)).data.items[0].id, archived.id, 'O mapa ainda pode consultar os valores arquivados.');
    assert.equal((await request(`${linkedPath}/archive`, 'PATCH', { archived: true })).status, 204);
    assert.equal((await request(linkedPath)).data.archivedAt, archived.archivedAt, 'Repetir a mesma operação preserva a data de arquivamento.');
    const active = await request('', 'POST', { imovel: `${prefix}-new-linked`, propertyId, dataPedido: '2026-10-01' });
    assert.equal(active.status, 201);
    assert.equal((await request(history)).data.items[0].id, active.data.id, 'O mapa dá preferência a uma engenharia ativa.');
    assert.equal((await request(`${linkedPath}/archive`, 'PATCH', { archived: false })).status, 204);
    assert.equal((await request(history)).data.items[0].id, archived.id, 'Depois de restaurar, volta a valer a data do pedido.');
    await prisma.property.delete({ where: { id: propertyId } });
    propertyId = null;
    const afterPropertyRemoval = (await request(`/${created.data.id}`)).data;
    assert.equal(afterPropertyRemoval.propertyId, null);
    assert.equal(afterPropertyRemoval.property, null);
    assert.equal(afterPropertyRemoval.imovel, `${prefix}-linked`);
    assert.equal(afterPropertyRemoval.valorAvaliado, '370000.02');
    assert.equal((await request(`/${independent.data.id}`, 'DELETE')).status, 204);
    assert.ok((await request(`/${independent.data.id}`)).data.archivedAt);
    await prisma.user.update({ where: { id: userId }, data: { role: 'CORRETOR' } });
    assert.equal((await request()).status, 200, 'Corretor também acompanha as engenharias.');
    await prisma.user.update({ where: { id: userId }, data: { isActive: false } });
    assert.equal((await request()).status, 401, 'Desativar o usuário no banco revoga o acesso imediatamente.');
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await prisma.engineering.deleteMany({ where: { imovel: { startsWith: prefix } } });
    if (propertyId) await prisma.property.deleteMany({ where: { id: propertyId } });
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  }
});

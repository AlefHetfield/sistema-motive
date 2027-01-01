// Interessados: cada pessoa vê e muda só os que atende, administradores veem todos; e o cadastro que vira cliente.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import express from 'express';
import { PrismaClient } from '@prisma/client';
import { closeLeadAsClient, createLeadRouter, leadData, leadScope } from '../api/leadRoutes.js';
import { phoneDigits } from '../frontend/src/utils/leadOptions.js';

const broker = { id: 7, role: 'CORRETOR' }, admin = { id: 1, role: 'ADM' };
const refused = (body, user = broker, status = 400, options) => assert.throws(() => leadData(body, user, options), error => error.status === status, JSON.stringify(body));

test('o cadastro é conferido campo a campo', () => {
  assert.deepEqual(leadData({ name: '  MARIA DA silva ', phone: '(19) 99999-0000', cities: ['Sumaré', ' Sumaré ', ''], propertyTypes: ['Casa'], bedrooms: 3, maxPrice: 350000, nextContactAt: '2027-01-04' }, broker, { creating: true }), {
    name: 'Maria da Silva', phone: '19999990000', cities: ['Sumaré'], propertyTypes: ['Casa'], bedrooms: 3, maxPrice: 350000, nextContactAt: new Date('2027-01-04T00:00:00Z'),
  }, 'nome no padrão dos clientes, WhatsApp só com dígitos e cidade sem repetir');
  for (const body of [null, [], {}, { phone: '19999990000' }, { name: ' ' }, { name: 'x'.repeat(161) }]) refused(body, broker, 400, { creating: true });
  for (const body of [
    {}, { id: 3 }, { clientId: 3 }, { createdByName: 'x' }, { phone: '9999' }, { phone: 19999990000 }, { source: 'Rádio' }, { propertyTypes: ['Castelo'] }, { cities: 'Sumaré' }, { bedrooms: 0 }, { bedrooms: 2.5 },
    { maxPrice: -1 }, { maxPrice: '350000' }, { income: Infinity }, { nextContactAt: '2027-02-30' }, { nextContactAt: '04/01/2027' }, { stage: 'WON' }, { stage: 'x' }, { lostReason: 'porque sim' }, { propertyId: 'a' }, { name: { set: 'x' } },
  ]) refused(body);
  refused({ ownerId: 8 }, broker, 403);
  refused({ ownerId: 8 }, { id: 2, role: 'ASSISTENTE' }, 403);
  assert.deepEqual(leadData({ ownerId: 8 }, admin), { ownerId: 8 });
});

test('WhatsApp com DDD, com ou sem o 55', () => {
  assert.equal(phoneDigits('+55 (19) 98888-7777'), '19988887777');
  assert.equal(phoneDigits('019 3888-7777'), '1938887777');
  assert.equal(phoneDigits('55 99999-1111'), '55999991111', 'DDD 55 não é o código do país');
  for (const value of ['', null, '98888-7777', '123456789012345']) assert.equal(phoneDigits(value), '');
});

test('só administradores alcançam os interessados dos outros', () => {
  assert.deepEqual(leadScope(admin), {});
  for (const role of ['CORRETOR', 'ASSISTENTE', undefined, 'QUALQUER']) assert.deepEqual(leadScope({ id: 7, role }), { ownerId: 7 });
});

// Cria e apaga só os próprios registros, e recusa banco remoto.
test('API com PostgreSQL: permissões, contatos, encerramento e virar cliente', { timeout: 60_000 }, async () => {
  const database = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(database.hostname), 'Este teste só pode usar banco local.');
  const prisma = new PrismaClient();
  const prefix = `lead-test-${randomUUID()}`, userIds = [], clientIds = [], propertyIds = [];
  let server;
  try {
    const person = async (name, role, isActive = true) => {
      const user = await prisma.user.create({ data: { nome: `${prefix} ${name}`, email: `${prefix}-${name}@example.test`, passwordHash: 'not-a-login-hash', role, isActive } });
      userIds.push(user.id);
      return user;
    };
    const [boss, ana, beto, helper, gone] = [await person('chefe', 'ADM'), await person('ana', 'CORRETOR'), await person('beto', 'CORRETOR'), await person('assistente', 'ASSISTENTE'), await person('saiu', 'CORRETOR', false)];
    const property = await prisma.property.create({ data: { code: 'AP-123', title: 'Imóvel de teste', address: 'Rua Um, 1', status: 'Disponível' } });
    propertyIds.push(property.id);
    const app = express();
    app.use(express.json());
    app.use('/leads', createLeadRouter(prisma, async (req, res, next) => { req.user = await prisma.user.findUnique({ where: { id: Number(req.headers['x-user']) || 0 } }); if (req.user) next(); else res.status(401).end(); }));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => { server.once('listening', resolve); });
    const call = async (user, method, path, body) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/leads${path}`, { method, headers: { 'x-user': String(user?.id || ''), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: response.status, data: response.status === 204 ? null : await response.json().catch(() => null) };
    };
    const names = async user => (await call(user, 'GET', '/')).data.leads.filter(lead => lead.ownerName.startsWith(prefix)).map(lead => lead.name).sort();
    const kinds = async (user, id) => (await call(user, 'GET', `/${id}/events`)).data.map(item => [item.kind, item.stage, item.text].filter(Boolean).join(' '));

    assert.equal((await call(null, 'GET', '/')).status, 401);
    const made = await call(ana, 'POST', '/', { name: 'carla teste', phone: '19 99999-0001', propertyId: property.id, maxPrice: 350000.5, nextContactAt: '2027-01-04' });
    assert.equal(made.status, 201);
    assert.deepEqual([made.data.name, made.data.ownerId, made.data.stage, made.data.maxPrice, made.data.nextContactAt, made.data.property.code, made.data.clientId], ['Carla Teste', ana.id, 'NEW', 350000.5, '2027-01-04', 'AP-123', null]);
    const carla = made.data.id;
    const davi = (await call(beto, 'POST', '/', { name: 'Davi Teste' })).data.id;
    const eva = (await call(helper, 'POST', '/', { name: 'Eva Teste' })).data.id;

    assert.deepEqual(await names(ana), ['Carla Teste']);
    assert.deepEqual(await names(beto), ['Davi Teste']);
    assert.deepEqual(await names(helper), ['Eva Teste'], 'o assistente também vê só os seus');
    assert.deepEqual(await names(boss), ['Carla Teste', 'Davi Teste', 'Eva Teste']);
    assert.deepEqual((await call(ana, 'GET', '/')).data.owners, [], 'só o administrador recebe a lista de pessoas');
    const owners = (await call(boss, 'GET', '/')).data.owners;
    assert.ok(owners.some(user => user.id === ana.id) && !owners.some(user => user.id === gone.id));

    // O interessado de outra pessoa não existe, por nenhum caminho.
    for (const user of [beto, helper]) {
      for (const [method, path, body] of [['GET', `/${carla}/events`], ['PATCH', `/${carla}`, { details: 'x' }], ['POST', `/${carla}/contacts`, { nextContactAt: null }]]) assert.equal((await call(user, method, path, body)).status, 404, `${method} ${path}`);
    }
    assert.equal((await call(ana, 'DELETE', `/${carla}`)).status, 403, 'excluir de vez é do administrador');
    assert.equal((await call(ana, 'PATCH', `/${carla}`, { ownerId: beto.id })).status, 403);
    assert.equal((await call(ana, 'POST', '/', { name: 'X', ownerId: beto.id })).status, 403);

    const talked = await call(ana, 'POST', `/${carla}/contacts`, { text: 'Quer ver no sábado', nextContactAt: '2027-01-09', stage: 'VISITING' });
    assert.deepEqual([talked.data.stage, talked.data.nextContactAt, Boolean(talked.data.lastContactAt)], ['VISITING', '2027-01-09', true]);
    assert.equal((await call(ana, 'POST', `/${carla}/contacts`, { text: 'sem data' })).status, 400, 'contato pede a próxima data, nem que seja nenhuma');
    assert.equal((await call(ana, 'POST', `/${carla}/contacts`, { nextContactAt: null, stage: 'LOST' })).status, 400);
    assert.deepEqual(await kinds(ana, carla), ['CONTACT VISITING Quer ver no sábado', 'CREATED']);

    const lost = await call(ana, 'PATCH', `/${carla}`, { stage: 'LOST', lostReason: 'Não responde' });
    assert.deepEqual([lost.data.stage, lost.data.lostReason, lost.data.nextContactAt, Boolean(lost.data.closedAt)], ['LOST', 'Não responde', null, true]);
    assert.equal((await call(ana, 'PATCH', `/${carla}`, { nextContactAt: '2027-01-09' })).status, 409);
    const back = await call(ana, 'PATCH', `/${carla}`, { stage: 'CLOSING', nextContactAt: '2027-01-09' });
    assert.deepEqual([back.data.stage, back.data.lostReason, back.data.nextContactAt, back.data.closedAt], ['CLOSING', null, '2027-01-09', null]);

    // Trocar quem atende: sai da lista de um e entra na do outro.
    assert.equal((await call(boss, 'PATCH', `/${carla}`, { ownerId: gone.id })).status, 400, 'pessoa sem acesso não recebe');
    assert.equal((await call(boss, 'PATCH', `/${carla}`, { ownerId: beto.id })).data.ownerId, beto.id);
    assert.deepEqual([await names(ana), await names(beto)], [[], ['Carla Teste', 'Davi Teste']]);
    assert.match((await kinds(beto, carla))[0], /^OWNER .* ana → .* beto$/);
    await assert.rejects(prisma.user.delete({ where: { id: beto.id } }), 'quem atende não some do banco com interessados');

    // Virar cliente: junto com a criação do cliente, e só por quem alcança o interessado.
    const convert = (user, leadId) => prisma.$transaction(async tx => {
      const client = await tx.client.create({ data: { nome: 'Carla Teste', corretor: 'Teste' } });
      await closeLeadAsClient(tx, user, leadId, client.id);
      clientIds.push(client.id);
      return client.id;
    });
    const before = await prisma.client.count();
    await assert.rejects(convert(helper, carla), error => error.status === 409);
    assert.equal(await prisma.client.count(), before, 'sem o interessado, o cliente também não é criado');
    const clientId = await convert(boss, carla);
    const won = (await call(beto, 'GET', '/')).data.leads.find(lead => lead.id === carla);
    assert.deepEqual([won.stage, won.clientId, won.nextContactAt], ['WON', clientId, null]);
    await assert.rejects(convert(boss, carla), error => error.status === 409, 'uma vez só');
    assert.equal((await call(beto, 'PATCH', `/${carla}`, { stage: 'TALKING' })).status, 409);
    await prisma.client.update({ where: { id: clientId }, data: { excluidoEm: new Date() } });
    const reopened = await call(beto, 'PATCH', `/${carla}`, { stage: 'TALKING' });
    assert.deepEqual([reopened.data.stage, reopened.data.clientId], ['TALKING', null], 'com o cliente na lixeira, dá para retomar');

    await prisma.property.delete({ where: { id: property.id } });
    assert.equal((await call(beto, 'GET', '/')).data.leads.find(lead => lead.id === carla).property, null, 'imóvel excluído não leva o interessado junto');
    assert.equal((await call(boss, 'DELETE', `/${eva}`)).status, 204);
    assert.equal((await call(boss, 'DELETE', `/${eva}`)).status, 404);
    assert.equal((await call(beto, 'PATCH', `/${davi}`, { propertyId: property.id })).status, 400);
  } finally {
    server?.close();
    await prisma.lead.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.client.deleteMany({ where: { id: { in: clientIds } } });
    await prisma.property.deleteMany({ where: { id: { in: propertyIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});

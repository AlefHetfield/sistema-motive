import express from 'express';

// Todo lugar que lê clientes precisa deste filtro: quem está na lixeira continua no banco.
export const NOT_IN_TRASH = Object.freeze({ excluidoEm: null });

// Depois deste prazo na lixeira, o cliente é apagado de vez.
const TRASH_DAYS = 90;
const TRASH_MS = TRASH_DAYS * 24 * 60 * 60 * 1000;

export const reportClients = prisma => prisma.client.findMany({ where: NOT_IN_TRASH });

// Apaga de vez um cliente da lixeira, com contratos e simulações (as tarefas ficam, sem o vínculo).
// Não tem volta: `since` é conferido na hora de apagar, para não levar quem acabou de ser restaurado.
const purgeClient = (prisma, id, since, userName) => prisma.$transaction(async tx => {
  const where = { id, excluidoEm: since };
  const client = await tx.client.findFirst({ where, select: { nome: true } });
  if (!client || !(await tx.client.deleteMany({ where })).count) return false;
  await tx.activityLog.create({ data: { clientId: id, clientNome: client.nome || 'Cliente sem nome', action: 'purged', userName } });
  return true;
});

// Limpeza diária. Devolve quantos clientes apagou; a falha em um não impede os outros.
export async function purgeExpiredClients(prisma) {
  const since = { lt: new Date(Date.now() - TRASH_MS) };
  const expired = await prisma.client.findMany({ where: { excluidoEm: since }, select: { id: true } });
  let purged = 0;
  for (const { id } of expired) {
    try {
      if (await purgeClient(prisma, id, since, 'Limpeza automática')) purged += 1;
    } catch (error) {
      console.error(`Erro ao apagar o cliente ${id} da lixeira:`, error.code || error.name);
    }
  }
  return purged;
}

const notFound = res => res.status(404).json({ error: 'Cliente não encontrado.' });
const validId = id => Number.isInteger(id) && id > 0 && id <= 2147483647;

// Montado em /api/clients antes das outras rotas de cliente, depois da checagem de acesso.
export function createClientTrashRouter(prisma) {
  const router = express.Router();

  // Muda o cliente e registra quem fez, juntos. Devolve false se o cliente não estava na situação esperada.
  const move = (id, user, { from, data, action }) => prisma.$transaction(async tx => {
    const { count } = await tx.client.updateMany({ where: { id, excluidoEm: from }, data: { ...data, ultimoUsuarioAlteracao: user.nome } });
    if (!count) return false;
    const { nome, status } = await tx.client.findUnique({ where: { id }, select: { nome: true, status: true } });
    // Status igual antes e depois: a lixeira não reinicia a contagem de dias na etapa.
    await tx.activityLog.create({ data: { clientId: id, clientNome: nome || 'Cliente sem nome', action, statusAntes: status, statusDepois: status, userName: user.nome } });
    return true;
  });

  router.get('/trash', async (_req, res) => {
    try {
      const clients = await prisma.client.findMany({
        where: { excluidoEm: { not: null } },
        select: { id: true, nome: true, status: true, corretor: true, imovel: true, excluidoEm: true, excluidoPor: true, _count: { select: { contratos: true, simulacoes: true } } },
        orderBy: [{ excluidoEm: 'desc' }, { id: 'desc' }],
      });
      res.json(clients.map(({ _count, ...client }) => ({ ...client, apagaEm: new Date(client.excluidoEm.getTime() + TRASH_MS), contratos: _count.contratos, simulacoes: _count.simulacoes })));
    } catch (error) {
      console.error('Erro ao abrir a lixeira de clientes:', error.code || error.name);
      res.status(500).json({ error: 'Não foi possível abrir a lixeira.' });
    }
  });

  router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!validId(id)) return notFound(res);
    try {
      const moved = await move(id, req.user, { from: null, action: 'deleted', data: { excluidoEm: new Date(), excluidoPor: req.user.nome } });
      return moved ? res.status(204).send() : notFound(res);
    } catch (error) {
      console.error('Erro ao excluir cliente:', error.code || error.name);
      res.status(500).json({ error: 'Não foi possível excluir o cliente.' });
    }
  });

  router.post('/:id/restore', async (req, res) => {
    const id = Number(req.params.id);
    if (!validId(id)) return notFound(res);
    try {
      const moved = await move(id, req.user, { from: { not: null }, action: 'restored', data: { excluidoEm: null, excluidoPor: null } });
      return moved ? res.json({ ok: true }) : res.status(404).json({ error: 'Este cliente não está na lixeira.' });
    } catch (error) {
      console.error('Erro ao restaurar cliente:', error.code || error.name);
      res.status(500).json({ error: 'Não foi possível restaurar o cliente.' });
    }
  });

  router.delete('/:id/permanent', async (req, res) => {
    if (req.user.role !== 'ADM') return res.status(403).json({ error: 'Só administradores podem apagar um cliente de vez.' });
    const id = Number(req.params.id);
    if (!validId(id)) return notFound(res);
    try {
      const purged = await purgeClient(prisma, id, { not: null }, req.user.nome);
      return purged ? res.status(204).send() : res.status(404).json({ error: 'Este cliente não está na lixeira.' });
    } catch (error) {
      console.error('Erro ao apagar cliente da lixeira:', error.code || error.name);
      res.status(500).json({ error: 'Não foi possível apagar o cliente.' });
    }
  });

  // Contratos, simulações e histórico de quem está na lixeira ficam guardados, mas não abrem nem mudam.
  router.use('/:id', async (req, res, next) => {
    const id = parseInt(req.params.id); // mesma leitura das rotas seguintes
    if (Number.isNaN(id)) return next();
    if (!validId(id)) return notFound(res);
    try {
      return await prisma.client.findUnique({ where: { id, ...NOT_IN_TRASH }, select: { id: true } }) ? next() : notFound(res);
    } catch {
      res.status(503).json({ error: 'Não foi possível buscar o cliente.' });
    }
  });
  return router;
}

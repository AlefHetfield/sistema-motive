import express from 'express';

const MAX_NAME = 160; // o mesmo limite do cadastro
const MAX_ITEMS = 5000;

function readItems(body) {
  const items = body?.items;
  const valid = Array.isArray(items) && items.length > 0 && items.length <= MAX_ITEMS && items.every(item => Number.isInteger(item?.id) && item.id > 0 && item.id <= 2147483647
    && typeof item.from === 'string' && typeof item.to === 'string' && item.to.trim() && item.to.trim().length <= MAX_NAME);
  if (!valid || new Set(items.map(item => item.id)).size !== items.length) return null;
  return items.map(item => ({ id: item.id, from: item.from, to: item.to.trim() }));
}

// Montado em /api/clients, depois da checagem de acesso.
export function createClientNamesRouter(prisma) {
  const router = express.Router();

  // Troca vários nomes de uma vez. Só muda quem ainda tem o nome que a pessoa conferiu (`from`).
  router.post('/names', async (req, res) => {
    if (req.user.role !== 'ADM') return res.status(403).json({ error: 'Só administradores podem padronizar os nomes.' });
    const items = readItems(req.body);
    if (!items) return res.status(400).json({ error: 'Lista de nomes inválida.' });
    try {
      const renamed = await prisma.$transaction(async tx => {
        // Em SQL porque o Prisma mudaria a data da última alteração: o cadastro em si continua o mesmo.
        const rows = await tx.$queryRaw`
          UPDATE "clients" AS client SET "nome" = item."to"
          FROM unnest(${items.map(item => item.id)}::int[], ${items.map(item => item.from)}::text[], ${items.map(item => item.to)}::text[]) AS item("id", "from", "to")
          WHERE client."id" = item."id" AND client."nome" = item."from" AND client."excluidoEm" IS NULL
          RETURNING client."id", item."from", item."to", client."status"
        `;
        // No histórico fica o nome de antes.
        await tx.activityLog.createMany({ data: rows.map(row => ({ clientId: row.id, clientNome: row.from, action: 'renamed', statusAntes: row.status, statusDepois: row.status, userName: req.user.nome })) });
        return rows.map(({ id, from, to }) => ({ id, from, to }));
      });
      res.json({ renamed });
    } catch (error) {
      console.error('Erro ao padronizar nomes de clientes:', error.code || error.name);
      res.status(500).json({ error: 'Não foi possível padronizar os nomes.' });
    }
  });
  return router;
}

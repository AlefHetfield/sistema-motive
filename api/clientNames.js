import { clientName } from '../frontend/src/utils/clientName.js';

const seen = value => value.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Os clientes com o nome fora do padrão: como está (`from`) e como fica (`to`). Espaço a mais, que ninguém vê, não conta. */
export const nameFixes = clients => clients
  .filter(client => client.nome && clientName(client.nome) !== seen(client.nome))
  .map(client => ({ id: client.id, from: client.nome, to: clientName(client.nome) }));

/**
 * Acerta quem foi cadastrado antes de o padrão existir, inclusive na lixeira. Devolve quantos mudaram; os próximos já são
 * salvos no padrão, então rodar de novo não muda nada. O nome de antes fica no histórico do cliente.
 */
export async function standardizeClientNames(prisma, where = {}) {
  const items = nameFixes(await prisma.client.findMany({ where, select: { id: true, nome: true } }));
  if (!items.length) return 0;
  return prisma.$transaction(async tx => {
    // Em SQL porque o Prisma mudaria a data da última alteração: o cadastro em si continua o mesmo.
    // Só muda quem ainda tem o nome lido acima: outro servidor pode ter chegado antes.
    const rows = await tx.$queryRaw`
      UPDATE "clients" AS client SET "nome" = item."to"
      FROM unnest(${items.map(item => item.id)}::int[], ${items.map(item => item.from)}::text[], ${items.map(item => item.to)}::text[]) AS item("id", "from", "to")
      WHERE client."id" = item."id" AND client."nome" = item."from"
      RETURNING client."id", item."from", client."status"
    `;
    await tx.activityLog.createMany({ data: rows.map(row => ({ clientId: row.id, clientNome: row.from, action: 'renamed', statusAntes: row.status, statusDepois: row.status, userName: 'Sistema' })) });
    return rows.length;
  });
}

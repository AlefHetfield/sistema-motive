import { Prisma } from '@prisma/client';
import { cityName } from '../frontend/src/utils/cityName.js';
import { clientName } from '../frontend/src/utils/clientName.js';
import { propertyName } from '../frontend/src/utils/clientPlace.js';

// Os campos com um jeito certo de escrever, e como a correção aparece no histórico do cliente.
const STANDARDS = {
  nome: { fix: clientName, action: 'renamed' },
  imovel: { fix: propertyName, action: 'property_renamed' },
  cidade: { fix: cityName, action: 'city_renamed' },
};
export const STANDARD_ACTIONS = Object.values(STANDARDS).map(item => item.action);

const seen = value => value.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Os clientes com o campo fora do padrão: como está (`from`) e como fica (`to`). Espaço a mais, que ninguém vê, não conta. */
export const clientFixes = (clients, field) => clients
  .filter(client => client[field] && seen(STANDARDS[field].fix(client[field])) !== seen(client[field]))
  .map(client => ({ id: client.id, from: client[field], to: STANDARDS[field].fix(client[field]) }));

/**
 * Acerta quem foi cadastrado antes de o padrão existir, inclusive na lixeira. Devolve quantos mudaram; os próximos já são
 * salvos no padrão, então rodar de novo não muda nada. O valor de antes fica no histórico do cliente.
 */
async function standardize(prisma, field, where) {
  const items = clientFixes(await prisma.client.findMany({ where, select: { id: true, [field]: true } }), field);
  if (!items.length) return 0;
  const column = Prisma.raw(`"${field}"`);
  return prisma.$transaction(async tx => {
    // Em SQL porque o Prisma mudaria a data da última alteração: o cadastro em si continua o mesmo.
    // Só muda quem ainda tem o valor lido acima: outro servidor pode ter chegado antes.
    const rows = await tx.$queryRaw`
      UPDATE "clients" AS client SET ${column} = item."to"
      FROM unnest(${items.map(item => item.id)}::int[], ${items.map(item => item.from)}::text[], ${items.map(item => item.to)}::text[]) AS item("id", "from", "to")
      WHERE client."id" = item."id" AND client.${column} = item."from"
      RETURNING client."id", item."from", client."status"
    `;
    await tx.activityLog.createMany({ data: rows.map(row => ({ clientId: row.id, clientNome: row.from, action: STANDARDS[field].action, statusAntes: row.status, statusDepois: row.status, userName: 'Sistema' })) });
    return rows.length;
  });
}

export const standardizeClientNames = (prisma, where = {}) => standardize(prisma, 'nome', where);

/** O imóvel e a cidade. Devolve quantos campos mudaram. */
export const standardizeClientPlaces = async (prisma, where = {}) => await standardize(prisma, 'imovel', where) + await standardize(prisma, 'cidade', where);

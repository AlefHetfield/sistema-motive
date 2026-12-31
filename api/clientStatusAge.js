import { Prisma } from '@prisma/client';

// Ir para outra etapa e voltar dentro deste prazo é um engano desfeito, não uma etapa nova.
const UNDO_WINDOW = 15 * 60 * 1000;
const RECENT_TRANSITIONS = 7;

const undone = (back, going) => Boolean(back && going)
  && back.action !== 'created' && going.action !== 'created'
  && going.statusAntes != null && going.statusAntes === back.statusDepois && going.statusDepois === back.statusAntes
  && new Date(back.createdAt) - new Date(going.createdAt) <= UNDO_WINDOW;

// `events`: as mudanças de um cliente, da mais nova para a mais antiga.
function stageStart(events) {
  let index = 0;
  while (undone(events[index], events[index + 1])) index += 2;
  return events[index] || events[0];
}

export function attachStatusSince(clients, transitions) {
  const byClient = new Map();
  for (const event of transitions) {
    if (byClient.has(event.clientId)) byClient.get(event.clientId).push(event);
    else byClient.set(event.clientId, [event]);
  }
  return clients.map(client => {
    const event = stageStart(byClient.get(client.id) || []);
    const statusSince = event && event.statusDepois === client.status
      ? (event.action === 'created' ? client.createdAt : event.createdAt)
      : null;
    return { ...client, statusSince };
  });
}

// Uma consulta para toda a lista; alterações de outros campos não reiniciam a etapa.
export async function withClientStatusSince(prisma, clients) {
  if (!clients.length) return [];
  const transitions = await prisma.$queryRaw`
    SELECT "clientId", "action", "statusAntes", "statusDepois", "createdAt"
    FROM (
      SELECT "id", "clientId", "action", "statusAntes", "statusDepois", "createdAt",
        ROW_NUMBER() OVER (PARTITION BY "clientId" ORDER BY "createdAt" DESC, "id" DESC) AS "recent"
      FROM "activity_logs"
      WHERE "clientId" IN (${Prisma.join(clients.map(client => client.id))})
        AND ("action" = 'created' OR "statusAntes" IS DISTINCT FROM "statusDepois")
    ) AS "transitions"
    WHERE "recent" <= ${RECENT_TRANSITIONS}
    ORDER BY "clientId", "recent"
  `;
  return attachStatusSince(clients, transitions);
}

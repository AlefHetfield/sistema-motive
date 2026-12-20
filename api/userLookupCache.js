// Quase toda rota confere no banco se o usuário da sessão continua ativo e qual é o perfil dele.
// Em produção cada ida ao banco custa caro, então essa leitura fica guardada por alguns segundos.
// Qualquer alteração de usuário feita pelo sistema (desativar, trocar perfil, excluir) apaga o cache na hora;
// só uma alteração feita direto no banco espera o prazo abaixo para valer.
import { Prisma } from '@prisma/client';

export const USER_LOOKUP_TTL_MS = 15_000;
const WRITES = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);

// Só entra no cache a busca por id com campos escolhidos, e nunca a que pede o hash da senha.
const cacheKey = args => {
  const where = args?.where;
  const select = args?.select;
  if (!where || Object.keys(where).length !== 1 || !Number.isInteger(where.id)) return null;
  if (!select || select.passwordHash || Object.values(select).some(value => value !== true)) return null;
  return `${where.id}:${Object.keys(select).sort().join(',')}`;
};

export function userLookupCache({ ttl = USER_LOOKUP_TTL_MS, now = Date.now } = {}) {
  const cache = new Map();
  return Prisma.defineExtension({
    name: 'user-lookup-cache',
    query: {
      user: {
        async $allOperations({ operation, args, query }) {
          if (WRITES.has(operation)) {
            cache.clear();
            try { return await query(args); } finally { cache.clear(); }
          }
          const key = operation === 'findUnique' ? cacheKey(args) : null;
          if (!key) return query(args);
          const hit = cache.get(key);
          if (hit && hit.expires > now()) return hit.value === null ? null : { ...hit.value };
          const value = await query(args);
          cache.set(key, { value: value ? { ...value } : null, expires: now() + ttl });
          return value;
        },
      },
    },
  });
}

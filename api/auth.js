import { decodeSession, encodeSession } from './session.js';

const SESSION_COOKIE = 'motive_session';
const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
});

export function createSession(res, payload) {
  res.cookie(SESSION_COOKIE, encodeSession(payload), { ...cookieOptions(), maxAge: 8 * 60 * 60 * 1000 }); // 8 horas
}

export function destroySession(res) {
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(), path: '/' });
}

// O cookie só diz quem é a pessoa. Se ela continua ativa e qual é o perfil dela vem sempre do banco (com o cache
// curto de userLookupCache.js): desativar, excluir ou trocar o perfil de alguém vale no pedido seguinte.
export function createAuth(prisma) {
  async function requireAuth(req, res, next) {
    const session = decodeSession(req.cookies?.[SESSION_COOKIE]);
    if (!session) return res.status(401).json({ error: 'Não autenticado' });
    let user;
    try {
      user = await prisma.user.findUnique({ where: { id: session.id }, select: { id: true, nome: true, role: true, isActive: true } });
    } catch {
      return res.status(503).json({ error: 'Não foi possível verificar seu acesso.' });
    }
    if (!user?.isActive) return res.status(401).json({ error: 'Sessão inválida. Entre novamente.' });
    req.user = user;
    next();
  }

  const requireRole = (...allowedRoles) => (req, res, next) => requireAuth(req, res, () => {
    if (!allowedRoles.includes(req.user.role)) return res.status(403).json({ error: 'Acesso negado' });
    next();
  });

  return { requireAuth, requireRole };
}

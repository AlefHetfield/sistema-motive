import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { PrismaClient } from '@prisma/client'; // v1.0.1 - Assistente role support
import cron from 'node-cron';
import { buildMonthlyReport, buildFileName, buildWeeklyReport, buildWeeklyFileName, previousReportMonth } from './reportGenerator.js';
import { dispatchReport } from './emailSender.js';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import { contractDownloadName, generateContractDocx, normalizeAndValidateContractData } from './contractGenerator.js';
import { generateContractPreviewPdf } from './contractPreview.js';
import { createPropertyRouter } from './propertyRoutes.js';
import { createMatriculaRouter } from './matriculaRoutes.js';
import { createProspectRouter } from './prospectRoutes.js';
import { createTaskRouter } from './taskRoutes.js';
import { createNoteRouter, createNoteLabelRouter } from './noteRoutes.js';
import { createCalendarRouter } from './calendarRoutes.js';
import { createEngineeringRouter } from './engineeringRoutes.js';
import { createReleaseRouter } from './releaseRoutes.js';
import { closeLeadAsClient, createLeadRouter } from './leadRoutes.js';
import { createMarketRouter } from './marketOverview.js';
import { createWeatherRouter } from './weather.js';
import { lookupReceiptCompany } from './receiptCompany.js';
import { createAuth, createSession, destroySession } from './auth.js';
import { STANDARD_ACTIONS, standardizeClientNames, standardizeClientPlaces } from './clientNames.js';
import { createClientTrashRouter, NOT_IN_TRASH, purgeExpiredClients, reportClients } from './clientTrash.js';
import { withClientStatusSince } from './clientStatusAge.js';
import { createContractListRouter } from './contractList.js';
import { clientWriteData, presentClient, currentClientUser, createCommissionReportHandler, canAccessClients, requireClientAccess } from './clientCommission.js';
import { withSignedStage } from './clientSignedStage.js';
import { userLookupCache } from './userLookupCache.js';
import { cityName } from '../frontend/src/utils/cityName.js';
import { clientName } from '../frontend/src/utils/clientName.js';
import { propertyName } from '../frontend/src/utils/clientPlace.js';

// Configurar Prisma com pool de conexões para Vercel
const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
}).$extends(userLookupCache());

const app = express();

// Middleware
// Compressão Gzip para reduzir tamanho das respostas (até 70% de redução)
app.use(compression({
  level: 6, // Nível de compressão (0-9, 6 é bom balanço)
  threshold: 1024, // Só comprime respostas > 1KB
  type: ['application/json', 'text/html', 'text/css', 'text/javascript', 'application/javascript']
}));

app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
  exposedHeaders: ['Content-Disposition'],
}));
// GETs revalidam com o ETag que o Express já gera: se nada mudou, a resposta é um 304 vazio.
// Rotas com dados mais sensíveis (notas, tarefas, matrículas...) continuam definindo no-store.
app.use((req, res, next) => {
  res.setHeader('Cache-Control', req.method === 'GET' ? 'private, no-cache' : 'private, no-store');
  next();
});
app.use(express.json({ limit: '6mb' }));
app.use(cookieParser());

// ========== AUTENTICAÇÃO E AUTORIZAÇÃO ==========

const { requireAuth, requireRole } = createAuth(prisma);

app.use('/api/properties', createPropertyRouter(prisma, requireAuth));
app.use('/api/matriculas', createMatriculaRouter(requireAuth));
app.use('/api/property-prospects', createProspectRouter(prisma, requireAuth));
app.use('/api/tasks', createTaskRouter(prisma, requireAuth));
// Interessados: cada pessoa vê só os que atende; administradores veem todos.
app.use('/api/leads', createLeadRouter(prisma, requireAuth));
app.use('/api/notes', createNoteRouter(prisma, requireAuth));
app.use('/api/note-labels', createNoteLabelRouter(prisma, requireAuth));
// Agenda da equipe: corretores não acessam.
app.use('/api/calendar', createCalendarRouter(prisma, requireRole('ADM', 'ASSISTENTE')));
app.use('/api/engineerings', createEngineeringRouter(prisma, requireAuth));
app.use('/api/releases', createReleaseRouter(prisma, requireAuth));
app.use('/api/market', createMarketRouter(requireAuth));
app.use('/api/weather', createWeatherRouter(requireAuth));
app.post('/api/receipts/company', requireAuth, async (req, res) => {
  try {
    res.json(await lookupReceiptCompany(req.body?.cnpj));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Não foi possível consultar o CNPJ.' });
  }
});
const resolveClientUser = currentClientUser(prisma);
// Todas as rotas /api/clients/* (dados, contratos, simulações e histórico) ficam fora do alcance do corretor.
app.use('/api/clients', requireAuth, resolveClientUser, requireClientAccess);
// Lixeira: exclusão, restauração e o bloqueio das rotas /api/clients/:id de quem está nela.
app.use('/api/clients', createClientTrashRouter(prisma));

async function getUsersTableColumns() {
  const rows = await prisma.$queryRaw`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users'
  `;

  return new Set(rows.map((row) => row.column_name));
}

function buildUserSelectQuery(columns, { userId = null } = {}) {
  const hasColumn = (columnName) => columns.has(columnName);

  const selectParts = [
    '"id"',
    hasColumn('nome')
      ? `COALESCE(NULLIF(TRIM("nome"), ''), COALESCE("email", 'Usuário sem nome')) AS "nome"`
      : `COALESCE("email", 'Usuário sem nome') AS "nome"`,
    hasColumn('email') ? '"email"' : `NULL::TEXT AS "email"`,
    hasColumn('role')
      ? `CASE WHEN "role" IN ('ADM', 'CORRETOR', 'ASSISTENTE') THEN "role" ELSE 'CORRETOR' END AS "role"`
      : `'CORRETOR'::TEXT AS "role"`,
    hasColumn('isActive') ? 'COALESCE("isActive", true) AS "isActive"' : 'true AS "isActive"',
    hasColumn('lastLogin') ? '"lastLogin"' : 'NULL::TIMESTAMP AS "lastLogin"',
    hasColumn('createdAt') ? '"createdAt"' : 'CURRENT_TIMESTAMP AS "createdAt"',
    hasColumn('mustChangePassword')
      ? 'COALESCE("mustChangePassword", false) AS "mustChangePassword"'
      : 'false AS "mustChangePassword"',
  ];

  const whereClause = Number.isInteger(userId) ? ` WHERE "id" = ${userId}` : '';
  const orderClause = Number.isInteger(userId) ? '' : ' ORDER BY "nome" ASC';

  return `SELECT ${selectParts.join(', ')} FROM "users"${whereClause}${orderClause}`;
}

async function listUsersWithSchemaCompatibility() {
  const columns = await getUsersTableColumns();
  const query = buildUserSelectQuery(columns);
  return prisma.$queryRawUnsafe(query);
}

async function getUserByIdWithSchemaCompatibility(userId) {
  const columns = await getUsersTableColumns();
  const query = buildUserSelectQuery(columns, { userId });
  const rows = await prisma.$queryRawUnsafe(query);
  return rows[0] || null;
}

// ========== ROTAS DE AUTENTICAÇÃO ==========

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    console.log('Tentativa de login:', email);
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email e senha são obrigatórios' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    
    if (!user || !user.isActive) {
      console.log('Usuário não encontrado ou inativo:', email);
      return res.status(401).json({ error: 'Credenciais inválidas' });
    }

    console.log('👤 Usuário encontrado:', { id: user.id, email, role: user.role, nome: user.nome });

    console.log('Comparando senha para:', email);
    const passwordMatch = await bcrypt.compare(password, user.passwordHash);
    console.log('Resultado da comparação:', passwordMatch);
    
    if (!passwordMatch) {
      console.log('Senha incorreta para:', email);
      return res.status(401).json({ error: 'Credenciais inválidas' });
    }

    // Atualiza último login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() }
    });

    // Cria sessão
    const sessionPayload = {
      id: user.id,
      email: user.email,
      role: user.role,
      nome: user.nome
    };
    console.log('📝 Salvando sessão com role:', sessionPayload.role);
    createSession(res, sessionPayload);

    const responseData = {
      id: user.id,
      nome: user.nome,
      email: user.email,
      role: user.role,
      mustChangePassword: user.mustChangePassword
    };
    console.log('✅ Retornando resposta de login com role:', responseData.role);
    res.json(responseData);
  } catch (error) {
    console.error('Erro no login:', error);
    res.status(500).json({ error: 'Erro ao processar login' });
  }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  destroySession(res);
  res.json({ success: true });
});

// Trocar própria senha (não requer ADM)
app.put('/api/auth/change-password', requireAuth, async (req, res) => {
  try {
    const { password } = req.body;
    
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'A senha deve ter no mínimo 6 caracteres' });
    }

    // Hash da nova senha
    const passwordHash = await bcrypt.hash(password, 10);

    // Atualiza a senha do usuário logado
    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: { 
        passwordHash,
        mustChangePassword: false 
      },
      select: {
        id: true,
        nome: true,
        email: true,
        role: true,
        mustChangePassword: true
      }
    });

    res.json(updatedUser);
  } catch (error) {
    console.error('Erro ao trocar senha:', error);
    res.status(500).json({ error: 'Erro ao trocar senha' });
  }
});

// Atualizar próprio perfil (não requer ADM)
app.put('/api/auth/profile', requireAuth, async (req, res) => {
  try {
    const { nome, email } = req.body;

    if (!nome || !email) {
      return res.status(400).json({ error: 'Nome e email são obrigatórios' });
    }

    // Busca o usuário atual no banco de dados
    const currentUser = await prisma.user.findUnique({
      where: { id: req.user.id }
    });

    // Verifica se o email já está em uso por outro usuário
    if (email !== currentUser.email) {
      const existingUser = await prisma.user.findUnique({
        where: { email }
      });

      if (existingUser && existingUser.id !== req.user.id) {
        return res.status(400).json({ error: 'Este email já está em uso' });
      }
    }

    // Atualiza apenas nome e email do usuário logado
    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: { nome, email },
      select: {
        id: true,
        nome: true,
        email: true,
        role: true,
        mustChangePassword: true
      }
    });

    // Atualiza a sessão com os novos dados
    createSession(res, {
      id: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      nome: updatedUser.nome
    });

    res.json(updatedUser);
  } catch (error) {
    console.error('Erro ao atualizar perfil:', error);
    res.status(500).json({ error: 'Erro ao atualizar perfil' });
  }
});

// Verificar sessão atual - otimizado com cache
app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    // Se a sessão existe no cookie e foi validada, confia nela
    // Isso reduz drasticamente o tempo de resposta
    const cachedUser = req.user;
    
    console.log('📌 GET /api/auth/me - Usuário na sessão:', { id: cachedUser?.id, role: cachedUser?.role });
    
    // Busca no banco apenas para validar que ainda está ativo (com timeout)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 segundos max

    let user;
    try {
      user = await Promise.race([
        prisma.user.findUnique({
          where: { id: req.user.id },
          select: {
            id: true,
            nome: true,
            email: true,
            role: true,
            mustChangePassword: true,
            isActive: true
          }
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000))
      ]);
      console.log('✅ Usuário recuperado do banco com role:', user?.role);
    } catch (error) {
      // Se demorou muito, retorna os dados do cookie (cache)
      if (error.message === 'timeout' || error.name === 'AbortError') {
        console.log('⏱️ Timeout - retornando cache com role:', cachedUser?.role);
        return res.json(cachedUser);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }

    if (!user || !user.isActive) {
      destroySession(res);
      return res.status(401).json({ error: 'Sessão inválida' });
    }

    console.log('📤 Retornando GET /api/auth/me com role:', user.role);
    res.json(user);
  } catch (error) {
    console.error('Erro ao verificar sessão:', error);
    res.status(500).json({ error: 'Erro ao verificar sessão' });
  }
});

// Checagem de saúde do Lightsail: só confirma que o servidor responde, sem consultar o banco.
// Consultar o banco a cada 30 s manteria o Neon acordado a noite toda.
app.get('/api/ping', (req, res) => {
  res.json({ status: 'ok' });
});

// Health check para evitar cold start - responde MUITO rápido
app.get('/api/health', async (req, res) => {
  try {
    // Verifica conexão com o banco de dados em paralelo
    // Timeout de 3 segundos para não bloquear a resposta
    const dbCheck = prisma.$queryRaw`SELECT 1`.catch(() => false);
    
    const result = await Promise.race([
      dbCheck,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
    ]).catch(() => false);

    if (result === false) {
      // DB lento mas retorna resposta rápida ao cliente
      return res.json({ 
        status: 'degraded', 
        message: 'Database responding slowly', 
        timestamp: new Date().toISOString() 
      });
    }

    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  } catch (error) {
    // Mesmo em erro, retorna rápido para evitar timeout
    console.error('Health check falhou:', error);
    res.status(503).json({ 
      status: 'error', 
      message: 'Database check timeout',
      timestamp: new Date().toISOString()
    });
  }
});

// Buscar últimas atividades
app.get('/api/activities/recent', requireRole('ADM', 'ASSISTENTE'), async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 9;
    const activities = await prisma.activityLog.findMany({
      // Padronizar muitos clientes de uma vez não pode tomar a lista inteira.
      where: { action: { notIn: STANDARD_ACTIONS } },
      take: limit,
      orderBy: {
        createdAt: 'desc'
      }
    });
    res.json(activities);
  } catch (error) {
    console.error('Erro ao buscar atividades:', error);
    res.status(500).json({ error: 'Erro ao buscar atividades' });
  }
});

// --- ROTAS PARA CLIENTES (Clients) ---

// [READ] Histórico de atividades de um cliente
app.get('/api/clients/:id/activities', requireAuth, async (req, res) => {
  const clientId = parseInt(req.params.id);
  if (!clientId) {
    return res.status(400).json({ error: 'ID do cliente inválido.' });
  }

  try {
    const activities = await prisma.activityLog.findMany({
      where: { clientId },
      take: 20,
      orderBy: { createdAt: 'desc' }
    });
    res.json(activities);
  } catch (error) {
    console.error('Erro ao buscar histórico do cliente:', error);
    res.status(500).json({ error: 'Erro ao buscar histórico do cliente.' });
  }
});

// [READ] Listar simulações habitacionais vinculadas a um cliente
app.get('/api/clients/:id/simulations', requireAuth, async (req, res) => {
  const clientId = parseInt(req.params.id);
  if (!clientId) {
    return res.status(400).json({ error: 'ID do cliente inválido.' });
  }

  try {
    const simulations = await prisma.housingSimulation.findMany({
      where: { clientId },
      take: 30,
      orderBy: { createdAt: 'desc' },
    });
    res.json(simulations);
  } catch (error) {
    console.error('Erro ao buscar simulações do cliente:', error);
    res.status(500).json({ error: 'Erro ao buscar simulações do cliente.' });
  }
});

// [CREATE] Salvar o retrato de uma simulação no cadastro do cliente
app.post('/api/clients/:id/simulations', requireAuth, async (req, res) => {
  const clientId = parseInt(req.params.id);
  const inputSnapshot = req.body?.inputSnapshot;
  const resultSnapshot = req.body?.resultSnapshot;
  if (!clientId) {
    return res.status(400).json({ error: 'ID do cliente inválido.' });
  }
  if (!inputSnapshot || typeof inputSnapshot !== 'object' || !resultSnapshot || typeof resultSnapshot !== 'object') {
    return res.status(400).json({ error: 'Dados da simulação incompletos.' });
  }
  if (JSON.stringify(inputSnapshot).length > 50000 || JSON.stringify(resultSnapshot).length > 50000) {
    return res.status(413).json({ error: 'Dados da simulação excedem o limite permitido.' });
  }

  const numberValue = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const summary = {
    propertyValue: numberValue(resultSnapshot.propertyValue),
    financed: numberValue(resultSnapshot.financed),
    requiredEntry: numberValue(resultSnapshot.requiredEntry),
    firstInstallment: numberValue(resultSnapshot.installment?.total),
    term: numberValue(resultSnapshot.term),
    effectiveRate: numberValue(resultSnapshot.rate?.effective),
    quota: numberValue(resultSnapshot.quota),
  };
  const invalidSummary = Object.values(summary).some((value) => value === null || value < 0)
    || !Number.isInteger(summary.term)
    || summary.term < 1
    || summary.term > 420
    || summary.effectiveRate > 100
    || summary.quota > 100;
  const bank = String(resultSnapshot.bank || '');
  const program = String(resultSnapshot.program || '');
  const system = String(resultSnapshot.system || '');
  if (invalidSummary || !['CAIXA', 'BRADESCO'].includes(bank) || !program || !['SAC', 'PRICE'].includes(system)) {
    return res.status(400).json({ error: 'Resultado da simulação inválido.' });
  }

  try {
    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, nome: true } });
    if (!client) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    const simulation = await prisma.$transaction(async (tx) => {
      const created = await tx.housingSimulation.create({
        data: {
          clientId,
          createdById: req.user.id,
          createdByName: req.user.nome,
          bank,
          program,
          system,
          ...summary,
          inputSnapshot,
          resultSnapshot,
        },
      });
      await tx.client.update({
        where: { id: clientId },
        data: {
          valorFinanciado: summary.financed,
          ultimoUsuarioAlteracao: req.user.nome,
        },
      });
      await tx.activityLog.create({
        data: {
          clientId,
          clientNome: client.nome || 'Cliente sem nome',
          action: 'simulation_created',
          userName: req.user.nome,
        },
      });
      return created;
    });
    res.status(201).json(simulation);
  } catch (error) {
    console.error('Erro ao salvar simulação do cliente:', error);
    res.status(500).json({ error: 'Não foi possível salvar a simulação.' });
  }
});

// [DELETE] Excluir uma simulação criada pelo próprio usuário ou por um administrador
app.delete('/api/clients/:id/simulations/:simulationId', requireAuth, async (req, res) => {
  const clientId = parseInt(req.params.id);
  const simulationId = parseInt(req.params.simulationId);
  if (!clientId || !simulationId) {
    return res.status(400).json({ error: 'Identificador inválido.' });
  }

  try {
    const simulation = await prisma.housingSimulation.findFirst({
      where: { id: simulationId, clientId },
      include: { client: { select: { nome: true } } },
    });
    if (!simulation) {
      return res.status(404).json({ error: 'Simulação não encontrada.' });
    }
    if (req.user.role !== 'ADM' && simulation.createdById !== req.user.id) {
      return res.status(403).json({ error: 'Você não pode excluir esta simulação.' });
    }

    await prisma.$transaction([
      prisma.housingSimulation.delete({ where: { id: simulationId } }),
      prisma.activityLog.create({
        data: {
          clientId,
          clientNome: simulation.client.nome || 'Cliente sem nome',
          action: 'simulation_deleted',
          userName: req.user.nome,
        },
      }),
    ]);
    res.status(204).send();
  } catch (error) {
    console.error('Erro ao excluir simulação do cliente:', error);
    res.status(500).json({ error: 'Não foi possível excluir a simulação.' });
  }
});

// [READ] Listar contratos gerados para um cliente
app.get('/api/clients/:id/contracts', requireAuth, async (req, res) => {
  const clientId = parseInt(req.params.id);
  if (!clientId) return res.status(400).json({ error: 'ID do cliente inválido.' });

  try {
    const contracts = await prisma.contract.findMany({
      where: { clientId },
      take: 30,
      orderBy: { createdAt: 'desc' },
    });
    res.json(contracts);
  } catch (error) {
    console.error('Erro ao buscar contratos do cliente:', error);
    res.status(500).json({ error: 'Erro ao buscar contratos do cliente.' });
  }
});

// Prévia transitória: não persiste contratos nem dados do formulário.
app.post('/api/contracts/preview', requireAuth, async (req, res) => {
  const controller = new AbortController();
  res.on('close', () => controller.abort());
  try {
    const document = await generateContractPreviewPdf(req.body, { signal: controller.signal });
    if (controller.signal.aborted) return;
    res.set('Cache-Control', 'no-store');
    res.type('application/pdf').send(document);
  } catch (error) {
    if (!controller.signal.aborted) res.status(error.status || 500).json({ error: error.status ? error.message : 'Não foi possível montar a prévia do contrato.' });
  }
});

// [READ] Contratos gerados: a lista e um contrato inteiro
app.use('/api/contracts', requireAuth, createContractListRouter(prisma));

// [CREATE] Validar e registrar um contrato sem cliente vinculado
app.post('/api/contracts/standalone', requireAuth, async (req, res) => {
  if (JSON.stringify(req.body || {}).length > 100000) {
    return res.status(413).json({ error: 'Os dados do contrato excedem o limite permitido.' });
  }

  let contractData;
  try {
    contractData = normalizeAndValidateContractData(req.body);
    generateContractDocx(contractData);
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Dados do contrato inválidos.', details: error.details || [] });
  }

  try {
    const contract = await prisma.contract.create({
      data: {
        createdById: req.user.id,
        createdByName: req.user.nome,
        templateVersion: 'v1',
        buyerName: contractData.compradores[0].nome,
        propertyValue: contractData.valores.valorImovel,
        financed: contractData.valores.financiamento,
        contractData,
      },
    });
    res.status(201).json(contract);
  } catch (error) {
    console.error('Erro ao registrar contrato avulso:', error);
    res.status(500).json({ error: 'Não foi possível registrar o contrato avulso.' });
  }
});

// [CREATE] Cadastrar o primeiro comprador como cliente e vincular o contrato
app.post('/api/contracts/from-new-client', requireAuth, resolveClientUser, requireClientAccess, async (req, res) => {
  if (JSON.stringify(req.body || {}).length > 100000) {
    return res.status(413).json({ error: 'Os dados do contrato excedem o limite permitido.' });
  }

  let contractData;
  try {
    contractData = normalizeAndValidateContractData(req.body);
    generateContractDocx(contractData);
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Dados do contrato inválidos.', details: error.details || [] });
  }

  try {
    const buyer = contractData.compradores[0];
    const cpfDigits = buyer.cpf.replace(/\D/g, '');
    const cpfFormatted = cpfDigits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    const existingClient = await prisma.client.findFirst({
      where: { cpf: { in: [buyer.cpf, cpfDigits, cpfFormatted] } },
      orderBy: { excluidoEm: { sort: 'asc', nulls: 'first' } },
      select: { id: true, nome: true, excluidoEm: true },
    });
    if (existingClient) {
      const name = existingClient.nome || `#${existingClient.id}`;
      return res.status(409).json({
        error: existingClient.excluidoEm
          ? `O CPF informado pertence ao cliente ${name}, que está na lixeira. Restaure o cadastro em Clientes para usá-lo.`
          : `O CPF informado já pertence ao cliente ${name}. Selecione o cadastro existente no início do gerador.`,
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const client = await tx.client.create({
        data: {
          nome: clientName(buyer.nome),
          cpf: cpfFormatted,
          imovel: propertyName(contractData.imovel.endereco || contractData.imovel.descricao),
          matricula: contractData.imovel.matricula || null,
          cidade: cityName(contractData.contrato.cidade),
          valorFinanciado: contractData.valores.financiamento,
          status: 'Documentação Recebida',
          ultimoUsuarioAlteracao: req.user.nome,
        },
      });
      const contract = await tx.contract.create({
        data: {
          clientId: client.id,
          createdById: req.user.id,
          createdByName: req.user.nome,
          templateVersion: 'v1',
          buyerName: buyer.nome,
          propertyValue: contractData.valores.valorImovel,
          financed: contractData.valores.financiamento,
          contractData,
        },
      });
      await tx.activityLog.createMany({
        data: [
          { clientId: client.id, clientNome: client.nome, action: 'created', statusDepois: client.status, userName: req.user.nome },
          { clientId: client.id, clientNome: client.nome, action: 'contract_created', userName: req.user.nome },
        ],
      });
      return { client, contract };
    });
    res.status(201).json({ ...result, client: presentClient(result.client, req.user) });
  } catch (error) {
    console.error('Erro ao cadastrar comprador a partir do contrato:', error);
    res.status(500).json({ error: 'Não foi possível cadastrar o comprador e gerar o contrato.' });
  }
});

// [CREATE] Validar e registrar uma nova versão de contrato
app.post('/api/clients/:id/contracts', requireAuth, async (req, res) => {
  const clientId = parseInt(req.params.id);
  if (!clientId) return res.status(400).json({ error: 'ID do cliente inválido.' });
  if (JSON.stringify(req.body || {}).length > 100000) {
    return res.status(413).json({ error: 'Os dados do contrato excedem o limite permitido.' });
  }

  let contractData;
  try {
    contractData = normalizeAndValidateContractData(req.body);
    generateContractDocx(contractData);
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Dados do contrato inválidos.', details: error.details || [] });
  }

  try {
    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, nome: true } });
    if (!client) return res.status(404).json({ error: 'Cliente não encontrado.' });

    const contract = await prisma.$transaction(async (tx) => {
      const created = await tx.contract.create({
        data: {
          clientId,
          createdById: req.user.id,
          createdByName: req.user.nome,
          templateVersion: 'v1',
          buyerName: contractData.compradores[0].nome,
          propertyValue: contractData.valores.valorImovel,
          financed: contractData.valores.financiamento,
          contractData,
        },
      });
      await tx.activityLog.create({
        data: {
          clientId,
          clientNome: client.nome || 'Cliente sem nome',
          action: 'contract_created',
          userName: req.user.nome,
        },
      });
      return created;
    });
    res.status(201).json(contract);
  } catch (error) {
    console.error('Erro ao registrar contrato:', error);
    res.status(500).json({ error: 'Não foi possível registrar o contrato.' });
  }
});

// [DOWNLOAD] Gerar novamente o DOCX a partir do retrato salvo
app.get('/api/contracts/:id/download', requireAuth, resolveClientUser, async (req, res) => {
  const contractId = parseInt(req.params.id);
  if (!contractId) return res.status(400).json({ error: 'ID do contrato inválido.' });

  try {
    const contract = await prisma.contract.findUnique({ where: { id: contractId }, include: { client: { select: { excluidoEm: true } } } });
    if (!contract || contract.client?.excluidoEm) return res.status(404).json({ error: 'Contrato não encontrado.' });
    if (contract.clientId !== null && !canAccessClients(req.user)) {
      return res.status(403).json({ error: 'Seu perfil não tem acesso aos clientes.' });
    }
    if (contract.clientId === null && req.user.role !== 'ADM' && contract.createdById !== req.user.id) {
      return res.status(403).json({ error: 'Você não pode acessar este contrato avulso.' });
    }
    const document = generateContractDocx(contract.contractData);
    const fileName = contractDownloadName(contract.contractData);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(document);
  } catch (error) {
    console.error('Erro ao gerar download do contrato:', error);
    res.status(500).json({ error: 'Não foi possível gerar o contrato para download.' });
  }
});

// [DELETE] Excluir um contrato criado pelo próprio usuário ou por um administrador
app.delete('/api/contracts/:id', requireAuth, resolveClientUser, async (req, res) => {
  const contractId = parseInt(req.params.id);
  if (!contractId) return res.status(400).json({ error: 'ID do contrato inválido.' });

  try {
    const contract = await prisma.contract.findUnique({
      where: { id: contractId },
      include: { client: { select: { nome: true, excluidoEm: true } } },
    });
    if (!contract || contract.client?.excluidoEm) return res.status(404).json({ error: 'Contrato não encontrado.' });
    if (contract.clientId !== null && !canAccessClients(req.user)) {
      return res.status(403).json({ error: 'Seu perfil não tem acesso aos clientes.' });
    }
    if (req.user.role !== 'ADM' && contract.createdById !== req.user.id) {
      return res.status(403).json({ error: 'Você não pode excluir este contrato.' });
    }
    if (contract.clientId === null) {
      await prisma.contract.delete({ where: { id: contractId } });
    } else {
      await prisma.$transaction([
        prisma.contract.delete({ where: { id: contractId } }),
        prisma.activityLog.create({
          data: {
            clientId: contract.clientId,
            clientNome: contract.client?.nome || 'Cliente sem nome',
            action: 'contract_deleted',
            userName: req.user.nome,
          },
        }),
      ]);
    }
    res.status(204).send();
  } catch (error) {
    console.error('Erro ao excluir contrato:', error);
    res.status(500).json({ error: 'Não foi possível excluir o contrato.' });
  }
});

app.post('/api/clients/commission-report', createCommissionReportHandler(prisma));

// [READ] Listar todos os clientes
app.get('/api/clients', async (req, res) => {
  try {
    const clients = await prisma.client.findMany({
      where: NOT_IN_TRASH,
      orderBy: {
        createdAt: 'desc', // Ordena os mais recentes primeiro
      },
    });
    res.json((await withClientStatusSince(prisma, clients)).map(client => presentClient(client, req.user)));
  } catch (error) {
    res.status(500).json({ error: 'Não foi possível buscar os clientes.' });
  }
});

// [READ] Obter um cliente por ID
app.get('/api/clients/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const client = await prisma.client.findUnique({
      where: { id: parseInt(id), ...NOT_IN_TRASH },
    });
    if (!client) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }
    res.json(presentClient((await withClientStatusSince(prisma, [client]))[0], req.user));
  } catch (error) {
    res.status(500).json({ error: 'Não foi possível buscar o cliente.' });
  }
});

// [CREATE] Criar um novo cliente
app.post('/api/clients', async (req, res) => {
  const { nome, corretor, leadId } = req.body;
  // `leadId` é o interessado que virou este cliente, não um campo do cadastro.
  delete req.body.leadId;

  // Validação básica no backend
  if (!nome || !corretor) {
    return res.status(400).json({ 
      error: 'Dados inválidos.',
      details: 'Os campos "Nome do Cliente" e "Corretor" são obrigatórios.' 
    });
  }

  try {
    const newClient = await prisma.$transaction(async tx => {
      const created = await tx.client.create({
        data: {
          ...withSignedStage(clientWriteData(req.body, req.user)).data,
          ultimoUsuarioAlteracao: req.user.nome
        },
      });
      if (leadId !== undefined) await closeLeadAsClient(tx, req.user, leadId, created.id);
      await tx.activityLog.create({
        data: {
          clientId: created.id,
          clientNome: created.nome || 'Cliente sem nome',
          action: 'created',
          statusDepois: created.status,
          userName: req.user.nome
        }
      });
      return created;
    });
    
    // Log para confirmar a criação no terminal
    console.log('Novo cliente criado com sucesso:', newClient.id);
    res.status(201).json(presentClient((await withClientStatusSince(prisma, [newClient]))[0], req.user));
  } catch (error) {
    // Log detalhado do erro no servidor (Vercel Logs ou terminal local)
    console.error("Erro ao criar cliente:", error);
    // Envia uma resposta de erro mais específica para o frontend
    res.status(error.status || 400).json({
        error: error.status ? error.message : 'Dados inválidos para criar o cliente.',
        details: error.message,
        ...(error.code ? { code: error.code } : {})
    });
  }
});

// [UPDATE] Atualizar um cliente por ID
app.put('/api/clients/:id', async (req, res) => {
  const { id } = req.params;
  
  // Validação básica
  if (!parseInt(id)) {
    return res.status(400).json({ 
      error: 'ID do cliente inválido.' 
    });
  }
  
  try {
    const updatedClient = await prisma.$transaction(async tx => {
      // Serialize changes so broker and private commission edits validate the same record.
      await tx.$queryRaw`SELECT "id" FROM "clients" WHERE "id" = ${parseInt(id)} FOR UPDATE`;
      const clienteAntes = await tx.client.findUnique({ where: { id: parseInt(id), ...NOT_IN_TRASH } });
      if (!clienteAntes) throw Object.assign(new Error('Cliente não encontrado.'), { status: 404 });
      const { data: clientData, stageChange } = withSignedStage(clientWriteData(req.body, req.user, clienteAntes), clienteAntes);
      const updateData = {
        ...clientData,
        ultimoUsuarioAlteracao: req.user.nome
      };

      if (req.body.emEspera === true && !clienteAntes.emEspera) {
        updateData.pausadoEm = new Date();
        updateData.pausadoPor = req.user.nome;
      }

      if (req.body.emEspera === false && clienteAntes.emEspera) {
        updateData.motivoEspera = null;
        updateData.observacaoEspera = null;
        updateData.dataRetomada = null;
        updateData.pausadoEm = null;
        updateData.pausadoPor = null;
      }

      if (['Assinado-Movido', 'Assinado', 'Arquivado'].includes(req.body.status)) {
        updateData.emEspera = false;
        updateData.motivoEspera = null;
        updateData.observacaoEspera = null;
        updateData.dataRetomada = null;
        updateData.pausadoEm = null;
        updateData.pausadoPor = null;
      }

      const updated = await tx.client.update({ where: { id: parseInt(id) }, data: updateData });
      const statusMudou = clienteAntes.status !== updated.status;
      const foiPausado = !clienteAntes.emEspera && updated.emEspera;
      const foiRetomado = clienteAntes.emEspera && !updated.emEspera;
      const activityAction = foiPausado ? 'paused' : foiRetomado ? 'resumed' : statusMudou ? 'status_changed' : stageChange ? 'stage_changed' : 'updated';
      await tx.activityLog.create({
        data: {
          clientId: updated.id,
          clientNome: updated.nome || 'Cliente sem nome',
          action: activityAction,
          statusAntes: clienteAntes.status,
          statusDepois: updated.status,
          ...stageChange,
          userName: req.user.nome
        }
      });
      return updated;
    });
    
    console.log('Cliente atualizado com sucesso:', updatedClient.id);
    res.json(presentClient((await withClientStatusSince(prisma, [updatedClient]))[0], req.user));
  } catch (error) {
    console.error("Erro ao atualizar cliente:", error);
    res.status(error.status || 400).json({
      error: error.status ? error.message : 'Não foi possível atualizar o cliente.',
      details: error.message,
      ...(error.code ? { code: error.code } : {})
    });
  }
});

// --- RELATÓRIO MENSAL ---
// Endpoint manual para gerar e enviar (ou salvar) relatório do mês especificado
// GET /api/reports/monthly/run?month=11&year=2025
app.get('/api/reports/monthly/run', requireRole('ADM'), async (req, res) => {
  try {
    const now = new Date();
    const month = parseInt(req.query.month) || (now.getMonth() + 1);
    const year = parseInt(req.query.year) || now.getFullYear();
    const clients = await reportClients(prisma);
    const { workbook, metrics } = buildMonthlyReport(clients, month, year);
    const fileName = buildFileName(month, year);
    const result = await dispatchReport({ workbook, fileName, metrics });
    res.json({ ok: true, month, year, fileName, ...result });
  } catch (err) {
    console.error('Erro ao gerar relatório manual:', err);
    res.status(500).json({ ok: false, error: 'Falha ao gerar relatório', details: err.message });
  }
});

// DISABLE_REPORT_CRONS=true desliga os relatórios automáticos neste servidor. Serve para manter
// dois servidores no ar durante uma migração sem que os dois enviem o mesmo e-mail.
const reportCronsEnabled = process.env.DISABLE_REPORT_CRONS !== 'true';

function scheduleReportCron(expression, task, options) {
  if (reportCronsEnabled) cron.schedule(expression, task, options);
}

// Cron job: primeiro dia do mês às 09:00 (minuto 0, hora 9, dia 1), com o mês que acabou de fechar
// Formato: '0 9 1 * *'
scheduleReportCron('0 9 1 * *', async () => {
  try {
    const { month, year } = previousReportMonth();
    const clients = await reportClients(prisma);
    const { workbook, metrics } = buildMonthlyReport(clients, month, year);
    const fileName = buildFileName(month, year);
    const result = await dispatchReport({ workbook, fileName, metrics });
    console.log(`Cron relatório mensal executado para ${fileName}`, result);
  } catch (err) {
    console.error('Erro no cron de relatório mensal:', err);
  }
}, {
  timezone: process.env.TZ || 'America/Sao_Paulo'
});

// Lixeira de clientes: todo dia às 03:30, apaga de vez quem passou do prazo.
cron.schedule('30 3 * * *', async () => {
  try {
    const purged = await purgeExpiredClients(prisma);
    if (purged) console.log(`Lixeira de clientes: ${purged} apagado(s) por prazo`);
  } catch (err) {
    console.error('Erro na limpeza da lixeira de clientes:', err.code || err.name);
  }
}, {
  timezone: process.env.TZ || 'America/Sao_Paulo'
});

// --- RELATÓRIO SEMANAL ---
// Endpoint manual: /api/reports/weekly/run?start=2025-11-17&end=2025-11-24
app.get('/api/reports/weekly/run', requireRole('ADM'), async (req, res) => {
  try {
    const end = req.query.end ? new Date(req.query.end) : new Date();
    const start = req.query.start ? new Date(req.query.start) : new Date(end.getTime() - 7*24*60*60*1000);
    const clients = await reportClients(prisma);
    const { workbook, metrics, newClients } = buildWeeklyReport(clients, start, end);
    const fileName = buildWeeklyFileName(end);
    const result = await dispatchReport({ workbook, fileName, metrics, type: 'weekly', newClients });
    res.json({ ok: true, start, end, fileName, newClients: newClients.length, ...result });
  } catch (err) {
    console.error('Erro ao gerar relatório semanal manual:', err);
    res.status(500).json({ ok: false, error: 'Falha ao gerar relatório semanal', details: err.message });
  }
});

// Cron semanal: toda segunda às 09:05
scheduleReportCron('5 9 * * 1', async () => {
  try {
    const end = new Date();
    const start = new Date(end.getTime() - 7*24*60*60*1000);
    const clients = await reportClients(prisma);
    const { workbook, metrics, newClients } = buildWeeklyReport(clients, start, end);
    const fileName = buildWeeklyFileName(end);
    const result = await dispatchReport({ workbook, fileName, metrics, type: 'weekly', newClients });
    console.log(`Cron relatório semanal enviado: ${fileName} novos=${newClients.length}`, result);
  } catch (err) {
    console.error('Erro no cron de relatório semanal:', err);
  }
}, {
  timezone: process.env.TZ || 'America/Sao_Paulo'
});

// ========== ROTAS DE GERENCIAMENTO DE USUÁRIOS (Apenas ADM) ==========

// [READ] Listar todos os usuários
app.get('/api/users', requireRole('ADM'), async (req, res) => {
  try {
    console.log('[USERS] Iniciando listagem de usuários...');
    console.log('[USERS] User logado:', req.user);

    const users = await listUsersWithSchemaCompatibility();
    
    console.log('[USERS] Encontrados', users.length, 'usuários');
    res.json(users);
  } catch (error) {
    console.error('[USERS] Erro ao listar usuários:', error);
    console.error('[USERS] Stack:', error.stack);
    console.error('[USERS] DATABASE_URL configurada?', !!process.env.DATABASE_URL);
    res.status(500).json({ 
      error: 'Não foi possível buscar os usuários',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// [READ] Buscar usuário por ID
app.get('/api/users/:id', requireRole('ADM'), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = parseInt(id);

    if (Number.isNaN(userId)) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const user = await getUserByIdWithSchemaCompatibility(userId);
    
    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }
    
    res.json(user);
  } catch (error) {
    console.error('Erro ao buscar usuário:', error);
    res.status(500).json({ error: 'Não foi possível buscar o usuário' });
  }
});

// [CREATE] Criar um novo usuário
app.post('/api/users', requireRole('ADM'), async (req, res) => {
  try {
    const { nome, email, password, role = 'CORRETOR', isActive = true } = req.body;
    
    console.log('Criando usuário:', { nome, email, role, hasPassword: !!password });
    
    if (!nome || !email || !password) {
      return res.status(400).json({ 
        error: 'Nome, email e senha são obrigatórios' 
      });
    }

    // Verifica se o email já existe
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Este email já está em uso' });
    }

    // Hash da senha
    const passwordHash = await bcrypt.hash(password, 10);
    console.log('Hash gerado com sucesso');

    const newUser = await prisma.user.create({
      data: {
        nome,
        email,
        passwordHash,
        role,
        isActive,
        mustChangePassword: true, // Força troca de senha no primeiro login
      },
      select: {
        id: true,
        nome: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true
      }
    });

    res.status(201).json(newUser);
  } catch (error) {
    console.error('Erro ao criar usuário:', error);
    res.status(500).json({ 
      error: 'Não foi possível criar o usuário',
      details: error.message 
    });
  }
});

// [UPDATE] Atualizar um usuário por ID
app.put('/api/users/:id', requireRole('ADM'), async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, email, password, role, isActive, mustChangePassword } = req.body;

    const updateData = {};
    if (nome !== undefined) updateData.nome = nome;
    if (email !== undefined) updateData.email = email;
    if (role !== undefined) updateData.role = role;
    if (isActive !== undefined) updateData.isActive = isActive;
    if (mustChangePassword !== undefined) updateData.mustChangePassword = mustChangePassword;

    // Mesma checagem da criação: sem ela o índice único do email gerava um 500 genérico
    if (email !== undefined) {
      const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (existingUser && existingUser.id !== parseInt(id)) {
        return res.status(400).json({ error: 'Este email já está em uso' });
      }
    }

    // Se uma nova senha foi fornecida, faz o hash
    if (password) {
      updateData.passwordHash = await bcrypt.hash(password, 10);
    }

    const updatedUser = await prisma.user.update({
      where: { id: parseInt(id) },
      data: updateData,
      select: {
        id: true,
        nome: true,
        email: true,
        role: true,
        isActive: true,
        lastLogin: true,
        createdAt: true
      }
    });

    res.json(updatedUser);
  } catch (error) {
    console.error('Erro ao atualizar usuário:', error);
    res.status(500).json({ error: 'Não foi possível atualizar o usuário' });
  }
});

// [DELETE] Deletar um usuário por ID
app.delete('/api/users/:id', requireRole('ADM'), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = parseInt(id);

    // Impede que o usuário delete a si mesmo
    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Você não pode deletar sua própria conta' });
    }

    if (await prisma.note.count({ where: { ownerId: userId } })) {
      return res.status(409).json({ error: 'Este usuário possui notas. Desative o usuário para preservar suas anotações.' });
    }
    if (await prisma.task.count({ where: { assigneeId: userId } })) {
      return res.status(409).json({ error: 'Este usuário possui tarefas. Desative o usuário para preservar o histórico ou transfira suas tarefas antes de excluí-lo.' });
    }

    if (await prisma.lead.count({ where: { ownerId: userId } })) {
      return res.status(409).json({ error: 'Este usuário atende interessados. Passe os interessados para outra pessoa antes de excluí-lo, ou desative o usuário.' });
    }

    await prisma.user.delete({
      where: { id: userId }
    });

    res.status(204).send();
  } catch (error) {
    console.error('Erro ao deletar usuário:', error);
    res.status(500).json({ error: 'Não foi possível deletar o usuário' });
  }
});

// Exporta o app para a Vercel
export default app;

// Inicia o servidor para desenvolvimento local e produção (AWS Lightsail)
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log(`📊 Ambiente: ${process.env.NODE_ENV || 'development'}`);
  if (reportCronsEnabled) {
    console.log('🔄 Cron de relatório mensal ativo (primeiro dia do mês às 09:00).');
    console.log('🔄 Cron de relatório semanal ativo (toda segunda às 09:05).');
  } else {
    console.log('⏸️ Relatórios automáticos desligados neste servidor (DISABLE_REPORT_CRONS=true).');
  }
  // Clientes cadastrados antes do padrão dos nomes, dos imóveis e das cidades. Depois da primeira vez, não há o que mudar.
  if (process.env.NODE_ENV !== 'test') {
    standardizeClientNames(prisma)
      .then(count => { if (count) console.log(`Nomes de clientes postos no padrão: ${count}`); })
      .catch(err => console.error('Erro ao padronizar os nomes dos clientes:', err.code || err.name));
    standardizeClientPlaces(prisma)
      .then(count => { if (count) console.log(`Imóveis e cidades de clientes postos no padrão: ${count}`); })
      .catch(err => console.error('Erro ao padronizar os imóveis e as cidades dos clientes:', err.code || err.name));
  }
});

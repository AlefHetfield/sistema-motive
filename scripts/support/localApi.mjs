// Liga a API de verdade numa porta livre, para os testes que precisam da rota completa.
// Usa sempre um banco separado (motive_teste), no PostgreSQL local: os dados de desenvolvimento não são tocados.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const TEST_DATABASE = 'motive_teste';
const PASSWORD = 'Senha-de-teste-1';
const root = fileURLToPath(new URL('../..', import.meta.url));

function testDatabaseUrl() {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'Este teste só pode usar o PostgreSQL local.');
  url.pathname = `/${TEST_DATABASE}`;
  return url.toString();
}

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

export async function startLocalApi() {
  const url = testDatabaseUrl();
  const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url, DATABASE_URL_UNPOOLED: url, NODE_ENV: 'test', DISABLE_REPORT_CRONS: 'true' };
  // Cria o banco de teste na primeira vez e aplica as migrações novas.
  await promisify(execFile)(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { cwd: root, env });

  const prisma = new PrismaClient({ datasourceUrl: url });
  const [{ name }] = await prisma.$queryRaw`SELECT current_database()::text AS name`;
  assert.equal(name, TEST_DATABASE);

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['api/server.js'], { cwd: root, env: { ...env, PORT: String(port) }, stdio: ['ignore', 'ignore', 'pipe'] });
  let errors = '';
  child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-4000); });
  const stop = async () => {
    if (child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    await prisma.$disconnect();
  };

  const deadline = Date.now() + 20_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`A API não iniciou: ${errors}`);
    if ((await fetch(`${base}/api/ping`).catch(() => null))?.ok) break;
    if (Date.now() > deadline) { await stop(); throw new Error(`A API demorou para iniciar: ${errors}`); }
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  // Cria um usuário de teste, entra com ele e devolve uma função que faz pedidos com o cookie dele.
  const login = async role => {
    const email = `qa-${role.toLowerCase()}-${randomUUID()}@example.test`;
    const user = await prisma.user.create({ data: { nome: `QA ${role}`, email, role, passwordHash: await bcrypt.hash(PASSWORD, 4) } });
    const response = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }),
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie').split(';')[0];
    const call = async (method, path, body) => {
      const result = await fetch(`${base}${path}`, {
        method, headers: { Cookie: cookie, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await result.text();
      let data = text;
      try { data = JSON.parse(text); } catch { /* resposta sem JSON (arquivo ou vazia) */ }
      return { status: result.status, data };
    };
    return { id: user.id, nome: user.nome, call };
  };
  return { prisma, login, stop };
}

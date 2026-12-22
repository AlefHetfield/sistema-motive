# Publicação do backend (API)

A API roda na AWS, em São Paulo, ao lado do banco. Cada consulta ao banco leva cerca de 1 ms. Até 22/12/2026 a API ficava no Render, no Oregon, e cada consulta levava uns 200 ms.

## Onde cada parte roda

| Parte | Onde | Observação |
|---|---|---|
| Frontend | Vercel (`sistema-motive.vercel.app`) | Publicado a cada push na `main` |
| API | AWS Lightsail Containers, São Paulo (`sa-east-1`) | Serviço `sistema-motive-api`, tamanho Micro (0,25 vCPU, 1 GB), 1 nó |
| Banco | Neon, São Paulo (`aws-sa-east-1`) | PostgreSQL, acessado pelo Prisma |

O frontend em produção chama a própria origem (`window.location.origin`). O [frontend/vercel.json](frontend/vercel.json) repassa `/api/*` para o endereço do Lightsail. Para trocar o servidor da API, só esse arquivo muda.

A estrutura na AWS está descrita em CloudFormation:

- [infra/aws/api-lightsail.yaml](infra/aws/api-lightsail.yaml), stack `sistema-motive-api` em `sa-east-1`:
  - o serviço de contêiner;
  - o provedor OIDC do GitHub;
  - o papel que o GitHub Actions assume para publicar. Ele aceita só a branch `main` deste repositório.
- [infra/aws/cost-alert.yaml](infra/aws/cost-alert.yaml), stack `motive-alerta-gasto` em `us-east-1`: o alerta de gasto mensal (veja abaixo).

Mudanças na estrutura são feitas nesses arquivos e aplicadas com um conjunto de mudanças (change set) do CloudFormation, não à mão no console.

## Como publicar

**Automático:** todo push na `main` que mexe na imagem da API roda o workflow [aws-deploy.yml](.github/workflows/aws-deploy.yml). Contam como mudanças na imagem: `api/`, `prisma/`, `scripts/`, `assets/`, `frontend/src/utils/`, `Dockerfile`, `.dockerignore`, `package.json`, `package-lock.json` e o próprio workflow. O workflow:

1. monta a imagem Docker a partir do [Dockerfile](Dockerfile);
2. envia a imagem ao Lightsail;
3. cria uma versão nova com essa imagem, reaproveitando as variáveis de ambiente da versão no ar;
4. espera a versão nova entrar no ar.

Se a versão nova não entrar no ar, a anterior continua e o workflow falha. O Lightsail desiste de uma versão que demora demais para ficar saudável ("Took too long" no registro). Isso já aconteceu quando a AWS levou 4 minutos para ligar o servidor. Leia o registro do contêiner e, se o código estiver certo, rode o workflow de novo.

**Manual:** no GitHub, abra **Actions**, escolha **Publicar API na AWS** e clique em **Run workflow**.

O acesso do GitHub à AWS não usa senha. O workflow assume um papel via OIDC, e o endereço desse papel fica na variável `AWS_DEPLOY_ROLE_ARN`, em **Settings → Secrets and variables → Actions → Variables**.

Ao iniciar, o contêiner roda `npm run db:migrate:deploy` e depois `node api/server.js`.

**Checagem de saúde:** o Lightsail chama `/api/ping`, que só confirma que o servidor responde. Não troque por `/api/health`: essa rota consulta o banco, e chamá-la a cada 10 s manteria o Neon acordado a noite toda. A checagem roda a cada 10 s, com 2 sucessos para aprovar e 10 falhas para reprovar, porque a API leva de 30 s a 90 s para subir com as migrações.

## Variáveis de ambiente

Ficam **só no Lightsail**: nem no GitHub, nem no repositório. O repositório é público, e os registros do GitHub Actions também são. Nada no workflow pode exibir essas variáveis.

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Conexão do Neon com pool (host com `-pooler`) |
| `SESSION_SECRET` | Assina o cookie de sessão. Trocar desloga todo mundo |
| `CORS_ORIGIN` | `https://sistema-motive.vercel.app` |
| `NODE_ENV` | `production` |
| `GOOGLE_DRIVE_CLIENT_EMAIL`, `GOOGLE_DRIVE_PRIVATE_KEY` | Conta de serviço do Google (Drive e Agenda). A chave fica numa linha só, com `\n` literais |
| `GOOGLE_CALENDAR_ID` | Agenda usada pelo sistema |
| `RESEND_API_KEY`, `REPORT_FROM`, `REPORT_TO` | Envio dos relatórios por e-mail (Resend) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | SMTP do Gmail, usado como alternativa |

**Opcionais (hoje não definidas):**

- `DISABLE_REPORT_CRONS=true` desliga os relatórios automáticos. Serve para manter dois servidores no ar durante uma migração.
- `TZ`: os relatórios já usam o horário de Brasília sem ela. Defini-la muda as contas de data do servidor.
- `DIRECT_URL` (ou `DATABASE_URL_UNPOOLED`): conexão sem pool para as migrações. Sem ela, o script remove o `-pooler` da `DATABASE_URL`.

**Para mudar uma variável:** no console do Lightsail (região São Paulo), abra o serviço `sistema-motive-api`, vá na aba de implantações, modifique a implantação atual, altere a variável e salve. Isso cria uma versão nova, e as próximas publicações do GitHub reaproveitam o valor novo.

## Relatórios automáticos

Rodam dentro da API (node-cron), no horário de Brasília:

- mensal: dia 1 às 09:00;
- semanal: segunda às 09:05.

O serviço precisa ficar com **1 nó**. Com mais nós, cada relatório sairia em dobro.

## Registros, métricas e custo

- **Registros e métricas:** no console do Lightsail, no serviço, nas abas de registros e métricas. A AWS guarda os registros por poucos dias.
- **Registros pelo terminal:** `aws lightsail get-container-log --service-name sistema-motive-api --container-name api --region sa-east-1`
- **Dados pessoais:** não grave fichas inteiras de clientes nos registros. Grave só o `id`.
- **Custo:** o Micro custa US$ 10 por mês, sem impostos. A AWS cobra em reais, com nota fiscal.
- **Alerta de gasto:** o orçamento `motive-alerta-gasto-mensal` manda e-mail se o gasto real do mês passar de 80% de US$ 15, ou se a previsão do mês passar de US$ 15.

**Mudar o tamanho:** altere o parâmetro `Power` do stack `sistema-motive-api` com um change set. Por exemplo, de `micro` para `small`: 0,5 vCPU, US$ 15 por mês. O Small deixa a prévia de contrato (LibreOffice) mais rápida.

## Voltar atrás

**Versão nova com defeito:** faça `git revert` do commit na `main` e envie. O workflow publica a versão corrigida em uns 6 minutos. O console do Lightsail também guarda as versões anteriores do serviço.

**Problema na AWS como um todo:** volte o rewrite `/api/*` do [frontend/vercel.json](frontend/vercel.json) para o servidor antigo e envie. O serviço do Render ficou suspenso, não apagado, até a migração se firmar.

## Migrações e bloqueios do banco

O Prisma CLI carrega `prisma.config.ts` e usa `DIRECT_URL`, depois `DATABASE_URL_UNPOOLED`, quando configuradas. Sem essas variáveis, o host direto é derivado apenas para URLs Neon (`-pooler` é removido do nome do endpoint). A API continua usando a `DATABASE_URL` original, com pool. Credenciais, banco e SSL são preservados.

As migrações fazem até quatro tentativas quando o Prisma retorna especificamente `P1002` ao adquirir o advisory lock. Outros erros interrompem a inicialização. Se outra publicação estiver migrando, aguarde a conclusão. Se o erro persistir, inspecione as sessões e os bloqueios no Neon antes de qualquer intervenção.

**Import novo de `frontend/src/utils` na API:** a imagem copia esses arquivos um a um. Cada import novo precisa de uma linha `COPY` no [Dockerfile](Dockerfile), senão a API não inicia; `npm run test:docker-api-files` confere.

## Verificação

```bash
curl https://sistema-motive.vercel.app/api/ping     # {"status":"ok"}, sem consultar o banco
curl https://sistema-motive.vercel.app/api/health   # consulta o banco uma vez
```

## Documentos antigos

`TROUBLESHOOT_RENDER.md`, `TEST_API_RENDER.md`, `HIBERNATION_FIX.md` e outros guias da raiz são da época do Render e da Vercel, e ficaram só como histórico.

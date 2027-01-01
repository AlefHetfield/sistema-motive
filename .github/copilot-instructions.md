# Sistema Motive - Instruções para Agentes AI

## Visão Geral da Arquitetura

Este é um CRM imobiliário full-stack com:
- **Frontend**: React 19 + Vite + TailwindCSS + HeroUI (porta 5173)
- **Backend**: Express.js em contêiner Docker no AWS Lightsail, São Paulo (porta 3000)
- **Banco**: PostgreSQL via Prisma ORM
- **Deploy**: frontend na Vercel; API no AWS Lightsail (São Paulo), publicada pelo GitHub Actions a cada push na `main`. Detalhes em [BACKEND_DEPLOY.md](BACKEND_DEPLOY.md)

### Principais Modelos de Dados
- `Client`: Clientes com corretor, responsável, status, processo/venda/remuneração flags
- `User`: Sistema de autenticação com roles `ADM`, `ASSISTENTE` e `CORRETOR` (o corretor não acessa clientes, agenda nem captação)
- `ActivityLog`: Histórico de alterações em clientes

## Autenticação (Cookie-Based)

**Sistema de sessão sem JWT:**
- Login em `/api/auth/login` retorna cookie `motive_session` (payload em base64url, assinado com HMAC e válido por 8 horas)
- Middleware `requireAuth` e `requireRole(...roles)` validam rotas protegidas
- Frontend usa `AuthContext`; a API (`/api/auth/me`) é a única fonte de verdade da sessão, sem cache local

**Convenção**: Sempre use `credentials: 'include'` em `fetch()` no frontend.

**Validação de sessão:**
`readSession` em [server.js](api/server.js) usa `decodeSession` de [session.js](api/session.js), que confere a assinatura e o prazo. Nunca leia o cookie sem essa checagem.

## Fluxo de Dados Cliente

**Criar/Editar Cliente:**
1. Formulário em [ClientForm.jsx](frontend/src/components/clients/ClientForm.jsx), aberto pela página [Clients.jsx](frontend/src/pages/Clients.jsx); o que falta também se preenche na ficha ([FillFact.jsx](frontend/src/components/clients/FillFact.jsx)), que grava só aquele campo. "Informar valor" e "Informar imóvel", na lista, abrem a ficha nesse campo (`field`, em [useClientLayers.js](frontend/src/hooks/useClientLayers.js))
2. POST/PUT em `/api/clients` ou `/api/clients/:id` (veja [api/server.js](api/server.js))
3. Grava `ultimoUsuarioAlteracao` do user logado
4. Cria `ActivityLog` automático (action: `created`/`updated`/`status_changed`)
5. A lista muda na hora e volta atrás se o servidor recusar ([useClients.js](frontend/src/hooks/useClients.js))

**Nome, imóvel e cidade do cliente no padrão:** o servidor acerta ao salvar (`clientWriteData`), e o formulário já mostra ao sair do campo: [clientName.js](frontend/src/utils/clientName.js), [clientPlace.js](frontend/src/utils/clientPlace.js) (códigos, siglas e blocos ficam em maiúsculas; textos com mais de 120 letras não mudam) e [cityName.js](frontend/src/utils/cityName.js) (acentos da lista de municípios do Simulador, sem "/SP"). Quem já estava cadastrado é acertado quando a API inicia ([clientNames.js](api/clientNames.js)), com o valor de antes no histórico.

**WhatsApp do cliente:** `telefone`, só os números com DDD (`phoneDigits`, em [leadOptions.js](frontend/src/utils/leadOptions.js)); o servidor recusa número sem DDD. Quem vem de Interessados já chega com ele. Na ficha, tocar no número abre a conversa.

**Interessados e Imóveis:** o que serve a quem é decidido só em [leadMatch.js](frontend/src/utils/leadMatch.js), na tela, com a lista de interessados que a API já limita por pessoa. Conta só o que a pessoa disse; "quase serve" é uma única diferença, sempre escrita. Novidade é o imóvel cadastrado, ou que baixou de preço, depois do último contato. A queda fica em `previousPrice` e `priceDroppedAt`: toda gravação nova de preço passa por `priceDrop` ([propertyPriceDrop.js](api/propertyPriceDrop.js)).

**Voltar do celular:** em Clientes, Interessados, Imóveis (com Engenharias e Captação), Tarefas e Agenda, tudo o que abre por cima da página é uma camada no histórico do navegador ([useLayers.js](frontend/src/hooks/useLayers.js)). "Voltar" fecha só a de cima, e quem sai da página e volta encontra a ficha aberta.
- Abra e feche sempre pelo `useLayers`, nunca com um `useState` à parte. Um hook por tela: o navegador só faz uma pergunta de descarte por vez. As três abas de Imóveis recebem o mesmo `layers` de [PropertiesWorkspace.jsx](frontend/src/pages/PropertiesWorkspace.jsx).
- Ficha com endereço (`push`): `?client=`, `?lead=`, `?task=`, `?event=`, `?property=`. Janela sem endereço (`openDialog`): o `kind` de cada uma está no comentário da página. Uma janela que dá lugar a outra usa `swapDialog`, para "voltar" não passar por ela.
- Formulário novo avisa `onUnsaved` com [useUnsaved.js](frontend/src/hooks/useUnsaved.js); a página mostra [DiscardPrompt.jsx](frontend/src/components/ui/DiscardPrompt.jsx). Só o "voltar" e os links perguntam por ela.
- Filtros, busca e ordem ficam em `sessionStorage`, por usuário ([savedView.js](frontend/src/utils/savedView.js)). Clientes, Interessados e Imóveis voltam sempre como estavam; Tarefas e Agenda, só pelo "voltar": pelo menu abrem em hoje. Um link de outra tela para a lista de Clientes usa `clientsLink`, que nunca devolve só `/clients`.

**Convenção de Status:** `Em Análise`, `Aprovado`, `Assinado-Movido`, `Arquivado` (estados finais).

**Etapa pós-assinatura (aba Assinados):** fica em `etapaPosAssinatura` (`Em Registro`, `Exigência`, `Garantia Enviada`, `Garantia Inconforme`, `Garantia Conforme`; `null` = só "Assinado"), sem mudar o `status`, para relatórios e painel continuarem contando os assinados. A lista fica em [signedStage.js](frontend/src/utils/signedStage.js); o servidor valida e data a mudança em [clientSignedStage.js](api/clientSignedStage.js) e grava `stage_changed` no histórico (`etapaAntes`/`etapaDepois`). Voltar o cliente para os ativos limpa a etapa; arquivar mantém.

**API importando de `frontend/src/utils`:** a imagem Docker da API copia esses arquivos um a um. Todo import novo de lá precisa de uma linha `COPY` no [Dockerfile](Dockerfile), senão a API não inicia em produção; `npm run test:docker-api-files` confere.

## Relatórios Automáticos (Cron Jobs)

**Mensal** (dia 1 às 09:00):
- Endpoint: `GET /api/reports/monthly/run?month=11&year=2025`
- Gera Excel com métricas (novos, assinados, taxa conversão, média dias até assinatura)
- Envia via SMTP (nodemailer) ou salva local em `./reports/`

**Semanal** (segunda-feira 09:05):
- Endpoint: `GET /api/reports/weekly/run?start=2025-11-17&end=2025-11-24`
- E-mail com resumo + anexo Excel (3 sheets: todos, resumo, novos da semana)

**Variáveis obrigatórias**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `REPORT_TO`.

Implementação em [reportGenerator.js](api/reportGenerator.js) e [emailSender.js](api/emailSender.js).

## Notificações Toast (Sonner)

Use o hook `useToast()` (nunca importe `toast` diretamente de `sonner`):
```javascript
const notify = useToast();
notify.success('Cliente salvo!');
notify.error('Falha ao excluir');
notify.promise(promise, { loading: 'Salvando...', success: 'Pronto!', error: 'Erro' });
```

A configuração global (`<Toaster>`) fica em [App.jsx](frontend/src/App.jsx).

## Otimizações de Performance

### Compressão (Backend)
- Middleware `compression` ativo (nível 6, threshold 1KB)
- Reduz payloads JSON em até 70%

### Prisma Connection Pooling
- A `DATABASE_URL` de produção usa o endereço com pool do Neon
- Log de queries em desenvolvimento, apenas errors em produção

## Comandos de Desenvolvimento

```powershell
# Instalar dependências
npm install
cd frontend && npm install

# Desenvolvimento local
npm run dev           # Backend na porta 3000
npm run dev:frontend  # Frontend na porta 5173
npm run dev:all       # Ambos com concurrently

# Build e deploy
npm run build         # Build frontend
npm run vercel-build  # Prisma migrate + generate + build (CI/CD)

# Database
npx prisma migrate dev    # Cria nova migração
npx prisma studio         # Interface gráfica DB
npx prisma generate       # Regenera Prisma Client
```

## Convenções de Código

### API Responses
**Sucesso**: `{ ok: true, data: {...} }` ou array direto  
**Erro**: `{ error: 'Mensagem' }` com status HTTP apropriado

### Rotas Protegidas (Frontend)
```jsx
<Route path="dashboard" element={
  <PrivateRoute requiredRole="ADM">
    <Dashboard />
  </PrivateRoute>
} />
```

### Activity Logs
Sempre registrar alterações em clientes via:
```javascript
await prisma.activityLog.create({
  data: {
    clientId, clientNome, action: 'updated',
    statusAntes: 'Em Análise', statusDepois: 'Aprovado',
    userName: req.user.nome
  }
});
```

## Estrutura de Páginas

- **Tela inicial**: depende do perfil (`HOME_BY_ROLE` em [App.jsx](frontend/src/App.jsx)): ADM no Dashboard, ASSISTENTE em Clientes, CORRETOR no Simulador
- **Editor de PDF** (`/pdf-editor`)
- **Dashboard** (`/dashboard`): Métricas, gráficos (apenas ADM)
- **Clientes** (`/clients`): régua das etapas, quadro, ficha e cadastro; `?client=<id>` abre a ficha, `?new=1` o cadastro
- **Recibos** (`/receipt-generator`): recibo de pró-labore em PDF. A tela e o PDF usam as mesmas palavras, de [receipt.js](frontend/src/utils/receipt.js). Salário mínimo, teto do INSS e tabela de IR de cada ano ficam em [taxCalculations.js](frontend/src/utils/taxCalculations.js); `anoTabela` diz de que ano são o teto e a tabela, e a página avisa quando são de um ano anterior
- **Usuários** (`/settings?tab=users`): Gerenciamento de perfis (apenas ADM)
- **Configurações** (`/settings`): Troca senha, preferências

## Problemas Conhecidos

1. **Um nó só no Lightsail**: os relatórios automáticos (node-cron) rodam dentro da API. Com mais de um nó, cada e-mail sairia em dobro.
2. **Neon dorme sem uso**: a checagem de saúde do Lightsail usa `/api/ping`, que não consulta o banco. Não troque por `/api/health`, que manteria o banco acordado a noite toda.

## Referências Rápidas

- [Schema Prisma](prisma/schema.prisma): Modelos completos
- [API Routes](api/server.js): Todos os endpoints REST
- [Auth Flow](frontend/src/context/AuthContext.jsx): Lógica de sessão
- [Toast System](frontend/src/hooks/useToast.js): Exemplos de uso
- [README](README.md): Como rodar, testar e onde fica cada documento
- `docs/historico/`: guias antigos; não use como referência

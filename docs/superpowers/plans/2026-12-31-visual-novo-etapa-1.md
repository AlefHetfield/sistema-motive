# Visual novo, etapa 1: plano de implementação

> **Para quem executa:** SUB-SKILL: superpowers:executing-plans (execução nativa, nesta sessão). Passos com caixas para marcar.

**Objetivo:** base visual nova, menu no topo, login, Dashboard e Clientes no visual aprovado.

**Arquitetura:** as escalas de cor do Tailwind passam a sair de um único arquivo de paleta, então as telas ainda não refeitas já recebem os tons novos. O menu vira dados puros (`navigation.js`) mais três componentes pequenos. A faixa das etapas ganha largura proporcional e a parte parada.

**Tecnologia:** React 19, Tailwind 3, Vite, `node:test`, Archivo variável (`@fontsource-variable/archivo`).

**Especificação:** `docs/superpowers/specs/2026-12-31-visual-novo-design.md`

## Restrições globais

- Mata `#0E4D45`, Menta `#CFEBDD`, Grafite `#343F4D`, Névoa `#EDF1F0`, Folha `#FFFFFF`, Tijolo `#C8501E`.
- Texto com contraste mínimo de 4,5:1, nos dois temas.
- Laranja só para parado, atrasado ou atenção. Vermelho só para erro e exclusão.
- Não mudar: logo, API, permissões, textos dos fluxos, documentos gerados (`postCover.js`, PDFs, contratos), cores das cidades no mapa e das notas.
- Tema escuro, modo compacto e `prefers-reduced-motion` continuam valendo.
- Branch `visual-novo`, sem push.

## Foco da revisão

1. Perfil sem acesso a uma página: ela não aparece em nenhum menu, e toda página permitida aparece em algum, no computador e no celular.
2. Fase com zero clientes: o trecho continua legível e clicável; nenhum cliente em nenhuma fase não quebra a faixa.
3. Uma fase com quase todos os clientes: as outras não encolhem abaixo do rótulo.
4. Celular: barra de baixo não cobre as barras fixas do Simulador, Editor de fotos e Capas.
5. Menu aberto e troca de página, Esc ou clique fora: fecha e devolve o foco.

## Tarefas

### 1. Paleta única e letra
**Arquivos:** criar `frontend/src/theme/palette.js`, `frontend/scripts/verify-palette.mjs`; alterar `tailwind.config.js`, `index.css`, `theme.css`, `toasts.css`, `utils/theme.js`, `index.html`, `main.jsx`, `verify-theme.mjs`, `package.json`.
**Produz:** `scales` (`grafite`, `mata`, `tijolo`, `aco`, `rubi`, cada uma de 50 a 950), `brand` e `contrast(hexA, hexB)`.
- [ ] Teste: `contrast` de cada par texto/fundo usado (claro e escuro) ≥ 4,5; `brand` com os valores exatos da especificação; nenhum azul antigo (`#315B78`, `#274D68`, `#172F43`, `#DDE4E8`, `#BAC9D2`) nos arquivos desta etapa.
- [ ] Ver falhar, implementar, ver passar.
- [ ] Mapear `gray`/`slate` para grafite; `emerald`/`green`/`teal` para mata; `amber`/`orange`/`yellow` para tijolo; `blue`/`sky`/`cyan`/`indigo`/`violet`/`purple` para aço; `red`/`rose` para rubi. Tipos da agenda recebem cor própria, porque ali a cor identifica.
- [ ] Commit.

### 2. Menu
**Arquivos:** criar `src/utils/navigation.js`, `src/components/navigation/TopNav.jsx`, `MobileNav.jsx`, `AccountPanel.jsx`, `useDisclosure.js`, `scripts/verify-navigation.mjs`; alterar `AppLayout.jsx`, `index.css`, `TaskNotifications.jsx`.
**Produz:** `navItemsFor(role, { notes })`, `splitDesktop(items, limit)` → `{ direct, more, account }`, `splitMobile(items)` → `{ tabs, rest }`.
- [ ] Testes do Foco 1 para os três perfis, com e sem Notas; `tabs` com no máximo 4; `direct` respeita `limit`.
- [ ] Ver falhar, implementar, ver passar, conferir Foco 4 e 5 no navegador.
- [ ] Commit.

### 3. Faixa das etapas
**Arquivos:** criar `src/utils/processTrack.js`, `scripts/verify-process-track.mjs`; alterar `ProcessTrack.jsx`, `processTrack.css`, `clientStatusAge.js`, `KanbanBoard.jsx`.
**Produz:** `trackSegment({ count, alertCount }, total)` → `{ grow, stalledShare }`; `steps[].alertCount`.
- [ ] Testes dos Focos 2 e 3; `stalledShare` entre 0 e 1.
- [ ] Ver falhar, implementar, ver passar.
- [ ] Commit.

### 4. Dashboard e Clientes
**Arquivos:** `Dashboard.jsx`, `components/dashboard/*`, `ClientsList.jsx`, `ClientSummaryStrip.jsx`, `ui/Button.jsx`, `ui/styles.js`, `ui/StatusBadge.jsx`, `SearchInput.jsx`, `LoadingAnimation.jsx`.
- [ ] Faixa verde de ponta a ponta no topo das duas telas, com as etapas dentro dela.
- [ ] Listas em folha contínua.
- [ ] Fotos em 1440, 1280 compacto e 390, claro e escuro; corrigir o que aparecer.
- [ ] Commit.

### 5. Login
**Arquivos:** `Login.jsx`, `LoginPropertyScene.jsx`.
- [ ] Refazer o painel com a forma do logo; manter erros, senha, "Trocar" e aviso de lentidão.
- [ ] Commit.

### 6. Conferência
- [ ] Testes do frontend, lint e build comparados com o estado anterior.
- [ ] Revisão do diff inteiro e entrega para o usuário ver ao vivo.

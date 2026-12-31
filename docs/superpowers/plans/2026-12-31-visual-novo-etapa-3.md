# Visual novo, etapa 3: Simulador, Recibos, Contratos, Capas, Editor de fotos, PDF, Matrículas e Configurações

**Objetivo:** levar o visual aprovado às telas que faltam e não deixar resto do antigo em lugar nenhum, sem mudar função, permissão, texto de fluxo ou arquivo gerado.

**Spec:** `docs/superpowers/specs/2026-12-31-visual-novo-design.md`

**Execução:** nesta sessão, no branch `visual-novo`, sem push.

## Regras desta etapa

- Valem as regras da etapa 2 (faixa verde, laranja só para atenção, folha sem contorno, sem maiúsculas espaçadas, sem degradê, estrela verde).
- Não muda o que sai do sistema: contrato em Word e a prévia dele, recibo em PDF e a prévia dele, PDF da simulação, capa em PNG, foto editada. O dourado da arte da capa fica na arte; sai só dos controles.
- O fundo escuro do palco do editor de fotos fica: é para avaliar a foto, não enfeite.
- Verde e vermelho na comparação entre bancos continuam: dizem melhor e pior.

## Tarefas

1. **Topo comum.** `AppLayout` mostra título e descrição na faixa verde nas telas sem topo próprio; `BandTitle` em `ui/Band.jsx` para telas com ações na faixa; `BandTabs` aceita aba desligada (`disabled`). Testes: `verify-band`, `verify-navigation`.
2. **Simulador.** Modalidade vira aba da faixa; "Limpar simulação" na faixa; resultado em números largos. `SaveSimulationModal`, `DeleteSimulationModal`. Testes: `verify-housing-simulator`, `verify-housing-simulation-pdf`.
3. **Contratos e Recibos.** As seis etapas do contrato na faixa. Testes: `verify-contract-navigation` (já falhava antes).
4. **Capas e Editor de fotos.** Testes: `verify-post-cover`, `verify-photo-*`, `verify-watermark`.
5. **PDF, Matrículas e Configurações** (com Usuários e Relatórios de comissão). Testes: `verify-client-commission*`, `verify-interface-size`.
6. **Janelas de clientes e avisos** com restos do antigo: `ClientModal`, `ClientDetailsDrawer`, `ClientTasks`, `ConfirmModal`, `ReleaseAnnouncementModal`, `StatusBadge`, `KanbanCard`, tabela de Clientes.
7. **Fechamento.** `verify-palette` passa a ler todas as páginas e componentes; bateria completa, lint, build; ações antes/depois; claro e escuro de 360 a 1920; visão de corretor.

## O que mais pode dar errado

- Prévia do contrato, do recibo e da capa herdarem cor, letra ou tema da interface.
- Etapa do contrato bloqueada parecer clicável, ou a escolhida ficar fora da vista no celular.
- Barra de resultado do simulador no celular cobrir campo ou botão.
- Simulação salva no Bradesco reaberta: nenhuma modalidade pode aparecer escolhida como se fosse da CAIXA sem o aviso.
- Corretor em Configurações: só as abas permitidas.

# Visual novo, etapa 2: Tarefas, Agenda, Imóveis e Notas

**Objetivo:** levar o visual aprovado às quatro áreas, sem mudar função, permissão ou texto de fluxo.

**Spec:** `docs/superpowers/specs/2026-12-31-visual-novo-design.md`

**Execução:** nesta sessão, no branch `visual-novo`, sem push.

## Regras desta etapa

- Topo igual em todas: faixa verde com as abas (letra larga), a escolha de visualização e a ação principal. O título da página sai da tela e fica só para leitor de tela.
- Laranja (`amber`, que é o tijolo) só para atrasado, parado ou que pede atenção. Vinho (`rose`/`red`) só para erro e exclusão.
- Estrela de favorito e de importante: verde. Não é atenção.
- Folha branca sem contorno sobre a névoa; nada de caixa dentro de caixa.
- Sem etiqueta em maiúsculas espaçadas, sem degradê decorativo.
- Cores das cidades e dos tipos de compromisso continuam: identificam, não enfeitam.
- Notas continua desligada (`NOTES_ENABLED = false`); só o visual muda.

## Tarefas

1. **Faixa comum.** Criar `src/components/ui/Band.jsx` com `Band`, `BandTabs({ label, tabs, value, onChange })` e `BandToggle({ label, options, value, onChange })`; variantes `band` e `bandSoft` em `ui/Button.jsx`. Clientes passa a usá-la sem mudar de aparência. Teste: `scripts/verify-band.mjs` (aba escolhida, contagem, aba que é link).
2. **Tarefas.** `pages/Tasks.jsx`, `components/tasks/*`, `TaskEditor.jsx`. Testes: `verify-task-*`.
3. **Imóveis.** `PropertiesWorkspace`, `PropertiesMap`, `Engineerings`, `PropertyProspects`, `components/{properties,engineering,prospects}`; mapa de ponta a ponta, lista em linhas; estrela e selo dos pins, tema escuro do mapa. Testes: `verify-propert*`, `verify-prospects-ui`, `verify-engineering*`.
4. **Agenda.** `pages/Calendar.jsx`: período na faixa, filtros fora da folha, hoje em verde. Testes: `verify-calendar-*`.
5. **Notas.** `pages/Notes.jsx`, `components/notes/*`: cores pelas variáveis do tema. Testes: `verify-note*`, `verify-theme-exceptions`.
6. **Fechamento.** Arquivos novos em `REDONE` (`verify-palette.mjs`) com a regra contra maiúsculas espaçadas e degradês; bateria completa, lint, build; conferência de ações antes/depois; claro e escuro, 390 a 1920.

## O que mais pode dar errado

- Ficha do imóvel aberta por cima da faixa: a posição dela depende da altura do topo.
- Aba escolhida fora da vista no celular, em telas com muitas abas.
- Corretor: Imóveis sem Captação; Tarefas sem Equipe. A faixa precisa funcionar com menos abas.
- Texto claro da faixa sobre botão branco no tema escuro (as classes `bg-white` são trocadas lá).
- Menus que abrem sobre a faixa ou o mapa ficarem cortados.

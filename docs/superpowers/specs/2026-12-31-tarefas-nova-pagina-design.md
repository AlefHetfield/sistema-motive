# Tarefas: página nova

Pedido de 2026-12-31: refazer a página Tarefas do zero, com liberdade para decidir a forma. Continua no visual novo (azul do logo, laranja-tijolo só para o que está atrasado) e no branch `visual-novo`.

## Ideia

A pergunta de quem abre a página é "o que eu faço hoje e o que vem depois". A página antiga respondia com listas e filtros. A nova responde com a semana desenhada e um quadro que se arruma arrastando.

- **A semana como prédios**: na faixa azul, um prédio por dia (sete dias e "depois"), um andar por tarefa. O que atrasou fica na base de hoje, em laranja; o que aguarda retorno é hachurado. É a mesma linguagem do gráfico do Dashboard. Clicar em um prédio mostra só aquele dia.
- **Números ao lado**: atrasadas, aguardando retorno, sem prazo, importantes e, na Equipe, delegadas por mim. Também são filtros.
- **Quadro em vez de lista**: Hoje, Próximos dias (separados por dia), Sem prazo e Aguardando retorno.
- **Arrastar resolve**: soltar em um prédio marca o dia, em uma coluna muda a situação, em uma pessoa passa a tarefa. Tudo tem "Desfazer". No celular, e para quem usa o teclado, o mesmo está nos botões do cartão.
- **Linha rápida**: "Ligar para o cartório amanhã" vira a tarefa com o dia marcado.

## Abas

| Aba | O que mostra |
|---|---|
| Minhas | O quadro da pessoa, com os compromissos da agenda em Hoje |
| Equipe | Só administração. Uma coluna por pessoa, a mais atrasada primeiro; o nome abre o quadro dela |
| Publicações | Galeria com a foto do imóvel, por data ou na ordem da fila |
| Concluídas | Por dia, com os prédios dos últimos sete dias e reabrir |

## Regras

- "Hoje" junta atrasadas, as que vencem hoje e as do antigo "Meu dia".
- Uma tarefa com prazo mais à frente, solta em Hoje, entra no dia e mantém o prazo. Solta em Próximos dias, sai de Hoje e também mantém o prazo.
- Quem aguarda retorno aparece em Hoje quando chega o dia de cobrar.
- Data escrita no fim do texto: hoje, amanhã, depois de amanhã, dias da semana, "dia 10", "15/01". O dia reconhecido aparece antes de gravar e pode ser tirado.
- Os endereços antigos (`view=day`, `overdue`, `waiting`, `important`, `delegated`, `mine=1`, `task`, `client`, `newProperty`) continuam abrindo no lugar certo.

## O que mudou de lugar ou saiu

- "Meu dia" agora é a coluna Hoje, com o botão "Fazer hoje" no painel.
- O botão Lista/Grade saiu. A faixa de pessoas virou as colunas da Equipe.
- "Criar lista" fica no campo Lista do painel.

## Técnica

- Todas as pendentes são lidas de uma vez (`useTaskBoard`), então abas, filtros e pesquisa não voltam ao servidor. Limite de 20 páginas de 50, com aviso quando passa.
- Concluídas são lidas por página (`useDoneTasks`); a primeira leitura cobre os últimos sete dias, em até 6 páginas.
- Mantidas as proteções de antes: atualização ao voltar para a janela no máximo a cada 30 segundos, nada de leitura durante uma gravação, resposta antiga descartada, conflito de versão busca de novo.
- Regras puras em `utils/taskBoard.js`. API: `GET /api/tasks` aceita `category` e `delegated=1` em qualquer aba. O banco não mudou.
- Testes: `npm run test:task-board`, `npm run test:task-refresh` e, na raiz, `scripts/verify-tasks.mjs`.

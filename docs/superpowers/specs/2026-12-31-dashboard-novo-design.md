# Dashboard novo (31/12/2026)

Pedido: "Recria do zero agora o dashboard". Mesma branch do visual novo (`visual-novo`), sem publicar. API e banco não mudam.

## Para que serve

Quem abre é o ADM, no começo do dia. A tela responde, nesta ordem: por quem começar, como está a carteira, o que há para hoje e o que mudou.

## Desenho

1. **Frase do topo.** Quantos clientes estão parados e por quem começar, com link para o cliente. Sem parados, diz quem espera por alguém da equipe; sem ninguém esperando, diz isso.
2. **Clientes como prédios.** Uma barra por cliente ativo, na fase dele, com o telhado na inclinação do logo.
   - Altura: raiz quadrada dos dias na etapa (um caso de quatro meses não achata os outros), com escala mínima de 30 dias.
   - Linha tracejada nos 7 dias. Laranja: parado. Azul-claro: em andamento. Hachurado: em espera. Azul médio: sem data da etapa.
   - A barra abre o cliente, o nome da fase abre a lista filtrada. No teclado as barras são uma parada só, com as setas. No celular a fase inteira é o link.
   - Nomes e números aparecem conforme a largura de cada barra (container queries); apertado, só os dias dos parados.
3. **Números do mês**, ao lado: assinados (com os últimos seis meses), comissões a receber e em financiamento. No celular, depois das listas.
4. **Para resolver**: os clientes na ordem do tempo parado e os imóveis para confirmar, que abrem a tela de Imóveis já filtrada.
5. **Seu dia**: compromissos do Google Agenda e tarefas, concluídas ali mesmo.
6. **Mercado** e **Atividade recente**, sem quadro, embaixo.

## Caminhos descartados

- Quadros de números no topo (o padrão de painel): mostram totais, não por onde começar.
- Manter a faixa das etapas de Clientes: conta quantos há em cada fase, mas não quem está parado nem há quanto tempo.
- Barras inclinadas inteiras, como as do logo: as altas passariam por cima dos números das vizinhas. Só o telhado inclina.

## Regras que não mudam

As mesmas da tela de Clientes (`utils/dashboard.js`, `clientStatusAge.js`, `signedStage.js`). Cada fonte carrega por conta própria; a que falha é avisada e nunca vira zero. O número de imóveis para confirmar usa o próprio filtro da tela de Imóveis, então os dois sempre batem. Mudou só isto: a lista desses imóveis, que abria dentro do Dashboard, agora é a tela de Imóveis filtrada (`?situacao=Disponível&pendencia=disponibilidade`).

## Testes

`scripts/verify-dashboard.mjs` (regras) e `frontend/scripts/verify-dashboard-ui.mjs` (tela).

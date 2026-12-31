# Clientes: página nova

Pedido de 2026-12-31: refazer a página de Clientes do zero. Continua no visual novo (azul do logo) e no branch `clientes-nova`.

## Ideia

Todo cliente percorre o mesmo caminho, do cadastro à assinatura e da assinatura à garantia conforme. Na lista antiga isso era um texto em uma coluna. Na página nova, **as etapas são uma régua no topo e cada cliente é uma barra sobre ela**, que vai até a etapa em que ele está. A lista, em ordem, vira uma escada: em cima quem está mais perto de assinar.

| Visão | O que mostra |
|---|---|
| Caminho | Uma linha por cliente, com a barra na régua |
| Quadro | Cinco colunas, uma por fase, com os cartões por etapa |
| Assinados | A segunda metade do caminho, por mês da assinatura, com os pagamentos |
| Arquivados | Lista simples, com o botão de restaurar |
| Celular | A mesma barra em miniatura; o quadro não aparece |

Laranja é só para quem parou (7 dias ou mais na etapa) ou recebeu uma resposta negativa (Inconforme, Exigência, Garantia Inconforme). Quem está em espera fica listrado e no fim da lista.

## Recursos

- **Puxar a ponta da barra** muda a etapa, com "Desfazer". Clicar na ponta ou no nome da etapa mostra todas. A próxima etapa fica a um clique, na casa ao lado.
- **Concluir** só para quem está em Assinando Contrato; pede a data da assinatura.
- **A régua filtra**: cada fase diz quantos clientes tem e quantos estão parados.
- **Ficha** com o caminho no topo, "Passar para a próxima etapa", cliente anterior e próximo, observações escritas ali mesmo, e as abas Documentos, Tarefas e Histórico (com os dias em cada etapa).
- **Copiar andamento**: mensagem pronta para o corretor, sem CPF, valores nem observações.
- **Cadastro** avisa quando o CPF já existe ou não confere. O aviso não impede de gravar.
- **Pagamentos** com o valor de cada um. Na soma, "a informar" mostra as vendas em que falta acertar a comissão.
- Filtros novos: corretor e cidade. Responsável e corretor deixaram de ser um filtro só.

## Regras

- Cada mudança grava só o campo que mudou. Se o servidor recusar, a barra volta e o motivo aparece.
- Duas mudanças seguidas no mesmo cliente são gravadas na ordem.
- Quem muda de etapa fica no lugar até a lista ser reordenada (trocar de aba, filtro, ordem ou fechar a ficha), para a linha não fugir do mouse.
- Editar o cadastro não mexe na etapa.
- Inconforme fica no mesmo ponto de Aguardando Conformidade; a etapa sugerida depois dele é Enviando para Conformidade.
- Assistente não vê financiamento, remuneração nem comissão, nem as opções que falam deles. Só o administrador vê comissões.
- A lista se atualiza ao voltar para a janela, no máximo a cada 30 segundos e nunca no meio de uma gravação.
- Endereços: os atalhos do Dashboard continuam (`tab`, `fase`, `mes`, `venda`); `?client=ID` abre a ficha e `?new=1` abre o cadastro.

## Servidor

Os dias na etapa vêm do histórico. Mudar por engano e desfazer reiniciava a contagem e escondia um cliente parado. Agora uma ida e volta em até 15 minutos não conta como etapa nova (`api/clientStatusAge.js`). O banco não mudou.

Nos assinados, a data da etapa é gravada pelo servidor no próprio cliente: desfazer ali ainda reinicia a contagem.

## Técnica

- `useClients` guarda a lista e grava; `useRemoteList` busca contratos, simulações e histórico da ficha.
- Regras puras em `utils/clientPath.js` e `clientList.js`.
- Saíram a página antiga, o Kanban antigo, a faixa das etapas e o que só eles usavam.
- Testes: `npm run test:clients` e `npm run test:client-commissions`, com clientes de exemplo e sem servidor.

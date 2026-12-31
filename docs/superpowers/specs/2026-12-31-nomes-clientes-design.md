# Clientes: nomes no mesmo padrão

Pedido de 2026-12-31: parte dos clientes está com o nome todo em maiúsculas e parte só com a primeira letra. Padronizar.

## Padrão

Cada nome com a primeira letra maiúscula, e "de", "da", "do", "das", "dos" e "e" em minúsculas: **Pessoa de Exemplo dos Santos**. É mais fácil de ler e corta menos nomes na lista. Tudo em maiúsculas foi descartado por isso; mudar só na tela, sem gravar, também, porque a busca, as mensagens e o cadastro continuariam diferentes.

- Só muda as letras de quem está todo em maiúsculas ou todo em minúsculas. Grafias como "McDonald" ficam.
- Em nome já misturado, só "De", "Da" e "Dos" no meio passam para minúsculas.
- O que está entre parênteses é visto à parte. II, III e IV ficam em maiúsculas.
- Acentos não são adivinhados.

## Onde vale

- **Cadastro**: o nome é acertado ao sair do campo, antes de salvar. Quem edita outra coisa não muda um nome que ficou fora do padrão de propósito.
- **Gerador de contratos**: o cliente novo nasce no padrão. O contrato e a cópia dos dados dele ficam como foram digitados (o documento já põe os nomes em maiúsculas).
- **Quem já estava cadastrado**: a página Clientes avisa o administrador, que confere "como está" e "como fica", corrige acentos no próprio campo, desmarca quem deve ficar e aplica. Os desmarcados não são cobrados de novo naquele navegador.

## Regras

- `POST /api/clients/names` (só administradores) troca o nome apenas de quem ainda tem o nome conferido e não está na lixeira.
- A data e o autor da última alteração e os dias na etapa não mudam. O nome de antes fica no histórico do cliente (`renamed`), que não aparece na atividade recente do Dashboard.
- O aviso de sucesso tem "Desfazer".

## Onde está

`frontend/src/utils/clientName.js` (a regra, usada também pela API), `hooks/useNameFixes.js`, `components/clients/ClientNamesModal.jsx` e `api/clientNames.js`. Testes: `npm run test:clients` no site e `npm run test:client-names` na raiz.

# Clientes: nomes no mesmo padrão

Pedido de 2026-12-31: parte dos clientes está com o nome todo em maiúsculas e parte só com a primeira letra. Padronizar.

## Padrão

Cada nome com a primeira letra maiúscula, e "de", "da", "do", "das", "dos" e "e" em minúsculas: **Pessoa de Exemplo dos Santos**. É mais fácil de ler e corta menos nomes na lista. Tudo em maiúsculas foi descartado por isso; mudar só na tela, sem gravar, também, porque a busca, as mensagens e o cadastro continuariam diferentes.

- Só muda as letras de quem está todo em maiúsculas ou todo em minúsculas. Grafias como "McDonald" ficam.
- Em nome já misturado, só "De", "Da" e "Dos" no meio passam para minúsculas.
- O que está entre parênteses é visto à parte. II, III e IV ficam em maiúsculas.
- Acentos não são adivinhados.

## Onde vale

- **Cadastro**: o nome é acertado ao sair do campo, e a API salva no padrão qualquer nome que receba.
- **Gerador de contratos**: o cliente novo nasce no padrão. O contrato e a cópia dos dados dele ficam como foram digitados (o documento já põe os nomes em maiúsculas).
- **Quem já estava cadastrado**: acertado de uma vez, sem perguntar, quando a API sobe em produção (inclusive quem está na lixeira). Rodar de novo não muda nada.

A primeira versão tinha uma janela para um administrador conferir nome por nome. A pessoa testou e pediu para tirar: "não precisa pedir pra confirmar a alteração".

## Regras

- A data e o autor da última alteração e os dias na etapa não mudam.
- O nome de antes fica no histórico do cliente (`renamed`, por "Sistema"), que não aparece na atividade recente do Dashboard. É por ele que se volta atrás.
- Quem quiser uma sigla escreve misturado: "CEF Ltda" fica assim; "CEF LTDA" vira "Cef Ltda".

## Onde está

`frontend/src/utils/clientName.js` (a regra, usada pelo site e pela API), `api/clientCommission.js` (ao salvar) e `api/clientNames.js` (os já cadastrados). Testes: `npm run test:clients` no site e `npm run test:client-names` na raiz.

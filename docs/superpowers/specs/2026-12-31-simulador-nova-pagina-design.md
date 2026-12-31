# Simulador: página nova

Pedido de 2026-12-31: refazer a página do Simulador do zero. Continua no visual novo (azul do logo) e no branch `simulador-nova`.

## Ideia

O corretor quer responder três perguntas: quanto de entrada, quanto de parcela e em qual linha. Antes era preciso trocar de aba para comparar. Agora **os dados do cliente ficam no topo e as três linhas da CAIXA aparecem calculadas lado a lado**. A escolhida se abre em um desenho: o imóvel como prédio, dividido entre a entrada e o banco, e as parcelas descendo até a quitação.

| Parte | O que mostra |
|---|---|
| Topo azul | Nascimento, renda, valor do imóvel, condição, município, FGTS e subsídio: valem para todas as linhas |
| Linhas | Minha Casa, Minha Vida, SBPE e Pró-Cotista, nesta ordem, com parcela, entrada e taxa, ou o motivo de não atender |
| Ajustes | Entrada ou valor financiado, sistema, prazo, parcela desejada e relacionamento com a CAIXA |
| Desenho | O prédio (entrada e financiamento) e as parcelas por dentro (amortização, juros, seguros) |
| Embaixo | Diagnóstico, o que faria a entrada cair, composição da parcela, condições e soma até a quitação |
| Celular | A mesma ordem em uma coluna, com a entrada e o valor financiado antes do resultado e uma barra que mostra a entrada e a parcela enquanto se preenche |

Laranja é só para o que falta (de entrada, de dado ou de requisito).

## Recursos

- **Valor financiado**: para quando já se sabe quanto a pessoa quer financiar. A entrada e o valor financiado são os dois lados da mesma conta: preencher um calcula o outro. O último preenchido fica como está quando o valor do imóvel muda.
- **Puxar a divisa do prédio** muda a entrada; **puxar o fim das parcelas** muda o prazo, de 12 em 12 meses. Os dois funcionam pelo teclado.
- **Menor entrada**: marca a linha que pede menos entrada. Quando todas pedem a mesma, marca a de **menor parcela**. Enquanto falta o município, não marca nenhuma.
- **Para dar menos entrada**: quando a renda limita o financiamento, mostra a renda que resolveria, o prazo máximo e o outro sistema, com botão para usar. Só aparece o que muda a entrada em pelo menos 1% do valor do imóvel.
- **Município em um campo só**, com busca e o teto ao lado. Antes de digitar, mostra as cidades da região.
- **Cada mês**: passar o mouse nas parcelas mostra o mês, a idade do cliente, a composição e o saldo. "Ver ano a ano" abre a tabela.
- **Simulação salva** abre com os valores gravados. Se hoje a conta der outro resultado, a página diz qual e oferece atualizar.

## Regras

- O cálculo (`housingSimulator.js`), o PDF e a mensagem do WhatsApp não mudaram. O formato gravado no cadastro do cliente ganhou só `financedAmount`, vazio quando a pessoa preenche a entrada; `downPayment` continua sendo o que o cálculo usa.
- A simulação começa no Minha Casa, Minha Vida e no PRICE, que também aparece antes do SAC. As salvas mantêm a linha e o sistema delas. Sem o município, as outras duas linhas já aparecem calculadas.
- As parcelas mês a mês usam a taxa, os seguros e a tarifa da primeira, a mesma premissa da última parcela estimada. A TR não entra, e a página avisa.
- Campos digitados recalculam depois de uma pausa; botões, listas e o desenho, na hora.
- Entrada vazia vale a menor possível. Encostar o prédio na menor entrada deixa o campo vazio.
- O município só é pedido no Minha Casa, Minha Vida, e nem lá quando a renda, o valor ou a idade já estão fora.
- Erros só aparecem depois de tentar calcular, com o cursor no primeiro dado que falta.
- Corretor não vê "Salvar no cliente".
- Bradesco segue desligado em `config/features.js`. Ligado, volta como uma quarta linha. As simulações salvas nele abrem como foram gravadas e são refeitas na CAIXA na primeira alteração.

## Onde está

`pages/HousingSimulator.jsx`, `components/simulator/`, `hooks/useSimulator.js` e `utils/simulator*.js` (formulário, linhas, parcelas e textos). Testes: `npm run test:simulator`.

# Contratos: página nova

## Ideia

O contrato é o centro da página. De um lado ficam os campos; do outro, em uma folha contínua, o parágrafo que cada campo
escreve. O que falta aparece no lugar exato do texto, em laranja e com o nome do dado. Não há mais etapas travadas: as
cinco partes (vendedores, compradores, imóvel, pagamento, data e registro) ficam abertas na mesma página.

## Decisões

- **A folha é instantânea.** O texto vem de `frontend/src/utils/contractText.js`, o mesmo arquivo que a API usa para montar o
  Word. `scripts/verify-contract-text.mjs` confere que cada parágrafo da folha sai igual no documento.
- **As páginas em PDF são sob demanda** ("Ver páginas"): a conversão leva vários segundos e o servidor faz uma por vez. Com
  outra na frente, a tela espera a vez sozinha.
- **Régua no topo** com quanto falta em cada parte; clicar leva ao primeiro dado que falta. A barra de baixo diz o próximo
  dado, copia a lista do que falta (para o WhatsApp), mostra as páginas e gera o Word.
- **Preencher a partir de um cliente**: nome, CPF, imóvel, valores da última simulação e, do último contrato da mesma pessoa,
  RG, estado civil e endereço. **Ou de um imóvel do mapa**: endereço, tipo, proprietário e valor. Documento de uma pessoa
  nunca fica no nome de outra. Trocar de cliente começa do zero.
- **Desfazer no lugar de confirmar**: preencher, remover pessoa, abrir outro contrato e começar outro têm volta por 10
  segundos. Só excluir um contrato gerado, que não tem volta, pede confirmação.
- **Cobrança na hora certa**: o que falta só é marcado nos campos depois de tentar gerar; um CPF errado, ao sair do campo.
- **Pagamento** em uma barra; a diferença para o valor do imóvel fecha em um clique.
- **Onde fica guardado**: na ficha do cliente, avulso ou cadastrando o comprador. Corretor: só avulso.
- **Gerados**: a lista de tudo o que a pessoa já podia baixar, com busca, abrir, baixar e excluir (`GET /api/contracts` e
  `GET /api/contracts/:id`, em `api/contractList.js`). A lista não leva CPF nem RG.
- **Rascunho** no navegador, por usuário, no mesmo formato de antes. Some quando o contrato é gerado.

## O que não mudou

O modelo do Word e o texto gerado (60 contratos sorteados comparados antes e depois), as rotas que gravam contratos, as
permissões de baixar e excluir e o endereço da página (`/contract-generator`).

## Correções no modelo do Word

Pedidas depois da página pronta: a data saía com a cidade e o ponto repetidos ("Sumaré, Sumaré, … 2026..", e "Sumaré" mesmo com
outra cidade no contrato), o título dizia "VENDEDORE(S)" e, com duas pessoas, havia um ponto antes do "e" (agora "…, 102; e
FULANO, …"). Como o Word é montado a cada download, valem também para os contratos já gerados.

Depois, a pedido:

- **Só aparece o que tem valor.** Sinal, FGTS, recursos próprios, financiamento e a reserva para documentação com R$ 0,00 não
  entram no contrato; as letras (a, b, c) se ajustam sozinhas. A regra é `hasAmount`, em `contractText.js`, e vale para a folha
  e para o Word. Sem financiamento, banco e prazo não são pedidos nem aparecem nos campos.
- **Compra à vista.** Sem financiamento, saem também a cláusula da não aprovação do financiamento (as seguintes se renumeram;
  nenhuma outra a cita) e "taxas do banco" na frase da reserva.
- **Sem testemunhas.** O fecho termina em "vias de igual teor e forma."; o modelo nunca teve linhas para elas.
- **Uma linha de assinatura por pessoa.** A segunda só existe com a segunda pessoa. Com três ou quatro, o bloco da imobiliária
  começa em outra página, para não se dividir.
- **"COMPRADOR(ES)"** também no título da primeira página, como na assinatura.

No modelo, o que depende de haver valor ou segunda pessoa fica entre `{#TEM_...}` e `{/TEM_...}`, cada marca no seu próprio
parágrafo (que some ao gerar).

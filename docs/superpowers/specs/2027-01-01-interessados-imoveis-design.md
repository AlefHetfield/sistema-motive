# Interessados e Imóveis, cruzados

Aprovado em 01/01/2027: "Pode começar o cruzamento de Interessados com Imóveis".

## Para que serve
O interessado diz o que procura e o imóvel tem os mesmos dados, mas ligar um ao outro depende da memória de alguém. O sistema
passa a responder, nos dois sentidos: **o que eu ofereço a esta pessoa?** e **a quem eu ofereço este imóvel?**

## O que serve
- Só imóvel à venda: "Disponível" e "Com engenharia", a mesma regra das Capas de post e do Editor de fotos.
- Conta só o que a pessoa disse: tipo, cidade, quartos (o pedido ou mais) e valor máximo. Sem nada disso, não há o que cruzar.
- Lote e terreno são o mesmo tipo. Em terreno e comercial, quartos não contam. Cidade ignora acento, maiúsculas e "/SP".
- **Quase serve**: uma única diferença, sempre dita: até 10% acima do valor, 1 quarto a menos, ou um dado que falta no cadastro
  do imóvel ("sem preço"). Tipo ou cidade diferente não entra.
  Vêm do mais perto do pedido ao cadastro incompleto, e as listas longas abrem de 10 em 10.

## Onde aparece
- **Ficha do interessado**, "Imóveis que servem": foto, preço, onde fica, e o WhatsApp já com os dados do imóvel. Depois, "Quase
  servem", com o motivo. Diz o que falta anotar para acertar mais. Não aparece para quem já virou cliente.
- **Lista de Interessados**: quantos servem e quantos são novidade.
- **Ficha do imóvel**, "Interessados": quem procura um assim e quem já perguntou por ele, com o que difere. Ficam de fora
  encerrados e quem está em "Fechando", que já tem o seu imóvel.
- **Ao cadastrar um imóvel, baixar o preço ou voltar a oferecê-lo**: aviso de quantos interessados procuram um assim.

**Novidade** é o imóvel cadastrado, ou que baixou de preço, depois do último contato com a pessoa (ou do cadastro dela).
Registrar o contato zera as novidades; não há nada para marcar como visto.

## Quem vê
Nada muda: corretor e assistente cruzam só com os interessados que atendem, administradores com todos. A conta é feita na tela,
com as listas que a API já limita por pessoa.

## Dados
`properties` ganha `previousPrice` e `priceDroppedAt`, preenchidos pela API quando o preço cai, na edição e na atualização pelo
site. Subir o preço limpa os dois. Queda de mais da metade é tratada como correção de digitação. Só colunas novas e opcionais.

## Mensagem
A mesma de "Separar para o cliente": bairro e cidade, nunca o endereço nem o proprietário. A pessoa revisa e envia.

## Caminhos considerados
1. **Cruzar na tela, com as listas que já existem (escolhido).** Regras em um arquivo só, testado; muda na hora ao editar.
2. Cruzar na API, com consulta no banco: só compensa com muitos milhares de cadastros, e duplicaria a regra de cidade e tipo.
3. Guardar cada par em uma tabela: permitiria "já enviei este", mas exige manter a tabela certa a cada mudança.

## Fora desta entrega
Registrar que o imóvel foi enviado, mandar vários de uma vez, filtro "com novidades" e aviso fora do sistema.

# Nova página de Imóveis

Aprovado em 31/12/2026. Trabalho no branch `visual-novo`; nada vai para produção sem o ok do usuário.

## Intenção

A página serve principalmente para achar opções para um cliente. Hoje o mapa ocupa a tela e as fotos ficam do tamanho de um selo, embora quase todos os imóveis tenham foto. A página nova parte das fotos e do orçamento; o mapa acompanha.

## O que a pessoa vê e faz

- **Régua de preços na faixa do topo**, com quantos imóveis há em cada faixa. Tocar em uma ou em várias filtra. É a peça principal da página, com a inclinação do logo.
- **Fotos grandes** com preço, nome, características e bairro. Etiqueta só no que foge do normal: status diferente de "Disponível".
- **Três jeitos de ver:** Fotos, Fotos e mapa (padrão no computador), Mapa. No celular, fotos e um botão para o mapa.
- **Mapa ao lado:** passar o mouse numa foto destaca o ponto, e o contrário. Clicar no ponto abre um resumo; dele se abre a ficha.
- **Ficha larga:** as fotos de um lado, dados e ações do outro.
- **Pendências numa linha:** quantos precisam de confirmação de disponibilidade e quantos têm cadastro incompleto. Cada uma filtra. Os incompletos vão para o fim da lista.
- **Separar para o cliente (novo):** marcar imóveis e mandar todos numa única mensagem.

## Continua como está

Busca de imóvel ou endereço, todos os filtros, favoritos, cadastro (inclusive pelo mapa), edição, exclusão, "Atualizar Imóveis", tela cheia do mapa, cores das cidades, links `?property=<id>`, permissões por perfil, abas Engenharias e Captação. API e banco não mudam.

## Regras

- Faixas de preço, com o valor de cima incluído: até 200, 200 a 250, 250 a 300, 300 a 400, 400 a 600 e mais de 600 mil. A contagem respeita os outros filtros. Faixa e valor mínimo/máximo não valem ao mesmo tempo: usar um limpa o outro.
- Cadastro incompleto: sem foto, sem valor, valor abaixo de R$ 50 mil, sem tipo, ou sem dormitórios (menos em terreno, lote e comercial).
- Incompletos vão para o fim, menos na ordem "Mais recentes" (quem acabou de cadastrar precisa achar o imóvel). Favorito continua na frente.
- Precisa confirmar: o mesmo critério do Dashboard (nunca confirmada, ou há 15 dias ou mais).
- Mensagem ao cliente: só bairro e cidade; o endereço exato fica com a imobiliária.
- Link de pasta do Google (Drive ou Fotos) no campo do anúncio é da equipe: abre como pasta de fotos na ficha e não vai na mensagem nem no resumo.
- Capa: a foto do cadastro; se o navegador não puder mostrá-la, a primeira foto da pasta do Drive, buscada só quando o cartão chega perto da tela. Medido em 31/12/2026: de 274 fotos de cadastro, 175 abrem, 93 são do Google My Maps (o Google não deixa aparecer em outros sites), 4 dão erro e 2 são links de pasta. As 99 têm pasta no Drive.
- "Só a área do mapa" começa a valer quando alguém mexe no mapa; ao abrir, as fotos mostram todos os imóveis.
- Os separados ficam guardados só na aba do navegador, por usuário, como os filtros.

## Abordagens

1. **Fotos como peça principal, mapa ao lado (escolhida).** Atende quem procura por cliente e orçamento. Custa: a lista deixa de ser agrupada por cidade; a cidade vira filtro.
2. **Mapa como principal.** Bom para quem procura por região, mas muda pouco.
3. **Partir do cliente e sugerir imóveis.** O mais ambicioso, mas o sistema não guarda o que cada cliente procura.

## O que faria isto falhar

- Alguma função de hoje sumir ou ficar mais longe.
- Endereço exato ou dado do proprietário sair na mensagem do cliente.
- Em notebook baixo, a régua e os filtros não deixarem ver nenhuma foto inteira.
- Carregar o Google Maps para quem só quer ver as fotos.

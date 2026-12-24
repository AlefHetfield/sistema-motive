# Mapa de imóveis: melhorias visuais

Aprovado em 2026-12-24. Mapa medido no banco local, com 284 imóveis.

## Por quê

Bater o olho no mapa precisa dizer onde estão os imóveis e de que cidade são. Hoje a mesma cor significa duas coisas (Paulínia = "Indisponível", Nova Odessa = "Confirmando disponibilidade"), 95% dos pins ficam encobertos no zoom de abertura e a ficha pode esconder o pin do imóvel aberto.

## O que muda

1. **Cor é sempre a cidade.** O status vira marca no pin: "Indisponível" fica vazado; "Com engenharia" (capacete), "Em negociação" (relógio) e "Confirmando disponibilidade" (!) ganham um selo neutro. Vale para ponto, ícone e etiqueta de preço. O nome do pin também diz o status.
2. **A ficha não esconde o pin.** Ao selecionar um imóvel, o mapa anda o mínimo para o pin aparecer, só se ele estiver atrás da ficha. É a única exceção nova à regra de que só busca, cidade ou ponto pedido movem o mapa.
3. **Grupos de longe.** Até o zoom 13, imóveis próximos da mesma cidade viram um círculo com a quantidade, na cor da cidade. Clicar aproxima até o grupo se separar. Grupo com favorito mostra a estrela. Na divisa, grupos de cidades diferentes se afastam alguns pixels para o número não ficar coberto.
4. **Abertura mais perto.** O mapa abre no maior zoom em que cabem 97% dos imóveis. "Ver todos os imóveis" e os filtros continuam enquadrando tudo.
5. **Acabamento.** Contorno escuro no amarelo de Hortolândia, botão do Street View escuro no tema escuro e total de imóveis em um lugar só (na lista; com a lista recolhida, no topo).

## Não muda

Cores das cidades, símbolos dos pins que vieram do My Maps (agora desenhados em vetor, com símbolo escuro sobre o amarelo), filtros, ficha, cadastro e API. Nenhuma dependência nova.

## Caminhos considerados

- **Cor por cidade com marca de status (escolhido).** Mantém as cores que a equipe já conhece.
- **Cor por status.** Quase tudo está "Disponível": o mapa ficaria de uma cor só.
- **Trocar só as duas cores repetidas.** Resolve a coincidência, mas a cor continua com dois significados.
- **Biblioteca de agrupamento do Google.** Junta cidades diferentes no mesmo círculo e perde a cor; o agrupamento próprio é uma função pequena.

## Plano

| Parte | Arquivo |
|---|---|
| Contas de tela: abertura, grupos, desvio da ficha | `frontend/src/utils/propertyMapCamera.js` (novo) |
| Desenho dos pins e dos grupos | `frontend/src/components/properties/propertyMarkers.js` (novo, sai do `PropertyMap.jsx`) |
| Ligação com o Google Maps | `frontend/src/components/properties/PropertyMap.jsx` |
| Total em um lugar só, marca da ficha | `frontend/src/pages/PropertiesMap.jsx` |
| Street View escuro | `frontend/src/theme.css` |
| Testes | `frontend/scripts/verify-property-map-markers.mjs` (novo) e `verify-property-map-view.mjs` |

Ordem, cada passo com o teste antes: cores e marcas, contas de tela, grupos no mapa, abertura, desvio da ficha, acabamento, conferência visual nos dois temas e no celular.

## Casos que não podem quebrar

- Imóvel aberto por link (tarefas, agenda) que ficaria fora da abertura: o mapa mostra todos, para o pin aparecer.
- Imóvel sem localização: continua na lista ao abrir o mapa.
- Imóvel escondido dentro de um grupo: ao passar o mouse na lista ou selecionar, o pin aparece.
- Imóveis no mesmo ponto exato: clicar no grupo para no zoom 16, sem ficar preso.
- Mapa escondido (lista do celular): nada se move até ele aparecer.

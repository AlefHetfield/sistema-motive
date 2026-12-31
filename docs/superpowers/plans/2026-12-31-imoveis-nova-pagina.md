# Nova página de Imóveis: plano

**Objetivo:** trocar a página do mapa por uma vitrine de fotos com régua de preços, mapa ao lado, ficha larga e a função de separar imóveis para o cliente.

**Arquitetura:** `PropertiesWorkspace` continua com as três abas. `PropertiesMap.jsx` sai e entra `PropertiesCatalog.jsx`, que só compõe; dados em `usePropertyCatalog`, regras em `utils`, cada parte da tela em um componente. `PropertyMap` (Google) não muda.

**Spec:** `docs/superpowers/specs/2026-12-31-imoveis-nova-pagina-design.md`

**Execução:** nesta sessão, no branch `visual-novo`, sem push.

## Regras gerais

- Valem as regras visuais das etapas 2 e 3 (faixa verde, laranja só para atenção, sem caixa dentro de caixa, sem maiúsculas, sem degradê, estrela verde).
- Teste antes do código. API e banco não mudam.

## Tarefas

1. **Regras.** `utils/propertyMapView.js`: `PRICE_BANDS`, `priceBandOf(property)`, `togglePriceBand(filters, key)`, `priceBandsLabel(filters)`, `propertyGaps(property)`, filtros `priceBands` e `pending` (`availability` | `incomplete`), incompletos no fim em `sortProperties`, `view` e `picked` em `loadMapView`. `utils/propertyShare.js`: `propertyFacts`, `propertyShareText(property)`, `clientMessage(properties, opening)`, `whatsappLink(text)`. Testes: `verify-property-catalog-rules.mjs`.
2. **Dados.** `hooks/usePropertyCatalog.js`: carregar (com erro e nova tentativa), favoritar, salvar, excluir, atualizar anúncios.
3. **Partes.** `PriceRuler`, `PropertyPhotoCard`, `PropertyFilters`, `PropertyPeek`, `PropertySheet`, `ClientPicks`.
4. **Página.** `PropertiesCatalog.jsx`; aba "Imóveis" no lugar de "Mapa"; textos "Ver no mapa" que abrem a ficha viram "Ver imóvel". Testes: `verify-property-map-view.mjs` e `verify-properties-workspace.mjs` adaptados, com régua, separados, pendências, ficha e os três jeitos de ver.
5. **Conferência.** Bateria, lint, build; claro e escuro de 360 a 1920, notebook baixo e modo compacto; visão de corretor; comparação de funções com a página anterior.

## O que mais pode dar errado

- Imóvel separado que foi excluído, ou que ficou indisponível: some da lista ou aparece com o aviso, sem quebrar a mensagem.
- Filtro guardado de uma versão anterior ou estragado: a página abre normal.
- Mapa escondido (celular ou só fotos) ao filtrar: a lista não pode ficar vazia por causa de uma área antiga.
- Janela aberta sobre a ficha (fotos, edição, exclusão): Esc fecha só a de cima.
- Falha ao carregar: dizer que falhou e oferecer nova tentativa, não "nenhum imóvel".

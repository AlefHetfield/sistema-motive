# Cruzamento de Interessados e Imóveis: plano

**Objetivo:** mostrar os imóveis que servem a cada interessado e os interessados de cada imóvel.
**Desenho:** [2027-01-01-interessados-imoveis-design.md](../specs/2027-01-01-interessados-imoveis-design.md)
**Ordem:** cada tarefa começa pelo teste que falha.

## Atenção na revisão
- Interessado sem nada anotado: não pode combinar com tudo.
- Quem procura casa ou terreno com 3 quartos: o terreno serve.
- "SUMARE/SP", "Sumaré" e "sumare" são a mesma cidade; imóvel sem tipo, sem preço ou com 0 quarto não some nem serve calado.
- Corretor não recebe nenhum dado de interessado de outra pessoa, nem contagem.
- Falha ao buscar os imóveis não derruba a lista de interessados, e vice-versa.

## 1. Queda de preço na API
- [x] `prisma/schema.prisma` e migração `20270101140000_add_property_price_drop`: `previousPrice Float?`, `priceDroppedAt DateTime?`.
- [x] `priceDrop(before, price)` em `api/propertyPriceDrop.js`, usada no `PUT /:id` e no `propertyData` da atualização pelo site.
- [x] `GET /api/properties?view=offers`: só os à venda, só os campos que a tela usa (sem proprietário, endereço exato fica para a ficha).
- [x] Teste: `scripts/verify-property-offers.mjs`.

## 2. Regras
- [x] `frontend/src/utils/leadMatch.js`: `matchProperty(lead, property)` → `null` ou `{ reason }`; `propertyNews(lead, property)` → `''`, `'Novo'` ou `'Baixou R$ 20 mil'`; `offersFor(lead, properties)` → `{ fits, near, news }`; `leadsFor(property, leads)`; `wishGaps(lead)`; `offerMessage(lead, property, reason)`.
- [x] `OFFERED_STATUSES` em `propertyConstants.js`, no lugar das duas cópias. `whatsappUrl(phone, text)`.
- [x] Teste: `frontend/scripts/verify-lead-match.mjs`.

## 3. Interessados
- [x] `useLeads` busca também os imóveis à venda, na mesma hora, sem que uma falha derrube a outra.
- [x] `components/leads/LeadOffers.jsx` na ficha; a contagem em `LeadRows.jsx`.
- [x] Teste: `frontend/scripts/verify-leads-ui.mjs`.

## 4. Imóveis
- [x] `components/properties/PropertyLeads.jsx` na ficha, e o aviso em `PropertiesCatalog.jsx` depois de salvar.
- [x] Teste: `frontend/scripts/verify-property-leads-ui.mjs`.

## 5. Conferência
- [x] Todos os testes, lint e build; navegador em 1440, 1024 e 390, claro e escuro; `.github/copilot-instructions.md`.

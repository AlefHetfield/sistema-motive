# Editor de fotos: sete melhorias

Pedido em 2026-12-25 ("Pode fazer todas"), a partir da lista de sugestões. O desenho dos itens 1 e 7 foi mostrado antes; os detalhes dos outros são decisões minhas, marcadas com (decisão).

## Por quê

O realce já funciona bem. Falta o que vem depois dele: deixar as fotos prontas para o anúncio sem abrir outro programa.

## O que muda

1. **Escolher e ordenar.** Arrastar as miniaturas define a ordem do anúncio; a primeira ganha o selo "Capa". O X numa foto do imóvel vira "Fora do anúncio": ela vai apagada para o fim da tira e volta com um clique. Ordem e escolha ficam no imóvel, para toda a equipe. Foto nova na pasta entra no fim, marcada "Nova".
   - O .zip do editor e as opções "Realçadas" e "Com marca d'água" da ficha saem só com as escolhidas, numeradas nessa ordem. "Originais" da ficha continua trazendo todas.
   - A galeria da ficha, a saúde das fotos e a capa de post seguem a mesma ordem (decisão).
   - Sem arrastar: "Usar como capa" e Shift + setas movem a foto aberta (decisão).
2. **Compartilhar várias no celular.** O botão de compartilhar oferece "Esta foto" ou "As N do anúncio". Preparar leva tempo e o navegador só abre o compartilhamento logo após um toque, então as fotos são preparadas primeiro e um segundo toque compartilha. No Android vai em grupos de até 10 fotos.
3. **Cortar.** Livre, 4:3, 1:1, 4:5, 9:16 e 16:9, uma foto por vez. O arquivo sai com o corte em 1920 px (ou 4096), se a original tiver tamanho para isso.
4. **Borrar uma área.** Desenha-se um retângulo sobre a placa, o rosto ou o porta-retrato. A área vira poucas manchas de cor (média de blocos grandes), que não dá para desfazer no arquivo.
   - O borrado é preso à foto original, não ao quadro: girar, corrigir a perspectiva ou cortar não descobre a área.
   - Vale também em "Originais" e na capa de post com o realce desligado (decisão: privacidade não pode depender do realce).
5. **Perspectiva.** Desfaz as paredes que fecham para cima ou para baixo. A análise sugere o valor; o passo começa desligado, para nenhuma foto já pronta mudar sozinha (decisão). Dá para ajustar à mão no ajuste fino.
6. **Desfazer e zoom.** Desfazer e refazer por foto (Ctrl+Z, Ctrl+Shift+Z). Zoom até 4x com botões, Ctrl + roda, pinça ou duplo clique; aproximada, a foto é refeita em resolução maior para conferir a nitidez.
7. **.zip mais rápido.** As duas próximas fotos já vão baixando enquanto uma é tratada.

## Não muda

Os arquivos do Drive e do Google Fotos, a marca d'água, o realce automático das fotos existentes e a miniatura do imóvel no mapa e nas listas (continua a primeira da pasta). "Voltar ao automático" desfaz luz, cor e inclinação, mas mantém o corte e o borrado. "Usar nas outras fotos" não copia corte, borrado, inclinação nem perspectiva. A sugestão de perspectiva vai até 60% da correção máxima (mais que isso cortaria demais a foto); o resto fica no controle manual. Nenhuma dependência nova.

## Caminhos considerados

- **Ordem numa tabela própria do imóvel (escolhido).** Um registro por imóvel, como a capa de post. Guardar a posição em cada foto obrigaria a regravar todas a cada arrasto e a ter análise antes de ordenar.
- **Corte e borrado dentro dos ajustes da foto (escolhido).** Aproveita gravação, aviso entre abas, desfazer e capa de post. A alternativa, uma imagem editada guardada no servidor, custaria armazenamento e perderia o "voltar atrás".
- **Perspectiva calculada no navegador (escolhido).** Serviço externo ou IA custaria por foto e mandaria as fotos para fora.

## Plano

| Parte | Arquivo |
|---|---|
| Ordem e escolha: regras | `frontend/src/utils/photoSelection.js` (novo) |
| Ordem e escolha: banco e API | `prisma/`, `api/propertyPhotoSelection.js` (novo), `api/propertyRoutes.js`, `Dockerfile` |
| Contas de corte, perspectiva e borrado | `frontend/src/utils/photoGeometry.js` (novo) |
| Ajustes, análise e cópia | `frontend/src/utils/photoEnhance.js` |
| Desfazer | `frontend/src/utils/settingsHistory.js` (novo) |
| Grupos para compartilhar | `frontend/src/utils/photoShare.js` (novo) |
| Tratamento das fotos | `frontend/src/workers/photoEnhance.worker.js` |
| Telas | `frontend/src/pages/PhotoEditor.jsx`, `frontend/src/components/photo-editor/` |
| Quem usa as fotos | `usePropertyPhotos.js`, `propertyPhotoTools.js`, `PostCoverGenerator.jsx` |

Ordem, cada passo com o teste antes: 1 e 7; 6; contas de 3, 4 e 5; worker; ferramentas na tela; 2; conferência no navegador, nos dois temas e no celular.

## Casos que não podem quebrar

- Imóvel sem ordem salva: tudo como hoje, na ordem da pasta.
- Foto apagada da pasta some da ordem sem deixar buraco na numeração.
- Área borrada nunca aparece no arquivo do editor nem na capa, seja qual for a combinação de ajustes.
- Ajustes salvos antes desta mudança continuam valendo, sem corte, borrado ou perspectiva.
- Trocar de imóvel ou fechar a aba logo depois de arrastar: a ordem é gravada.

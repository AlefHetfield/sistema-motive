# Capas de post: página nova

Pedido de 2026-12-31: recriar a página do zero, com funções novas que façam sentido. As artes quadrada e vertical não mudam
(comparadas pixel a pixel com as de antes, em 36 combinações de textos, selos e condições).

## Endereços

| Endereço | O que abre |
| --- | --- |
| `/capa-post` | O mural com todas as capas |
| `/capa-post?imovel=ID` | A capa do imóvel (ficha do imóvel, editor de fotos) |
| `/capa-post?avulsa=1` | Uma capa sem imóvel, com fotos do computador |

## Mural

Cada imóvel aparece com a arte quadrada desenhada na hora, em três grupos:

1. **O valor mudou**: a capa guardada tem outro preço. Só imóveis à venda (Disponível, Com engenharia).
2. **Capas guardadas**: da mais recente para a mais antiga.
3. **Ainda sem capa**: imóveis à venda, primeiro os que têm pasta de fotos.

`GET /api/properties/post-covers` devolve as capas guardadas sem legenda e sem carrossel. Não há mudança no banco.

## Editor

- Os formatos ficam na faixa azul, cada um com a arte de verdade: Quadrado, **Retrato (1080 × 1350)**, Vertical e **Carrossel**.
  Olhar outro formato não conta como mudança.
- As fotos do imóvel ficam ao lado da arte; um clique coloca a foto no espaço escolhido. Arrastar, roda do mouse, setas e +/−
  enquadram.
- **Escrever na arte**: clicar em um texto abre um campo no lugar dele. Enter confirma, Esc desiste. Texto vazio mostra um
  espaço pontilhado, que não sai na imagem.
- **Desfazer e refazer** (Ctrl+Z, Ctrl+Y), 50 passos.
- **Selos**: os dois de sempre e cinco desenhados no mesmo estilo (Acabou de chegar, Imóvel exclusivo, Aceita FGTS, Minha Casa
  Minha Vida, Pronto para morar). Até três na arte. **Vendido** põe uma faixa na foto e tira valor, condições e selos.
- **Calcular**: entrada e 1ª parcela pelo simulador do sistema, para a renda e a idade informadas, arredondadas para cima
  (entrada de 100 em 100, parcela de 10 em 10). Só entra na arte pelo botão, com aviso de que é simulação.
- **Ver no Instagram**: escurece o que a grade do perfil (3:4) corta ou o que os stories cobrem (13% em cima, 17,7% embaixo).
- **Legenda** em três jeitos (Completa, Curta, WhatsApp), com telefone e CRECI. O telefone fica guardado por pessoa, no navegador.

### Carrossel

Capa retrato, até 8 fotos e um fechamento com os dados do imóvel e o contato. Aberto pela primeira vez, já vem com as 5 próximas
fotos do anúncio (as que ficam fora do anúncio não entram sozinhas). Cada foto tem enquadramento próprio e, se a pessoa quiser, o
nome do cômodo. Sai em JPG numerado, em um .zip, ou direto pelo compartilhamento do celular.

## Guardar

Baixar, copiar e compartilhar guardam a capa no imóvel, como antes. O botão **Guardar** faz isso sem baixar. Sair com mudanças
pergunta antes. Fotos do computador nunca são gravadas.

Capas guardadas antes desta página abrem como estavam. Se a lista de fotos do Drive não carregar, as fotos da capa guardada são
mantidas, para que guardar de novo não as apague.

## Regras que não podem mudar

- Foto com área borrada no editor nunca é exportada sem o borrado, mesmo com o realce desligado: se não der para aplicar, a
  exportação para e avisa qual foto é (`utils/coverPhotos.js`).
- Entrada, parcelas e selos são de cada imóvel: capa nova começa sem eles.
- A legenda escrita à mão só tem o valor antigo trocado quando o preço muda; o resto fica como a pessoa escreveu.

## Arquivos

- `utils/postCover.js` (arte), `postCoverCarousel.js`, `postCoverCaption.js`, `postCoverConditions.js`, `postCoverDesign.js`
  (estado da capa), `postCoverMural.js` (grupos), `coverPhotos.js` (fotos e tratamento).
- `pages/PostCovers.jsx`, `components/post-cover/`, `hooks/useCoverStart.js`, `hooks/useUndoable.js`.
- Testes: `npm run test:post-cover` na raiz e em `frontend/`.

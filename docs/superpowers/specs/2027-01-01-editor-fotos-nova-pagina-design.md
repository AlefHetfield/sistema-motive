# Editor de fotos: página nova

Pedido em 2027-01-01: "Recrie agora a página do Editor de Fotos do zero e insira novas funções se achar interessante". Liberdade total de desenho; as decisões abaixo são minhas.

## Por quê

O realce já é bom, mas a tela mostra uma foto por vez, num painel comprido, e começa com uma caixa vazia. Quem publica um imóvel trabalha com o conjunto: quais fotos entram, em que ordem, qual precisa ser refeita, o que falta.

## As três telas

1. **Imóveis** (`/editor-fotos`): últimos ajustes, fotos para refazer, ainda sem tratar, só com o ajuste automático e sem pasta de fotos. Busca e "Fotos avulsas".
2. **Mesa de luz** (`?imovel=ID` ou `?avulsas=1`): todas as fotos do anúncio, já tratadas, na ordem. Uma cortina só passa o antes e o depois na mesa inteira; ela abre sozinha uma vez, quando as fotos ficam prontas. Arrastar muda a ordem; marcar várias abre as ações em grupo.
3. **Foto aberta** (`&foto=ID`): a foto grande e quatro abas: Luz, Enquadrar, Retocar e Saída. Cada aba já abre a própria ferramenta na foto.

## Funções novas

- **Antes e depois da mesa inteira.**
- **Nome do cômodo** por foto (sugerido pelo nome do arquivo): ordena o anúncio, mostra o que falta fotografar e dá nome aos arquivos ("AP-123 - 03 - Cozinha.jpg"). Vai também para o nome das páginas do carrossel da capa.
- **Fotos parecidas**: a mesa avisa quando duas fotos são quase iguais.
- **Ações em grupo**: estilo, cômodo, tirar do anúncio e baixar só as marcadas.
- **Estilos**: Natural (o automático), Claro, Acolhedor, Vivo e Neutro, com a miniatura da própria foto.
- **Apagar** objeto pequeno: a área é refeita com um pedaço parecido da própria foto, que a pessoa pode trocar arrastando.
- **Clarear um canto** (ou escurecer), só naquela área.
- **Prumo**: a pessoa risca uma parede e a foto endireita.

## Regras

- As fotos originais não mudam. Foto já ajustada continua igual: os campos novos (`heals`, `lights`) entram vazios.
- Ordem do tratamento: borrar, apagar, clarear, girar, realçar e cortar. O borrado vem primeiro, para a área escondida nunca ser copiada para outro lugar.
- Em "Originais" só o borrado vale.
- Apagar vale para áreas de até 35% do lado. A tela lembra que é para objeto solto, e não para esconder defeito do imóvel.
- Os cômodos ficam junto da ordem das fotos (JSON que já existe), sem migração. Aba antiga que grava a ordem sem os cômodos não os apaga.
- Nenhuma dependência nova. Nada de foto enviada para serviço externo.

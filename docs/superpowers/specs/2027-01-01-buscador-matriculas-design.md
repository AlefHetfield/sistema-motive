# Buscador de Matrículas

Achar o número da matrícula de um imóvel, a partir do que a pessoa tem na mão: o endereço, a quadra e o lote, o indicador fiscal, ou o próprio número para saber que imóvel é.

## O que a base ensina
- 171 mil registros; 81% sem número de casa, 96% com quadra e lote. A tela antiga pedia rua e número e escondia quadra e lote.
- Na mesma quadra, a mesma rua aparece com o nome de planta ("Rua 07") e o atual, alternados de um lote para o outro. Quem busca pelo atual perde os outros.
- Os lotes seguem em ordem ao redor da quadra. Juntando as ruas que se alternam, saem os lados dela; neles, os números das casas andam em uma direção só em 86% dos casos.

## Ideia
Um campo só e **a planta da quadra**: os lotes desenhados em ordem, cada lado com o nome da rua. O lote achado fica destacado; tocar em qualquer um mostra a matrícula dele.

## O que faz
- **Campo único**: entende "Rua Jatobá 120", "Jd Basilicata quadra 11 lote 4-B", "226740", "1.135.1038", "s/n". Número sozinho oferece o que pode ser. Ruas e bairros aparecem enquanto se escreve. O que foi entendido vira etiqueta; tirar uma refaz a busca.
- **Planta**: até 12 quadras, desenhadas inteiras; com mais, a escolha é por bairro e quadra. Nomes que dividem o mesmo lado aparecem juntos, como indício, não certeza.
- **Número que não está na base**: entre quais lotes ele deve ficar, pela ordem dos números vizinhos.
- **Ficha**: matrícula em destaque, copiar, lote anterior e próximo, mapa, link da busca. Lote com mais de uma matrícula mostra todas.
- **Lista** dos mesmos registros, com copiar tudo para planilha.
- Vistas há pouco, neste aparelho e por pessoa.

## Regras
- O endereço da página continua guardando a busca, com os nomes de antes: links antigos abrem.
- Nome entre aspas (`bairro="JARDIM X"`) vale só ele; sem aspas, as regras de palavras de antes.
- A base é fixa: nada é completado por dedução, e o que é dedução diz que é.

## Abordagens
1. Mesma tela com formulário melhor: continua dependendo do número da casa.
2. Mapa de verdade: a base não tem coordenadas dos lotes.
3. **Escolhida:** planta esquemática da quadra.

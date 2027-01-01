# Buscador de matrículas

A ferramenta está em `/matriculas`, no grupo Documentos do menu, para todos os perfis autenticados. A API usa o mesmo middleware de sessão do sistema.

## Uso

Há um campo só. Escreva o que tiver do imóvel: o endereço ("Rua Modelo, 120"), o bairro com quadra e lote ("Jd Exemplo Q 11 L 04"), o número da matrícula ou o indicador fiscal, também como vêm em um contrato ou no IPTU. O campo mostra como leu o texto e os nomes da base que combinam; **Enter** ou **Buscar** fica com a primeira leitura. Escrever não consulta a API. Cada parte entendida vira uma etiqueta embaixo do campo, e o que se escreve depois completa a busca: com a rua na tela, "120" é o número; com o bairro e a quadra, é o lote. Tirar uma etiqueta refaz a busca sem ela. As regras da leitura ficam em `frontend/src/utils/matriculaQuery.js`.

A cidade inicial é Sumaré; o botão ao lado troca para Hortolândia ou todas. Nomes que só existem na outra cidade, ou que também existem nela, são oferecidos com ela na lista. Matrícula e indicador fiscal são procurados em todas as cidades.

Um nome escolhido na lista vale só ele: vai para a busca entre aspas (`bairro="JARDIM EXEMPLO"` não traz o "JARDIM EXEMPLO II"). Um nome escrito à mão traz todos os que têm aquelas palavras.

O resultado é a **planta**: as quadras dos achados, com os lotes em ordem e separados pelos lados que dão para cada rua. Os lotes achados aparecem em azul; os com traços não têm matrícula na base; o número no canto diz que há mais de uma matrícula no lote. Só aparecem os lados com algo achado, e "Ver a quadra inteira" mostra os outros. Ruas que se alternam de um lote para o outro são desenhadas como o mesmo lado: em geral são o nome antigo ("Rua 07") e o atual da mesma rua, e a faixa da rua mostra os dois. O desenho é esquemático, tirado da ordem dos lotes: não mostra medidas, curvas nem a posição da quadra no bairro. As regras ficam em `frontend/src/utils/matriculaPlan.js`, usado também pela API.

Quando os achados passam de 12 quadras ou 900 registros, a tela pede primeiro o bairro e depois a quadra. Até 60 registros sem quadra na base aparecem em lista. **Lista** troca a planta por uma linha para cada registro, e **Copiar tudo** copia os registros em colunas, para colar em uma planilha.

Tocar em um lote abre a ficha: a matrícula, os dados do registro, as outras matrículas do mesmo lote, os lotes vizinhos, o mapa e os botões de copiar. Um achado só já abre a ficha. A matrícula aparece com ponto de milhar, mas é copiada como está na base. **Copiar dados** inclui só os campos preenchidos, sem cidade ou indicador fiscal gravados como 0. As últimas oito fichas abertas ficam em "Vistas há pouco", guardadas no aparelho e por usuário.

A busca enviada fica no endereço da página, com nomes em português: `/matriculas?rua=Rua+Jatobá&numero=120`, e também `bairro`, `cidade`, `lote`, `quadra`, `matricula`, `indicador` e `texto`. Sumaré, a cidade inicial, fica fora do endereço, e todas as cidades aparecem como `cidade=todas`. O link pode ser enviado a outro usuário do sistema, e os botões voltar e avançar do navegador percorrem as buscas. Abrir a tela pelo menu traz de volta a última busca feita na aba; **Nova busca** a esquece. As regras do endereço ficam em `frontend/src/utils/matriculaSearchParams.js`.

## Como a busca compara

A busca ignora acentos e maiúsculas. Rua e bairro são comparados por palavras, em qualquer ordem: cada palavra digitada precisa ser o início de uma palavra do nome, de modo que "Dr" não encontra "Rodrigues" e "basilicata jardim" encontra "JARDIM BASILICATA". Abreviações de títulos e de bairros equivalem à forma por extenso (Dr./Doutor, Prof./Professor, Eng./Engenheiro, Ver./Vereador, Sta./Santa, Jd./Jardim, Pq./Parque, Res./Residencial, Vl./Vila e outras), "de", "da", "do", "das" e "dos" são ignorados e números no nome valem inteiros, com zeros à esquerda ignorados: "Rua 6" encontra "Rua 06", mas não "Rua 60". Números de 1 a 39 por extenso equivalem aos algarismos: "7 de Setembro", "07 de Setembro" e "Sete de Setembro" são a mesma rua. Letras soltas, como em "Rua S" ou "D'Água", não são tratadas como abreviações. O tipo do logradouro (Rua, Avenida, Travessa, Alameda, Rodovia, Estrada, Praça, Via, Viela, Servidão, Caminho, Passagem, Largo, Beco, e abreviações como R., Av. e Estr.) não restringe a busca, a não ser em um nome escolhido na lista. Lote, quadra e matrícula usam igualdade após normalização de pontuação e zeros iniciais. O indicador fiscal também aceita só o início, a partir de seis dígitos: o indicador do lote (1.135.1038.050.4) encontra as unidades (.01, .02), e o início de uma quadra fiscal (1.135.1038) lista os lotes dela; com menos dígitos, o indicador precisa ser completo. O número também encontra o valor dentro das variações da fonte: 120 encontra 120, 120-A e "118 e 120", e 1486 encontra 1.486. Um número com letra, como 120-A, exige essa forma. s/n ou "sem número" encontra os registros sem número, gravados na fonte como s/n, s/nº, 0 ou vazio. Todos os filtros são combinados. Vários registros compatíveis são exibidos para escolha, sem inferir que um endereço incompleto identifica uma matrícula única.

Cerca de 81% da base não tem número; muitos imóveis estão registrados apenas por quadra e lote. Quando o número não é encontrado, a tela mostra até seis números cadastrados mais próximos e a busca sem o número. Se a rua tem poucas quadras, marca com contorno tracejado os lotes em que o número **deve** ficar: os que estão entre dois vizinhos do mesmo lado, pares ou ímpares, com um número menor e outro maior. É uma estimativa. Conferida com os 17.921 números que a base tem nos 90 maiores bairros, escondidos um a um, ela aparece em 46% dos casos e acerta 96,9% das vezes em que aparece. Vizinhos com mais de 20 números de diferença por lote são ignorados, porque quase sempre um deles está errado na base.

Com uma cidade selecionada, a tela informa quantos registros a mesma busca encontra nas outras cidades; o aviso vem antes dos achados quando não há nada na cidade ou quando outra tem mais que o triplo. Os registros sem cidade informada na fonte (cerca de 480) só aparecem buscando em todas as cidades.

Matrículas preenchidas com zero são apresentadas como não informadas. Campos ausentes não são completados por inferência. A base contém registros de outros municípios, nomes antigos e endereços sem número. A linha original da planilha fica no fim da ficha. A importação não interpreta textos da planilha como instruções.

## Base e atualização

As sugestões de rua e bairro seguem as mesmas regras de palavras e abreviações da busca. Cada rua aparece uma vez, com a grafia mais frequente na base; grafias diferentes da mesma rua e do mesmo tipo são reunidas, e tipos diferentes (Rua 06 e Avenida 06) continuam separados. As regras ficam em `frontend/src/utils/matriculaStreets.js`, usado pela API, por esta tela e pelo campo de rua de Engenharias e Captação. Os nomes, com o total de registros de cada bairro, vêm nos metadados autenticados ao abrir a tela; a leitura do texto acontece no navegador e não gera chamadas à API. Sem os metadados, ainda dá para buscar.

A tela usa `GET /api/matriculas/planta`. `GET /api/matriculas`, em páginas de 24 registros, continua valendo para quem estiver com a versão anterior aberta e para a conferência de endereço da Captação, que usa a mesma busca dentro da API.

A primeira importação contém 171.239 linhas de dados de `matriculas_urbanas_sumare.xlsx`, primeira aba, mantendo as dez colunas originais. A base compactada fica em `api/data/matriculas.json.gz`, sem ser enviada integralmente ao navegador. O índice é carregado uma vez por processo, sob demanda. Não há migração do banco transacional nem consulta automática ao cartório.

O formato interno v2 armazena os valores distintos de cada coluna em dicionários e as referências de cada linha em inteiros de 32 bits little-endian, codificados em base64 no JSON. O servidor normaliza cada valor distinto uma vez, calcula a ordem dos registros ao carregar o índice e materializa somente os registros da página solicitada. As linhas encontradas em cada busca ficam em buffers de inteiros alocados uma vez e reaproveitados, já que a busca é síncrona. Isso evita manter cópias dos endereços e um texto completo de busca para cada linha. A conversão preserva valores, ordem, linhas de origem e metadados da importação.

Para substituir a base, execute na raiz com Node disponível:

```powershell
node scripts/import-matriculas.mjs "C:/caminho/matriculas_urbanas_sumare.xlsx"
node --test scripts/verify-matriculas.mjs
```

O importador valida o formato e armazena nome da fonte, aba, horário de importação e SHA-256. Para uma nova base, atualize os testes de contagem e dos exemplos reais conforme os dados novos. Inclua o arquivo compactado na entrega e reinicie/republique o backend para reconstruir o índice. A configuração Vercel inclui explicitamente esse arquivo nas funções.

## Validação

`node --test scripts/verify-matriculas.mjs` verifica normalização, abreviações, números por extenso, nomes entre aspas, a planta, busca de rua e bairro por palavras, catálogo de ruas, filtros exatos, variações do número, registros sem número, números próximos, resultados em outras cidades, início do indicador fiscal, busca no endereço da página, ordenação, dados ausentes, múltiplos resultados, paginação, registros reais e proteção das rotas com middleware de autenticação. O teste HTTP usa uma sessão simulada, sem acessar usuários ou banco de produção.

Em `frontend`, `npm run test:matriculas` verifica a leitura do campo, os lados da quadra, a estimativa do número e a página inteira em um navegador simulado, com a busca de verdade sobre registros inventados.

`npm run test:matriculas:memory` carrega a base real e executa 141 consultas em um processo isolado com heap limitado a 128 MiB, incluindo pesquisas amplas e uma entrada de tamanho máximo. O teste também exige RSS amostrado inferior a 320 MiB. Esse limite verifica o buscador isoladamente; o consumo total da API depende dos demais módulos e das requisições simultâneas.

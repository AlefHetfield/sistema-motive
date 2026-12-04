# Buscador de matrículas

A ferramenta está em `/matriculas`, no grupo Documentos do menu, para todos os perfis autenticados. A API usa o mesmo middleware de sessão do sistema.

## Uso

Digite rua, número ou bairro. Os filtros adicionais permitem combinar lote, quadra, matrícula, indicador fiscal e palavras presentes em qualquer campo. A cidade inicial é Sumaré; selecione outra cidade ou todas para ampliar a busca. Clique em **Buscar** ou pressione **Enter** para consultar, em páginas de 24 registros. Digitar, selecionar uma sugestão ou alterar filtros não dispara consultas. Os resultados anteriores permanecem visíveis até enviar a nova busca, com um aviso quando os filtros foram alterados. A paginação e a repetição de uma consulta com erro usam os filtros da última busca enviada. Limpar cancela uma busca em andamento e retorna à tela inicial.

A busca ignora acentos e maiúsculas. Rua e bairro são comparados por palavras, em qualquer ordem: cada palavra digitada precisa ser o início de uma palavra do nome, de modo que "Dr" não encontra "Rodrigues" e "basilicata jardim" encontra "JARDIM BASILICATA". Abreviações de títulos e de bairros equivalem à forma por extenso (Dr./Doutor, Prof./Professor, Eng./Engenheiro, Ver./Vereador, Sta./Santa, Jd./Jardim, Pq./Parque, Res./Residencial, Vl./Vila e outras), "de", "da", "do", "das" e "dos" são ignorados e números no nome valem inteiros, com zeros à esquerda ignorados: "Rua 6" encontra "Rua 06", mas não "Rua 60". Letras soltas, como em "Rua S" ou "D'Água", não são tratadas como abreviações. O tipo do logradouro (Rua, Avenida, Travessa, Alameda, Rodovia, Estrada, Praça, Via, Viela, Servidão, Caminho, Passagem, Largo, Beco, e abreviações como R., Av. e Estr.) não restringe a busca, mas o tipo digitado vem primeiro: "Avenida 6" mostra a Avenida 06 antes da Rua 06. Lote, quadra e matrícula usam igualdade após normalização de pontuação e zeros iniciais. O indicador fiscal também aceita só o início, a partir de seis dígitos: o indicador do lote (1.135.1038.050.4) encontra as unidades (.01, .02), e o início de uma quadra fiscal (1.135.1038) lista os lotes dela; com menos dígitos, o indicador precisa ser completo. O número também encontra o valor dentro das variações da fonte: 120 encontra 120, 120-A e "118 e 120", e 1486 encontra 1.486. Um número com letra, como 120-A, exige essa forma. s/n ou "sem número" encontra os registros sem número, gravados na fonte como s/n, s/nº, 0 ou vazio. Os valores exibidos e copiados preservam os identificadores da fonte. Todos os filtros são combinados. Vários registros compatíveis são exibidos para escolha, sem inferir que um endereço incompleto identifica uma matrícula única.

Cerca de 81% da base não tem número; muitos imóveis estão registrados apenas por quadra e lote. Com rua ou bairro preenchidos, quando o número não é encontrado, a tela informa quantos registros os demais filtros encontram e quantos estão sem número, e mostra até seis números cadastrados mais próximos. Os atalhos refazem a busca com os mesmos filtros, alterando só o número: ver os sem número, ver todos ou buscar um número próximo. Quando há resultados, um aviso indica se os mesmos filtros também têm registros sem número.

Com uma cidade selecionada, a tela informa quantos registros a mesma busca encontra nas outras cidades, com todos os demais filtros aplicados. Sem resultado na cidade, um quadro mostra as cidades com resultados; com resultados, uma linha indica o que há fora dela. Cada cidade é um atalho que refaz a busca nela, e "Buscar em todas as cidades" remove o filtro. Os registros sem cidade informada na fonte (cerca de 480) só aparecem buscando em todas as cidades e são contados à parte.

Os resultados seguem a ordem rua, cidade, número, quadra e lote. Ruas com o nome igual ao digitado vêm primeiro (com o mesmo tipo e depois com outro tipo), depois as que começam pelo texto e por fim as que apenas o contêm. Variações de grafia da mesma rua, como "Rua Dr. Paulo" e "R. Doutor Paulo", ficam juntas, e os registros sem número aparecem no fim de cada rua, ordenados por quadra e lote. No computador, os resultados aparecem em lista compacta, com os dados do registro expansíveis em cada linha; no celular, em cartões.

Matrículas preenchidas com zero são apresentadas como não informadas. Campos ausentes não são completados por inferência. A base contém registros de outros municípios, nomes antigos e endereços sem número. A linha original fica disponível nos detalhes de cada resultado. A importação não interpreta textos da planilha como instruções.

## Base e atualização

O campo de rua sugere até oito nomes a partir de dois caracteres, respeitando a cidade selecionada. As sugestões seguem as mesmas regras de palavras e abreviações da busca e priorizam o nome igual ao digitado e depois o início do nome. Cada rua aparece uma vez, com a grafia mais frequente na base; grafias diferentes da mesma rua e do mesmo tipo são reunidas, e tipos diferentes (Rua 06 e Avenida 06) continuam separados. As regras ficam em `frontend/src/utils/matriculaStreets.js`, usado tanto pela API quanto pela tela. O catálogo de nomes e cidades vem nos metadados autenticados ao abrir a tela; a digitação é filtrada no navegador e não gera chamadas adicionais à API. Clique em uma opção ou use as setas e Enter para preencher. Após a seleção, Buscar ou um novo Enter envia a consulta. Escape fecha a lista. A entrada livre continua disponível mesmo sem sugestões ou se os metadados não carregarem.

A primeira importação contém 171.239 linhas de dados de `matriculas_urbanas_sumare.xlsx`, primeira aba, mantendo as dez colunas originais. A base compactada fica em `api/data/matriculas.json.gz`, sem ser enviada integralmente ao navegador. O índice é carregado uma vez por processo, sob demanda. Não há migração do banco transacional nem consulta automática ao cartório.

O formato interno v2 armazena os valores distintos de cada coluna em dicionários e as referências de cada linha em inteiros de 32 bits little-endian, codificados em base64 no JSON. O servidor normaliza cada valor distinto uma vez, calcula a ordem dos registros ao carregar o índice e materializa somente os registros da página solicitada. As linhas encontradas em cada busca ficam em buffers de inteiros alocados uma vez e reaproveitados, já que a busca é síncrona. Isso evita manter cópias dos endereços e um texto completo de busca para cada linha. A conversão preserva valores, ordem, linhas de origem e metadados da importação.

Para substituir a base, execute na raiz com Node disponível:

```powershell
node scripts/import-matriculas.mjs "C:/caminho/matriculas_urbanas_sumare.xlsx"
node --test scripts/verify-matriculas.mjs
```

O importador valida o formato e armazena nome da fonte, aba, horário de importação e SHA-256. Para uma nova base, atualize os testes de contagem e dos exemplos reais conforme os dados novos. Inclua o arquivo compactado na entrega e reinicie/republique o backend para reconstruir o índice. A configuração Vercel inclui explicitamente esse arquivo nas funções.

## Validação

`node --test scripts/verify-matriculas.mjs` verifica normalização, abreviações, busca de rua e bairro por palavras, catálogo de ruas, filtros exatos, variações do número, registros sem número, números próximos, resultados em outras cidades, início do indicador fiscal, ordenação, dados ausentes, múltiplos resultados, paginação, registros reais e proteção das rotas com middleware de autenticação. O teste HTTP usa uma sessão simulada, sem acessar usuários ou banco de produção.

`npm run test:matriculas:memory` carrega a base real e executa 141 consultas em um processo isolado com heap limitado a 128 MiB, incluindo pesquisas amplas e uma entrada de tamanho máximo. O teste também exige RSS amostrado inferior a 320 MiB. Esse limite verifica o buscador isoladamente; o consumo total da API depende dos demais módulos e das requisições simultâneas.

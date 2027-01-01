# Recibos: página nova

## Ideia

Um talão de recibos. À esquerda o canhoto, onde a pessoa preenche; à direita, na mesma folha e separado por um picote, o
recibo, que se escreve sozinho com as mesmas palavras do PDF. O que falta aparece no lugar exato, em laranja e com o nome do
dado. Ao gerar o PDF, o recibo se destaca do canhoto; mexer em qualquer dado junta os dois de novo.

Ideia aprovada em 01/01/2027: campos de um lado, o recibo do outro, o que falta em laranja, PDF igual. Nada vai para
produção sem outro ok.

## Abordagens

1. **Escrever direto no recibo.** Bonito no computador; no celular os campos ficam pequenos demais para o dedo.
2. **Réplica do A4 em escala.** Idêntica ao PDF, mas ilegível em uma tela de 390 px.
3. **Canhoto e recibo (escolhida).** Os campos têm tamanho de campo, e o recibo se ajusta à largura da tela.

## Decisões

- **Mês na faixa do topo**, um toque por mês, com o ano ao lado. Começa em maio de 2025, quando passou a valer a tabela de
  IR de 2025 que o sistema tem, e vai até dezembro do ano atual.
- **Empresa pelo CNPJ.** Com o CNPJ completo e certo, a busca começa sozinha. O que veio dela fica resumido; "Corrigir"
  abre os campos. Sem resposta, os campos abrem para preencher à mão. CNPJ com letras (desde julho de 2026) é aceito.
- **Valor.** O bruto, as sugestões de antes e uma barra com líquido, INSS e IR. Quem está em um salário mínimo (ou no teto do
  INSS) continua nele ao trocar para um mês de outro ano.
- **O que impede de gerar:** CNPJ, nome da empresa, sócio, função e valor. Endereço, cidade e CEP aparecem como opcionais,
  como antes. O que falta só é cobrado nos campos depois de tentar gerar.
- **Fica guardado neste navegador**, por usuário: no mês seguinte a empresa e o sócio já estão lá, e o mês é o atual. "Começar
  outro" limpa e tem volta por 10 segundos.
- As peças que já existem em Contratos (campos, trecho clicável, "próximo dado") são as mesmas.

## Salário mínimo de 2027

R$ 1.743,00 desde 01/01/2027 (Decreto nº 13.219, de 23/12/2026). O teto do INSS e a tabela do IR de 2027 ainda não foram
publicados: seguem os de 2026, e a página avisa.

## O que não muda

O PDF (textos, posições e nome do arquivo), a busca de CNPJ na API, as permissões e o endereço da
página (`/receipt-generator`).

## A conta, corrigida com o ok da pessoa (01/01/2027)

- **Redução do IR sobre o bruto.** Era calculada sobre o valor já sem o INSS, e o imposto saía menor em brutos de
  R$ 5.000,01 a cerca de R$ 8.258,00 (até R$ 235,53 a menos). Agora segue os exemplos do Comunica 566295, do Ministério da
  Gestão, e o da Receita, que estão nos testes: R$ 6.000,00 paga R$ 380,02, não R$ 292,14.
- **Desconto simplificado (R$ 607,20)** no lugar do INSS quando é maior, como nos mesmos exemplos e no art. 4º, § 2º, da Lei
  9.250/1995. Muda o imposto só até R$ 5.520,00 de bruto; abaixo de R$ 5.000,00 o IR continua zero, e em alguns valores a
  alíquota impressa em "Referências" fica menor.
- **Centavos.** INSS e IR são arredondados antes de somar: o total impresso é sempre a soma das linhas impressas.
- **2025 fica como estava**, sem o desconto simplificado (fora o centavo), para a segunda via sair igual à emitida.

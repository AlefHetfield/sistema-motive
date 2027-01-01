# Recibos: plano da página nova

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** trocar a página de Recibos por um talão: canhoto com os campos, recibo que se escreve ao lado, PDF igual ao de antes.

**Architecture:** as regras e os textos do recibo ficam em um módulo puro, usado pela folha da tela e pelo PDF. Um hook guarda
os dados, o rascunho e a busca do CNPJ. Os campos, o trecho clicável e o contexto de "o que falta" vêm de Contratos.

**Tech Stack:** React 19, Tailwind 3, jsPDF, `node --test` com jsdom e esbuild.

**Spec:** `docs/superpowers/specs/2027-01-01-recibos-nova-pagina-design.md`

## Global Constraints

- PDF: mesmos textos, posições e nome de arquivo (`recibo_prolabore_<primeiro nome>_<Mês>-<ano>.pdf`).
- Conta do INSS e do IR sem mudança; só entra o salário mínimo de 2027, R$ 1.743,00.
- Azul para a ação, laranja só para o que falta. Sem `uppercase`, degradê, `font-bold` ou `<select>` nativo (`test:palette`).
- Textos da tela em português; nenhum dado de pessoa real nos testes.

## Review Focus

1. Resposta atrasada de um CNPJ que a pessoa já trocou: não pode preencher a empresa errada (Tarefa 3).
2. Valor tão baixo que o INSS mínimo passa do bruto: não gera recibo com líquido negativo (Tarefa 1).
3. Voltar no mês seguinte: mês atual, e quem estava em um salário mínimo continua em um salário mínimo (Tarefa 1).
4. Rascunho estragado ou navegador que recusa guardar: a página abre em branco, sem erro (Tarefas 1 e 3).
5. O PDF falhar: aviso, e nada do que foi digitado se perde (Tarefa 3).

### Tarefa 1: regras do recibo

**Files:** Create `frontend/src/utils/cnpj.js`, `frontend/src/utils/receipt.js`; Modify `frontend/src/utils/taxCalculations.js`; Test `frontend/scripts/verify-receipt-rules.mjs`

**Interfaces — Produces:**
- `maskCnpj(text): string`, `validCnpj(text): boolean` (aceita letras nas 12 primeiras posições; dígitos pelo código do caractere menos 48)
- `FIRST_MONTH = '2025-05'`, `monthLabel('2027-01') → 'Janeiro/2027'`, `monthName('2027-01') → 'Janeiro de 2027'`
- `emptyReceipt(month) → { cnpj, empresa, endereco, cidade, cep, socio, funcao: 'Sócio Administrador', bruto, mes }`, com `bruto` de um salário mínimo
- `receiptAmounts(receipt) → { bruto, inss: { valor, aliquotaEfetiva }, ir: { valor, aliquota }, descontos, liquido, salarioMinimo, tetoInss, salarios: '1,0', tabelaAno }`
- `moveMonth(receipt, month) → receipt`, `receiptProblems(receipt) → [{ field, label, message, missing }]`
- `receiptRows(amounts) → [{ code, label, reference, earning, discount }]`, `receiptText(receipt, amounts) → string`
- `receiptFileName(receipt)`, `hasReceiptContent(receipt)`, `restoreReceipt(draft, month) → receipt | null`

- [ ] Testes: valores de 2025, 2026 e 2027; CNPJ numérico e com letras; troca de mês; o que falta e a ordem; líquido negativo; rascunho do mês passado e rascunho estragado
- [ ] Rodar e ver falhar; implementar; rodar e ver passar; commit

### Tarefa 2: PDF

**Files:** Create `frontend/src/utils/receiptPdf.js`; Test `frontend/scripts/verify-receipt-pdf.mjs`

**Interfaces — Consumes:** Tarefa 1. **Produces:** `drawReceipt(doc, receipt): void`, `saveReceiptPdf(receipt): string` (nome do arquivo)

- [ ] Teste: as chamadas ao jsPDF de um recibo, na ordem e com as posições do código antigo
- [ ] Implementar; comparar com o código antigo (`git show main:…/ReceiptGenerator.jsx`) em centenas de recibos sorteados, fora do repositório; commit

### Tarefa 3: página

**Files:** Create `frontend/src/hooks/useSavedDraft.js`, `frontend/src/hooks/useReceipt.js`, `frontend/src/components/contracts/Slot.jsx`, `frontend/src/components/receipts/{MonthStrip,Stub,ReceiptPaper,ReceiptBar}.jsx`, `receipts.css`; Modify `frontend/src/hooks/useContractDraft.js`, `frontend/src/components/contracts/Paper.jsx`, `frontend/src/utils/navigation.js`, `frontend/src/index.css`; Rewrite `frontend/src/pages/ReceiptGenerator.jsx`; Delete `ReceiptPreview.jsx`, `AnimatedNumber.jsx`; Test `frontend/scripts/receipts-page-fixture.mjs`, `verify-receipts-ui.mjs`

**Interfaces — Produces:** `useSavedDraft(key, draft): boolean` (true quando o navegador recusou);
`useReceipt({ userId }) → { receipt, company: { state, message }, done, change(values), setCnpj(text), lookup(), setMonth(month), startOver(), finish() }`, com `state` em `idle | loading | found | failed`

- [ ] Testes de tela: vazio; CNPJ completo busca sozinho; resposta atrasada; falha abre os campos à mão; clicar no trecho leva ao campo; gerar com falta cobra e leva ao primeiro; gerar completo destaca o recibo e mexer junta de novo; erro no PDF; rascunho; começar outro e desfazer
- [ ] Rodar e ver falhar; implementar; rodar e ver passar; commit

### Tarefa 4: conferência

- [ ] Script `test:receipts` no `package.json`; `npm run lint`, `test:palette`, `test:navigation`, `test:theme`, `test:forms-navigation`, `build`
- [ ] Fotos em 1440, 1024 e 390 px, claro e escuro; PDF gerado no navegador e aberto
- [ ] Corrigir o que aparecer; commit. Sem push: publicar depende do ok

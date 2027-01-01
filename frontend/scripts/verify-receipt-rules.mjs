// Regras do recibo de pró-labore: valores por ano, CNPJ, o que falta, troca de mês e rascunho. Tudo inventado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskCnpj, validCnpj } from '../src/utils/cnpj.js';
import { calcularIR, formatarMoeda } from '../src/utils/taxCalculations.js';
import { emptyReceipt, hasReceiptContent, monthLabel, monthName, moveMonth, receiptAmounts, receiptFileName, receiptProblems, receiptRows, receiptText, restoreReceipt } from '../src/utils/receipt.js';

const full = (more = {}) => ({ ...emptyReceipt('2026-12'), cnpj: '11.222.333/0001-81', empresa: 'EMPRESA DE TESTE LTDA', endereco: 'Rua Um, 10 - Centro', cidade: 'Sumaré / SP', cep: '13170-000', socio: 'Sócio de Teste', ...more });
const cents = value => Math.round(value * 100) / 100;

test('cada mês usa o salário mínimo do ano dele; em 2027, teto e IR ainda são os de 2026', () => {
  const at = mes => receiptAmounts(emptyReceipt(mes));
  assert.deepEqual(['2025-12', '2026-12', '2027-01'].map(mes => at(mes).salarioMinimo), [1518, 1621, 1743]);
  assert.deepEqual(['2025-12', '2026-12', '2027-01'].map(mes => at(mes).tetoInss), [8157.41, 8475.55, 8475.55]);
  assert.deepEqual(['2025-12', '2026-12', '2027-01'].map(mes => at(mes).tabelaAno), [2025, 2026, 2026]);
  const january = at('2027-01');
  assert.deepEqual([january.bruto, cents(january.inss.valor), january.ir.valor, cents(january.liquido), january.salarios], [1743, 191.73, 0, 1551.27, '1,0']);
});

const account = receipt => { const { inss, ir, descontos, liquido } = receiptAmounts(receipt); return [inss.valor, ir.valor, descontos, liquido]; };

// Os exemplos do Comunica 566295 (Ministério da Gestão, 16/12/2025): bruto, previdência e o imposto final.
test('IR desde 2026: os exemplos oficiais da Lei 15.270', () => {
  for (const [bruto, previdencia, imposto] of [[4000, 373.41, 0], [5000, 509.6, 0], [5000.01, 509.6, 0], [5250, 544.6, 89.53], [7350, 838.6, 881.91], [7350.01, 838.6, 881.91], [6482.38, 623.18, 587.03]]) {
    assert.equal(calcularIR(bruto, previdencia, 2026).valor, imposto, `bruto de ${bruto}`);
  }
  // O da Receita, só com o desconto simplificado.
  assert.equal(calcularIR(6000, 0, 2026).valor, 394.54);
});

test('a conta inteira: a redução do IR é sobre o bruto e acaba em R$ 7.350,00', () => {
  assert.deepEqual(account(full({ bruto: 5000 })), [550, 0, 550, 4450]);
  assert.deepEqual(account(full({ bruto: 5400 })), [594, 149.65, 743.65, 4656.35]);
  assert.deepEqual(account(full({ bruto: 6000 })), [660, 380.02, 1040.02, 4959.98]);
  assert.deepEqual(account(full({ bruto: 8000 })), [880, 1049.27, 1929.27, 6070.73]);
  assert.deepEqual(account(full({ bruto: 8400 })), [924, 1147.17, 2071.17, 6328.83]);
});

test('2025 continua sem redução e sem desconto simplificado', () => {
  assert.deepEqual(account(full({ mes: '2025-12', bruto: 3000 })), [330, 18.09, 348.09, 2651.91]);
  assert.deepEqual(account(full({ mes: '2025-12', bruto: 6000 })), [660, 559.77, 1219.77, 4780.23]);
});

test('o total impresso é sempre a soma das linhas impressas, em centavos', () => {
  assert.deepEqual(account(full({ bruto: 10000 })), [932.31, 1584.88, 2517.19, 7482.81]);
  const printed = value => Number(formatarMoeda(value).replace(/\D/g, ''));
  for (const mes of ['2025-12', '2026-12', '2027-01']) for (let bruto = 200; bruto < 14000; bruto += 7.37) {
    const receipt = full({ mes, bruto: cents(bruto) });
    const [inss, ir, descontos, liquido] = account(receipt).map(printed);
    assert.deepEqual([inss + ir, printed(receipt.bruto) - descontos], [descontos, liquido], `${mes}, bruto de ${receipt.bruto}`);
  }
});

test('o nome do mês, no recibo e na tela', () => {
  assert.deepEqual([monthLabel('2027-01'), monthLabel('2026-03'), monthName('2026-12')], ['Janeiro/2027', 'Março/2026', 'Dezembro de 2026']);
});

test('trocar para outro ano mantém quem está em um salário mínimo ou no teto, e não mexe em outro valor', () => {
  assert.equal(moveMonth(emptyReceipt('2027-01'), '2026-12').bruto, 1621);
  assert.equal(moveMonth(full({ bruto: 8475.55 }), '2025-12').bruto, 8157.41);
  const moved = moveMonth(full({ bruto: 3000 }), '2027-01');
  assert.deepEqual([moved.bruto, moved.mes, moved.socio], [3000, '2027-01', 'Sócio de Teste']);
});

test('CNPJ: máscara, dígitos e o formato com letras', () => {
  assert.deepEqual(['11222333000181', '1122', '12abc34501de35', '11.222.333/0001-81 '].map(maskCnpj), ['11.222.333/0001-81', '11.22', '12.ABC.345/01DE-35', '11.222.333/0001-81']);
  assert.equal(maskCnpj('112223330001819999'), '11.222.333/0001-81', 'nada além de 14 caracteres');
  assert.deepEqual(['11.222.333/0001-81', '12.ABC.345/01DE-35'].map(validCnpj), [true, true]);
  assert.deepEqual(['11.222.333/0001-82', '00.000.000/0000-00', '11.222.333/0001', ''].map(validCnpj), [false, false, false, false]);
});

test('o que falta, na ordem do canhoto; endereço não impede', () => {
  assert.deepEqual(receiptProblems(emptyReceipt('2027-01')).map(item => item.field), ['cnpj', 'empresa', 'socio']);
  assert.deepEqual(receiptProblems(full({ endereco: '', cidade: '', cep: '' })), []);
  const [cnpj] = receiptProblems(full({ cnpj: '11.222.333/0001-82' }));
  assert.deepEqual([cnpj.field, cnpj.missing], ['cnpj', false]);
  assert.deepEqual(receiptProblems(full({ funcao: '  ', bruto: 0 })).map(item => [item.field, item.missing]), [['funcao', true], ['bruto', true]]);
});

test('valor menor que o INSS mínimo não vira recibo com líquido negativo', () => {
  const [problem] = receiptProblems(full({ bruto: 100 }));
  assert.deepEqual([problem.field, problem.missing], ['bruto', false]);
  assert.match(problem.message, /INSS mínimo \(R\$ 178,31\)/);
  assert.deepEqual(receiptProblems(full({ bruto: 178.32 })), []);
});

test('linhas e texto do recibo', () => {
  const receipt = full({ bruto: 8400 });
  const amounts = receiptAmounts(receipt);
  assert.deepEqual(receiptRows(amounts).map(row => [row.code, row.label, row.reference, row.earning, row.discount]), [
    ['35', 'Honorário pro-labore', '', '8.400,00', ''],
    ['91006', 'INSS pro-labore', '11,00%', '', '924,00'],
    ['91506', 'IR pro-labore', '27,50%', '', '1.147,17'],
  ]);
  assert.equal(receiptText(receipt, amounts), 'Recebi de EMPRESA DE TESTE LTDA a importância de R$ 6.328,83, referente ao meu PRO LABORE de Dezembro/2026, com os descontos exigidos em Lei. Declaro, outrossim, que meu salário base para fins de desconto das contribuições ao INSS é equivalente a 5,2 salário(s) mínimo(s).\nSalário mínimo vigente: R$ 1.621,00');
  assert.equal(receiptFileName(receipt), 'recibo_prolabore_Sócio_Dezembro-2026.pdf');
});

test('rascunho: no mesmo mês volta como estava; no seguinte, já no mês novo', () => {
  const draft = { version: 1, savedAt: new Date(2026, 11, 20, 12).toISOString(), receipt: full({ mes: '2026-11', bruto: 1621 }) };
  assert.deepEqual(restoreReceipt(draft, '2026-12'), draft.receipt);
  const next = restoreReceipt(draft, '2027-01');
  assert.deepEqual([next.mes, next.bruto, next.empresa], ['2027-01', 1743, 'EMPRESA DE TESTE LTDA']);
});

test('rascunho estragado é ignorado', () => {
  const savedAt = new Date(2026, 11, 20).toISOString();
  for (const draft of [null, 7, {}, { version: 2, savedAt, receipt: full() }, { version: 1, savedAt, receipt: null }, { version: 1, savedAt, receipt: full({ bruto: '1621' }) }, { version: 1, savedAt, receipt: full({ socio: null }) }, { version: 1, savedAt, receipt: full({ mes: '2026-13' }) }, { version: 1, savedAt: 'x', receipt: full() }]) {
    assert.equal(restoreReceipt(draft, '2026-12'), null, JSON.stringify(draft));
  }
});

test('em branco não há o que guardar', () => {
  assert.equal(hasReceiptContent(emptyReceipt('2027-01')), false);
  assert.equal(hasReceiptContent(moveMonth(emptyReceipt('2027-01'), '2026-12')), false);
  for (const more of [{ cnpj: '11' }, { socio: 'A' }, { bruto: 2000 }, { funcao: 'Diretor' }]) assert.equal(hasReceiptContent({ ...emptyReceipt('2027-01'), ...more }), true);
});

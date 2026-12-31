import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateHousingSimulation, estimateLastInstallment } from '../src/utils/housingSimulator.js';
import { applyChange, financedField, informedEntry, INITIAL_FORM, maskDate, missingText, moneyField, parseCurrency, readinessOf, restoreForm, simulate, yearsText } from '../src/utils/simulatorForm.js';
import { compareLines, lineIdOf, lowestEntry, waysToFinanceMore } from '../src/utils/simulatorLines.js';
import { installmentSchedule, monthAfter, scheduleByYear, scheduleTotals } from '../src/utils/simulatorSchedule.js';
import { buildShareSummary, diagnose } from '../src/utils/simulatorSummary.js';

// Os números destes testes são do SBPE no SAC; a tela começa no Minha Casa, Minha Vida e no PRICE.
const client = { ...INITIAL_FORM, modality: 'SBPE', system: 'SAC', birthDate: '20/05/1990', income: '8.000,00', propertyValue: '350.000,00' };
const inSumare = { uf: 'SP', municipality: 'Sumaré' };
const byId = (form, enabled) => Object.fromEntries(compareLines(form, enabled).map(line => [line.id, line]));
const near = (actual, expected, tolerance = .05) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} perto de ${expected}`);

test('a tela usa o cálculo de sempre', () => {
  assert.deepEqual(simulate(client), calculateHousingSimulation({ ...client, birthDate: '1990-05-20', income: 8000, propertyValue: 350000, downPayment: 0, targetInstallment: 0 }));
});

test('a simulação começa no Minha Casa, Minha Vida e no PRICE, e as linhas vêm na ordem pedida', () => {
  assert.deepEqual([lineIdOf(INITIAL_FORM), INITIAL_FORM.system], ['MCMV', 'PRICE']);
  assert.deepEqual(compareLines(INITIAL_FORM, true).map(line => line.id), ['MCMV', 'SBPE', 'PROCOTISTA', 'BRADESCO']);
  const saved = restoreForm({ modality: 'PROCOTISTA', system: 'SAC' }, false);
  assert.deepEqual([saved.modality, saved.system], ['PROCOTISTA', 'SAC'], 'A simulação salva mantém a linha e o sistema dela');
});

test('entrada e valor financiado: o último preenchido manda e o outro é o resto do imóvel', () => {
  const byFinancing = applyChange(client, { financedAmount: '200.000,00' });
  assert.deepEqual([byFinancing.downPayment, financedField(byFinancing), informedEntry(byFinancing)], ['150.000,00', '200.000,00', 150000]);
  assert.deepEqual(simulate(byFinancing), simulate({ ...client, downPayment: '150.000,00' }), 'É a mesma conta da entrada');
  const dearer = applyChange(byFinancing, { propertyValue: '400.000,00' });
  assert.deepEqual([dearer.downPayment, dearer.financedAmount], ['200.000,00', '200.000,00'], 'Muda o imóvel, fica o financiamento');

  const byEntry = applyChange(dearer, { downPayment: '120.000,50' });
  assert.deepEqual([byEntry.financedAmount, financedField(byEntry), informedEntry(byEntry)], ['', '279.999,50', 120000.5]);
  assert.equal(financedField(applyChange(byEntry, { propertyValue: '300.000,00' })), '179.999,50', 'Muda o imóvel, fica a entrada');
  assert.deepEqual([applyChange(byEntry, { system: 'PRICE' }).downPayment, applyChange(byFinancing, { term: '240' }).financedAmount], ['120.000,50', '200.000,00']);

  for (const emptied of [applyChange(byFinancing, { financedAmount: '' }), applyChange(byFinancing, { downPayment: '' }), applyChange(byEntry, { downPayment: '' }), applyChange(byFinancing, { financedAmount: '0,00' })]) {
    assert.deepEqual([emptied.downPayment, informedEntry(emptied)], ['', null], 'Sem nenhum dos dois, vale a menor entrada');
  }
  assert.equal(financedField(applyChange(client, { downPayment: '350.000,00' })), '', 'A entrada paga tudo');
  assert.equal(financedField({ ...client, downPayment: '400.000,00' }), '');

  // O financiamento pode vir antes do valor do imóvel.
  const before = applyChange({ ...client, propertyValue: '' }, { financedAmount: '200.000,00' });
  assert.deepEqual(readinessOf(before).errors, {});
  assert.equal(readinessOf(before).blocking, 'propertyValue');
  assert.equal(applyChange(before, { propertyValue: '350.000,00' }).downPayment, '150.000,00');

  const tooMuch = readinessOf(applyChange(client, { financedAmount: '350.000,01' }));
  assert.deepEqual([tooMuch.ready, tooMuch.blocking, tooMuch.errors.financedAmount], [false, 'financedAmount', 'O valor financiado é maior que o do imóvel.']);
  const whole = applyChange({ ...client, income: '30.000,00' }, { financedAmount: '350.000,00' });
  assert.deepEqual([readinessOf(whole).ready, informedEntry(whole)], [true, 0]);
  assert.match(diagnose(simulate(whole), true).reasons[0], /limite de 80%/, 'Quem pede 100% precisa saber do limite');
});

test('campos: máscara da data, dinheiro e prazo por extenso', () => {
  assert.deepEqual(['2', '2005', '20051990', '20/05/19901'].map(maskDate), ['2', '20/05', '20/05/1990', '20/05/1990']);
  assert.deepEqual(['350.000,00', '350.000', '350000', 350000, '', null].map(parseCurrency), [350000, 350000, 350000, 350000, 0, 0]);
  assert.deepEqual(['0,00', '', '1.500,5'].map(moneyField), ['', '', '1.500,50']);
  assert.deepEqual([420, 167, 12, 1, 8].map(yearsText), ['35 anos', '13 anos e 11 meses', '1 ano', '1 mês', '8 meses']);
});

test('o que falta para calcular', () => {
  assert.deepEqual(readinessOf(INITIAL_FORM).missing.map(item => item.key), ['birthDate', 'income', 'propertyValue', 'municipality']);
  assert.equal(missingText(readinessOf(INITIAL_FORM).missing), 'Faltam 4 dados');
  assert.equal(missingText(readinessOf({ ...INITIAL_FORM, modality: 'SBPE' }).missing), 'Faltam 3 dados');
  assert.equal(readinessOf(client).ready, true);
  assert.equal(missingText(readinessOf({ ...client, income: '' }).missing), 'Falta a renda familiar');
  assert.equal(missingText(readinessOf({ ...client, propertyValue: '' }).missing), 'Falta o valor do imóvel');
  const wrongDate = readinessOf({ ...client, birthDate: '31/02/1990' });
  assert.equal(wrongDate.blocking, 'birthDate');
  assert.match(wrongDate.errors.birthDate, /não existe/);
  const tooMuch = readinessOf({ ...client, downPayment: '400.000,00' });
  assert.equal(tooMuch.blocking, 'downPayment');
  assert.equal(tooMuch.ready, false);
});

test('o município só é pedido quando o Minha Casa, Minha Vida ainda pode atender', () => {
  const mcmv = { ...client, modality: 'MCMV' };
  assert.equal(readinessOf(mcmv).blocking, 'municipality');
  assert.equal(readinessOf({ ...mcmv, ...inSumare }).ready, true);
  const rich = { ...mcmv, income: '20.000,00' };
  assert.equal(readinessOf(rich).ready, true);
  assert.deepEqual(diagnose(simulate(rich)).reasons, ['A renda ultrapassa o limite de R$ 13.000 do programa.']);
});

test('as linhas lado a lado, com o motivo de quem não atende', () => {
  assert.deepEqual(compareLines(INITIAL_FORM).map(line => [line.id, line.status]), [['MCMV', 'waiting'], ['SBPE', 'waiting'], ['PROCOTISTA', 'waiting']]);
  assert.equal(byId(client).MCMV.status, 'city');
  const lines = byId({ ...client, ...inSumare });
  assert.deepEqual(Object.values(lines).map(line => line.status), ['ok', 'ok', 'ok']);
  for (const [id, line] of Object.entries(lines)) assert.deepEqual(line.result, simulate({ ...client, ...inSumare, modality: id }), id);
  const blocked = byId({ ...client, income: '15.000,00', fgts3y: false });
  assert.deepEqual([blocked.SBPE.status, blocked.MCMV.reason, blocked.PROCOTISTA.reason], ['ok', 'Renda acima de R$ 13.000', 'Exige 3 anos de FGTS']);
  assert.equal(byId({ ...client, income: '12.500,00' }).PROCOTISTA.reason, 'No usado, renda de até R$ 12.000');
  assert.equal(byId({ ...client, propertyValue: '1.200.000,00' }).PROCOTISTA.reason, 'Imóvel acima de R$ 1.000.000');
  assert.deepEqual(Object.values(byId({ ...client, birthDate: '20/05/1940' })).map(line => line.reason), Array(3).fill('Idade acima do limite'));
});

test('a melhor linha: menor entrada e, no empate, menor parcela', () => {
  const lines = Object.values(byId({ ...client, ...inSumare }));
  const best = lines.find(line => line.best);
  assert.equal(best.best, 'Menor entrada');
  assert.equal(best.result.requiredEntry, Math.min(...lines.map(line => line.result.requiredEntry)));
  // Com metade de entrada e renda folgada, todas pedem a mesma entrada.
  const tie = Object.values(byId({ ...client, ...inSumare, income: '11.900,00', downPayment: '200.000,00' }));
  assert.deepEqual([...new Set(tie.map(line => line.result.requiredEntry))], [200000]);
  const cheapest = tie.find(line => line.best);
  assert.equal(cheapest.best, 'Menor parcela');
  assert.equal(cheapest.result.installment.total, Math.min(...tie.map(line => line.result.installment.total)));
  assert.ok(Object.values(byId({ ...client, income: '15.000,00' })).every(line => !line.best), 'Uma linha só não tem com quem comparar');
  assert.ok(Object.values(byId(client)).every(line => !line.best), 'Sem o município, a melhor pode ser justo a que falta calcular');
  assert.equal(byId({ ...client, income: '15.000,00', propertyCondition: 'Novo' }).PROCOTISTA.best, 'Menor parcela', 'Fora do Minha Casa, o município não faz falta');
});

test('o Bradesco só entra na comparação quando está ligado', () => {
  assert.equal(byId(client, true).BRADESCO.result.program, 'Bradesco SAC');
  assert.equal(byId(client, false).BRADESCO, undefined);
  assert.deepEqual([{ bank: 'BRADESCO', modality: 'MCMV' }, { bank: 'CAIXA', modality: 'MCMV' }, { bank: 'CAIXA', modality: 'OUTRA' }].map(lineIdOf), ['BRADESCO', 'MCMV', 'SBPE']);
});

test('entrada mínima e o que faria a entrada cair', () => {
  const wanted = { ...client, downPayment: '70.000,00', term: '240' };
  const result = simulate(wanted);
  assert.equal(lowestEntry(wanted), result.requiredEntry);
  assert.equal(lowestEntry({ ...wanted, downPayment: '300.000,00' }), result.requiredEntry, 'Não depende da entrada informada');
  const ways = Object.fromEntries(waysToFinanceMore(wanted, result).map(way => [way.id, way]));
  assert.equal(ways.income.result.requiredEntry, 70000);
  assert.equal(ways.income.income % 50, 0);
  assert.ok(simulate({ ...wanted, income: ways.income.income - 50 }).alerts.some(alert => alert.code === 'income'), 'Com 50 reais a menos ainda falta renda');
  assert.deepEqual(ways.term.change, { term: '' });
  assert.ok(ways.term.result.requiredEntry < result.requiredEntry);
  assert.deepEqual(waysToFinanceMore({ ...client, income: '30.000,00' }, simulate({ ...client, income: '30.000,00' })), [], 'Sem limite de renda não há o que sugerir');
  const mcmv = { ...client, ...inSumare, modality: 'MCMV', income: '12.900,00', propertyValue: '600.000,00', term: '120' };
  assert.ok(!waysToFinanceMore(mcmv, simulate(mcmv)).some(way => way.id === 'income'), 'Não sugere renda que tira o cliente do programa');
});

test('as parcelas mês a mês fecham com a primeira, a última e o valor financiado', () => {
  for (const form of [client, { ...client, system: 'PRICE' }, { ...client, ...inSumare, modality: 'MCMV' }, { ...client, bank: 'BRADESCO', system: 'PRICE' }]) {
    const result = simulate(form);
    const schedule = installmentSchedule(result);
    assert.equal(schedule.length, result.term);
    near(schedule[0].total, result.installment.total);
    near(schedule.at(-1).total, estimateLastInstallment(result));
    near(schedule.reduce((sum, row) => sum + row.amortization, 0), result.financed);
    near(schedule.at(-1).balance, 0);
    const totals = scheduleTotals(schedule);
    near(totals.total, result.financed + totals.interest + totals.insurance);
    const years = scheduleByYear(schedule);
    assert.equal(years.length, Math.ceil(result.term / 12));
    near(years.reduce((sum, year) => sum + year.interest, 0), totals.interest);
    assert.equal(years[1].first, schedule[12].total);
  }
  assert.deepEqual(installmentSchedule({ ...simulate(client), financed: 0 }), []);
  assert.deepEqual(installmentSchedule(null), []);
  const { mipRate: _omitted, ...old } = simulate(client);
  near(installmentSchedule(old).at(-1).total, estimateLastInstallment(old));
  assert.equal(monthAfter(new Date(2026, 0, 31), 1).getMonth(), 1);
});

test('diagnóstico: só o que muda a conversa com o cliente', () => {
  const free = { ...client, income: '30.000,00', downPayment: '100.000,00' };
  assert.deepEqual([diagnose(simulate(free), true).tone, diagnose(simulate(free), true).reasons.length], ['ok', 0]);
  const short = simulate({ ...client, downPayment: '70.000,00' });
  const diagnosis = diagnose(short, true);
  assert.equal(diagnosis.tone, 'adjusted');
  assert.equal(diagnosis.reasons.length, 1, 'O que falta de entrada já está no desenho');
  assert.match(diagnosis.reasons[0], /A renda limita o financiamento: a parcela pode ser de até R\$\s2\.400,00 \(30% da renda\)\./);
  const rich = { ...client, income: '30.000,00' };
  assert.deepEqual(diagnose(simulate(rich)), { tone: 'ok', reasons: [], notes: [] }, 'Sem entrada informada, valer a menor possível não é ajuste');
  assert.match(diagnose(simulate({ ...rich, downPayment: '10.000,00' }), true).reasons[0], /limite de 80%/);
  assert.deepEqual(diagnose(simulate({ ...rich, targetInstallment: '2.000,00' })).reasons, ['O financiamento foi reduzido para caber na parcela desejada.']);
  assert.match(diagnose(simulate({ ...client, ...inSumare, modality: 'MCMV' })).notes[0], /teto municipal/);
  assert.match(diagnose(simulate({ ...client, birthDate: '20/05/1965' })).notes[0], /pela idade: o contrato precisa terminar até os 80 anos e 6 meses/);
  for (const modality of ['SBPE', 'MCMV']) {
    const old = { ...client, modality, birthDate: '20/05/1940' };
    assert.equal(readinessOf(old).ready, true, 'Com a idade acima do limite, não adianta pedir o município');
    assert.deepEqual([diagnose(simulate(old)).tone, diagnose(simulate(old)).reasons], ['blocked', ['A idade não permite financiar: o contrato precisa terminar até os 80 anos e 6 meses.']]);
  }
});

test('a mensagem do WhatsApp continua a mesma', () => {
  const text = buildShareSummary(simulate({ ...client, ...inSumare, modality: 'MCMV' }), new Date(2026, 11, 31, 10, 5)).replace(/\u00a0/g, ' ');
  assert.match(text, /^🏠 \*SIMULAÇÃO HABITACIONAL\*\n\n🏦 \*Instituição:\* CAIXA\n📋 \*Produto:\* MCMV — Faixa 3\n📊 \*Sistema:\* SAC\n\n💰 \*RESUMO FINANCEIRO\*\n• Valor do imóvel: \*R\$ 350\.000,00\*/);
  assert.match(text, /• Prazo: \*420 meses\*\n• Taxa efetiva: \*[\d,]+% a\.a\.\*\n• Cota utilizada: \*[\d,]+%\*\n\n⚠️ _Valores estimados/);
  assert.match(text, /_Simulação gerada em 31\/12\/2026, 10:05\._$/);
});

test('simulação salva volta para os campos', () => {
  const saved = { bank: 'BRADESCO', modality: 'MCMV', birthDate: '20/05/1990', income: '8000', propertyValue: '350.000', downPayment: '150000', term: 360 };
  const off = restoreForm(saved, false);
  assert.deepEqual([off.bank, off.modality, off.income, off.propertyValue, off.term, off.relationship], ['CAIXA', 'SBPE', '8.000,00', '350.000,00', '360', 'b1']);
  assert.deepEqual([off.financedAmount, financedField(off)], ['', '200.000,00'], 'As salvas antes do campo mostram o financiamento pedido');
  const financed = applyChange(client, { financedAmount: '200.000,00' });
  assert.deepEqual(restoreForm(financed, false), financed);
  assert.equal(restoreForm(saved, true).bank, 'BRADESCO');
  assert.equal(restoreForm(null, false), INITIAL_FORM);
});

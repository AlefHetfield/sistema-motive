import assert from 'node:assert/strict';
import { MUNICIPAL_LIMITS } from '../src/data/municipalLimits.js';
import { calculateHousingSimulation, estimateLastInstallment, mcmvIncomeBand, programMaxTerm } from '../src/utils/housingSimulator.js';

const referenceDate = new Date(2026, 7, 22);
const campinas = MUNICIPAL_LIMITS.SP.find(([name]) => name === 'Campinas');

const scenarios = [
  {
    name: 'CAIXA SBPE SAC',
    input: { bank: 'CAIXA', modality: 'SBPE', birthDate: '1990-05-20', income: 8000, propertyValue: 350000, downPayment: 70000, term: 360, targetInstallment: 0, system: 'SAC', relationship: 'b1', propertyCondition: 'Usado', fgts3y: false, previousSubsidy: 'no', uf: '' },
    municipality: null,
    expected: { program: 'SBPE', financed: 195394.18, installment: 2370.50, term: 360, effectiveRate: 11.29, requiredEntry: 154605.82, quota: 55.83 },
  },
  {
    name: 'CAIXA MCMV Faixa 2',
    input: { bank: 'CAIXA', modality: 'MCMV', birthDate: '1992-11-10', income: 4500, propertyValue: 250000, downPayment: 50000, term: 360, targetInstallment: 0, system: 'SAC', relationship: 'none', propertyCondition: 'Usado', fgts3y: true, previousSubsidy: 'no', uf: 'SP' },
    municipality: { uf: 'SP', name: 'Campinas', limit: campinas[1] },
    expected: { program: 'Faixa 2', financed: 157453.63, installment: 1350, term: 360, effectiveRate: 6.6972, requiredEntry: 92546.37, quota: 62.98 },
  },
  {
    // 400.000/420 + 400.000 × 8,66%/12 + MIP 0,0144% + DFI 0,0071% de 500.000 + R$ 25.
    name: 'CAIXA Pró-Cotista novo SAC',
    input: { bank: 'CAIXA', modality: 'PROCOTISTA', birthDate: '1990-05-20', income: 20000, propertyValue: 500000, downPayment: 0, term: 420, targetInstallment: 0, system: 'SAC', relationship: 'none', propertyCondition: 'Novo', fgts3y: true, previousSubsidy: 'no', uf: '' },
    municipality: null,
    expected: { program: 'Pró-Cotista', financed: 400000, installment: 3957.15, term: 420, effectiveRate: 9.0121, requiredEntry: 100000, quota: 80 },
  },
  {
    name: 'Bradesco PRICE',
    input: { bank: 'BRADESCO', birthDate: '1985-02-15', income: 12000, propertyValue: 500000, downPayment: 100000, term: 360, targetInstallment: 0, system: 'PRICE', propertyCondition: 'Usado' },
    municipality: null,
    expected: { program: 'Bradesco PRICE', financed: 177684.40, installment: 1800, term: 360, effectiveRate: 11.7, requiredEntry: 322315.60, quota: 35.54 },
  },
];

const closeTo = (actual, expected, message, tolerance = .01) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: esperado ${expected}, recebido ${actual}`);
};

for (const scenario of scenarios) {
  const result = calculateHousingSimulation(scenario.input, scenario.municipality, referenceDate);
  assert.equal(result.program, scenario.expected.program, `${scenario.name}: enquadramento`);
  assert.equal(result.term, scenario.expected.term, `${scenario.name}: prazo`);
  closeTo(result.financed, scenario.expected.financed, `${scenario.name}: financiamento`);
  closeTo(result.installment.total, scenario.expected.installment, `${scenario.name}: parcela`);
  closeTo(result.rate.effective, scenario.expected.effectiveRate, `${scenario.name}: taxa efetiva`, .0001);
  closeTo(result.requiredEntry, scenario.expected.requiredEntry, `${scenario.name}: entrada`);
  closeTo(result.quota, scenario.expected.quota, `${scenario.name}: cota`);
}

const sbpePriceTermLimit = calculateHousingSimulation({
  bank: 'CAIXA', modality: 'SBPE', birthDate: '1990-05-20', income: 15000,
  propertyValue: 500000, downPayment: 100000, term: 420, targetInstallment: 0,
  system: 'PRICE', relationship: 'none', propertyCondition: 'Usado',
  fgts3y: false, previousSubsidy: 'no', uf: '',
}, null, referenceDate);
const termAlert = sbpePriceTermLimit.alerts.find((alert) => alert.message.startsWith('Prazo ajustado'));
assert.equal(sbpePriceTermLimit.maxTerm, 360, 'SBPE PRICE: prazo máximo');
assert.match(termAlert.message, /limite de 360 meses do SBPE PRICE/, 'SBPE PRICE: motivo do ajuste de prazo');
assert.doesNotMatch(termAlert.message, /idade/, 'SBPE PRICE: não atribuir limite do produto à idade');

// Pró-Cotista: cota por condição do imóvel e sistema, teto de R$ 1 milhão, renda até R$ 12 mil no usado e 3 anos de FGTS.
const proCotista = (input) => calculateHousingSimulation({ ...scenarios[2].input, ...input }, null, referenceDate);
for (const [propertyCondition, system, quota] of [['Novo', 'SAC', 80], ['Novo', 'PRICE', 60], ['Usado', 'SAC', 50], ['Usado', 'PRICE', 40]]) {
  const result = proCotista({ propertyCondition, system, income: 10000, propertyValue: 300000 });
  assert.equal(result.fatal, false, `Pró-Cotista ${propertyCondition} ${system}: simula sem município`);
  assert.equal(result.quotaLimit, quota, `Pró-Cotista ${propertyCondition} ${system}: cota máxima`);
  closeTo(result.financed, 300000 * quota / 100, `Pró-Cotista ${propertyCondition} ${system}: financiamento na cota`);
  assert.equal(result.term, 420, `Pró-Cotista ${propertyCondition} ${system}: prazo`);
  assert.equal(result.installment.adminFee, 25, `Pró-Cotista ${propertyCondition} ${system}: taxa de administração`);
  assert.ok(result.alerts.some(alert => alert.message === `A entrada foi ajustada ao limite de ${quota}% de financiamento do Pró-Cotista para imóvel ${propertyCondition.toLowerCase()} no ${system}.`), `Pró-Cotista ${propertyCondition} ${system}: aviso da cota`);
}
const proCotistaCeiling = proCotista({ income: 50000, propertyValue: 1000000 });
assert.equal(proCotistaCeiling.fatal, false, 'Pró-Cotista: imóvel de R$ 1 milhão é aceito');
assert.equal(proCotistaCeiling.financed, 800000, 'Pró-Cotista: imóvel novo financia até R$ 800 mil');
const proCotistaBlock = (input, code) => {
  const result = proCotista(input);
  assert.equal(result.fatal, true, `Pró-Cotista ${code}: bloqueia`);
  assert.deepEqual(result.alerts.map(alert => alert.code), [code], `Pró-Cotista ${code}: só o motivo do bloqueio`);
};
proCotistaBlock({ propertyValue: 1000000.01 }, 'procotista-value');
proCotistaBlock({ propertyCondition: 'Usado', income: 12000.01 }, 'procotista-income');
proCotistaBlock({ fgts3y: false }, 'procotista-fgts');
assert.equal(proCotista({ propertyCondition: 'Usado', income: 12000, propertyValue: 400000 }).fatal, false, 'Pró-Cotista usado: renda de R$ 12 mil é aceita');
assert.equal(proCotista({ income: 80000 }).fatal, false, 'Pró-Cotista novo: sem limite de renda');

// A última parcela estimada deve bater com a tabela completa de amortização, mês a mês.
const lastFromSchedule = (result) => {
  const monthlyRate = result.rate.nominal / 100 / 12;
  const mipShare = result.mipRate / 100;
  let balance = result.financed;
  let last = 0;
  for (let month = 1; month <= result.term; month += 1) {
    const interest = balance * monthlyRate;
    const base = result.system === 'SAC'
      ? result.financed / result.term + interest
      : result.financed * (monthlyRate / (1 - Math.pow(1 + monthlyRate, -result.term)));
    last = base + balance * mipShare + result.installment.dfi + result.installment.adminFee;
    balance -= base - interest;
  }
  return last;
};
for (const scenario of scenarios) {
  const result = calculateHousingSimulation(scenario.input, scenario.municipality, referenceDate);
  const last = estimateLastInstallment(result);
  closeTo(last, lastFromSchedule(result), `${scenario.name}: última parcela`, .05);
  if (result.system === 'SAC') assert.ok(last < result.installment.total * .6, `${scenario.name}: no SAC a última parcela é bem menor que a primeira`);
  else assert.ok(last <= result.installment.total && last > result.installment.total * .9, `${scenario.name}: no PRICE a parcela fica quase estável`);
}
const priceLast = calculateHousingSimulation({ ...scenarios[0].input, system: 'PRICE', term: 360 }, null, referenceDate);
closeTo(estimateLastInstallment(priceLast), lastFromSchedule(priceLast), 'CAIXA SBPE PRICE: última parcela', .05);
const { mipRate: _omitted, ...oldSnapshot } = calculateHousingSimulation(scenarios[0].input, null, referenceDate);
closeTo(estimateLastInstallment(oldSnapshot), lastFromSchedule({ ...oldSnapshot, mipRate: oldSnapshot.installment.mip / oldSnapshot.financed * 100 }), 'Simulação salva sem mipRate: última parcela', .05);
assert.equal(estimateLastInstallment({ financed: 0, term: 360, system: 'SAC', installment: { total: 0 } }), 0, 'Sem financiamento não há última parcela');

// O enquadramento do MCMV continua idêntico à regra anterior, inclusive nos limites de cada faixa.
const previousClassifyMcmv = (income, propertyValue, municipalLimit) => {
  if (income <= 0 || propertyValue <= 0) return 'Dados incompletos';
  if (income > 13000 || propertyValue > 600000) return 'Não se enquadra';
  if (income > 9600 || propertyValue > 400000) return 'Classe Média';
  if (income > 5000 || (municipalLimit != null && propertyValue > municipalLimit)) return 'Faixa 3';
  if (municipalLimit == null) return 'Município não informado';
  return income <= 3200 ? 'Faixa 1' : 'Faixa 2';
};
let classified = 0;
for (const income of [0, 1500, 3200, 3200.01, 5000, 5000.01, 9600, 9600.01, 13000, 13000.01]) {
  for (const propertyValue of [0, 150000, campinas[1], campinas[1] + .01, 400000, 400000.01, 600000, 600000.01]) {
    for (const municipality of [null, { uf: 'SP', name: 'Campinas', limit: campinas[1] }]) {
      const result = calculateHousingSimulation({ ...scenarios[1].input, income, propertyValue, downPayment: 0 }, municipality, referenceDate);
      assert.equal(result.program, previousClassifyMcmv(income, propertyValue, municipality?.limit ?? null), `MCMV renda ${income}, imóvel ${propertyValue}, município ${municipality?.name || 'nenhum'}`);
      classified += 1;
    }
  }
}
assert.deepEqual([0, 3200, 3200.01, 5000, 5000.01, 9600, 9600.01, 13000, 13000.01].map(mcmvIncomeBand), [null, 'Faixa 1', 'Faixa 2', 'Faixa 2', 'Faixa 3', 'Faixa 3', 'Classe Média', 'Classe Média', 'Não se enquadra']);
assert.equal(programMaxTerm({ bank: 'CAIXA', modality: 'SBPE', system: 'PRICE' }), 360);
assert.equal(programMaxTerm({ bank: 'CAIXA', modality: 'SBPE', system: 'SAC' }), 420);
assert.equal(programMaxTerm({ bank: 'CAIXA', modality: 'MCMV', system: 'PRICE' }), 420);
assert.equal(programMaxTerm({ bank: 'CAIXA', modality: 'PROCOTISTA', system: 'PRICE' }), 420);
assert.equal(programMaxTerm({ bank: 'BRADESCO', modality: 'SBPE', system: 'PRICE' }), 420);

console.log(`Simulador validado em ${scenarios.length} cenários de referência, no limite de prazo do SBPE PRICE, nas regras do Pró-Cotista, na estimativa da última parcela (SAC e PRICE) e em ${classified} enquadramentos do MCMV.`);

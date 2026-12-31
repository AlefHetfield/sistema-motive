/**
 * As parcelas mês a mês, com a taxa, os seguros e a tarifa da primeira (a mesma premissa de estimateLastInstallment,
 * em housingSimulator.js). No SAC a amortização é fixa; no PRICE, amortização e juros somam sempre o mesmo valor.
 */
export function installmentSchedule(result) {
  const { financed, term, system, installment: first } = result || {};
  if (!(financed > 0) || !(term > 0) || !first?.total) return [];
  const monthlyRate = (result.rate?.nominal || 0) / 100 / 12;
  const mipShare = result.mipRate != null ? result.mipRate / 100 : first.mip / financed;
  const fixed = first.dfi + first.adminFee;
  const payment = monthlyRate ? financed * (monthlyRate / (1 - (1 + monthlyRate) ** -term)) : financed / term;
  let balance = financed;
  return Array.from({ length: term }, (_, index) => {
    const interest = balance * monthlyRate;
    const amortization = system === 'SAC' ? financed / term : payment - interest;
    const insurance = balance * mipShare + fixed;
    balance = Math.max(0, balance - amortization);
    return { month: index + 1, amortization, interest, insurance, total: amortization + interest + insurance, balance };
  });
}

export const scheduleTotals = schedule => schedule.reduce((sum, row) => ({
  total: sum.total + row.total,
  interest: sum.interest + row.interest,
  insurance: sum.insurance + row.insurance,
}), { total: 0, interest: 0, insurance: 0 });

/** Uma linha por ano: a parcela no começo do ano, o que foi pago nele e o saldo no fim. */
export function scheduleByYear(schedule) {
  const years = [];
  for (const row of schedule) {
    const index = Math.floor((row.month - 1) / 12);
    const year = years[index] || (years[index] = { year: index + 1, first: row.total, amortization: 0, interest: 0, balance: 0 });
    year.amortization += row.amortization;
    year.interest += row.interest;
    year.balance = row.balance;
  }
  return years;
}

/** O mês `months` depois de `start`, no dia 1º, para não pular fevereiro. */
export const monthAfter = (start, months) => new Date(start.getFullYear(), start.getMonth() + months, 1);

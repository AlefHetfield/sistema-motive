import assert from 'node:assert/strict';
import { test } from 'node:test';
import XLSX from 'xlsx';
import { buildMonthlyReport, buildWeeklyReport, previousReportMonth } from '../api/reportGenerator.js';

const clients = [
  // Assinado no dia 1º: no fuso de Brasília, meia-noite UTC ainda é 30/11.
  { id: 1, nome: 'Cliente A', status: 'Assinado-Movido', createdAt: new Date('2026-10-05T12:00:00Z'), dataAssinaturaContrato: new Date('2026-12-01T00:00:00Z') },
  { id: 2, nome: 'Cliente B', status: 'Assinado', createdAt: new Date('2026-10-05T12:00:00Z'), dataAssinaturaContrato: new Date('2026-11-30T00:00:00Z') },
  // Cadastrado em 30/11 às 23h de Brasília, já 01/12 em UTC.
  { id: 3, nome: 'Cliente C', status: 'Aprovado', emEspera: true, dataRetomada: new Date('2026-12-10T00:00:00Z'), createdAt: new Date('2026-12-01T02:00:00Z') },
];
const original = process.env.TZ;

for (const zone of ['America/Sao_Paulo', 'UTC']) {
  test(`relatório mensal separa os meses certos com o servidor em ${zone}`, () => {
    process.env.TZ = zone;
    try {
      const november = buildMonthlyReport(clients, 11, 2026);
      const december = buildMonthlyReport(clients, 12, 2026);
      assert.equal(november.metrics.totalClientes, 3);
      assert.deepEqual([november.metrics.assinadosNoPeriodo, december.metrics.assinadosNoPeriodo], [1, 1]);
      assert.deepEqual([november.metrics.novosNoPeriodo, december.metrics.novosNoPeriodo], [1, 0]);
      const rows = XLSX.utils.sheet_to_json(december.workbook.Sheets.Clientes);
      assert.equal(rows[0].Assinatura, '01/12/2026');
      assert.equal(rows[2].PrevisaoRetomada, '10/12/2026');
      assert.equal(rows[2].CriadoEm, '30/11/2026 23:00');
    } finally {
      if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
    }
  });
}

test('envio do dia 1º relata o mês que fechou, inclusive na virada do ano', () => {
  assert.deepEqual(previousReportMonth(new Date('2026-12-01T12:00:00Z')), { month: 11, year: 2026 });
  assert.deepEqual(previousReportMonth(new Date('2027-01-01T12:00:00Z')), { month: 12, year: 2026 });
});

test('relatório semanal continua sendo gerado e mostra a data de assinatura certa', () => {
  const { workbook, metrics } = buildWeeklyReport(clients, new Date('2026-11-24T12:00:00Z'), new Date('2026-12-01T12:00:00Z'));
  assert.equal(metrics.totalBase, 3);
  assert.equal(XLSX.utils.sheet_to_json(workbook.Sheets.BackupClientes)[0].Assinatura, '01/12/2026');
});

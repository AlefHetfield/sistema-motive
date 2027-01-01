// As regras da página Clientes: o caminho das etapas, a busca, os filtros, a ordem e as somas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIVE_CLIENT_STATUSES } from '../src/utils/clientStatus.js';
import { stalledCount } from '../src/utils/clientStatusAge.js';
import { SIGNED_STAGES } from '../src/utils/signedStage.js';
import { clientTab, daysLabel, doneSegments, nextStage, pathState, pathStep, phaseAt, progressText, resumeLabel, SCALES, stageDays, stageFields, stageName, stagePatch, stageStays } from '../src/utils/clientPath.js';
import { clientTotals, clientView, EMPTY_FILTERS, filterOptions, groupByMonth, NEEDS_COMMISSION, NO_STAGE, paymentText, sameCpf, sortClients, sortsFor, tabCounts } from '../src/utils/clientList.js';
import { isValidCPF } from '../src/utils/cpf.js';
import { maskMoney, moneyFromNumber, parseMoney } from '../src/utils/moneyInput.js';

const now = new Date('2026-12-31T15:00:00Z');
const ago = days => new Date(now.getTime() - days * 86400000).toISOString();
let serial = 0;
const client = (status, more = {}) => ({ id: ++serial, nome: `Cliente ${serial}`, status, statusSince: ago(1), createdAt: ago(30), ...more });
const names = list => list.map(item => item.nome);

test('toda etapa do processo tem um lugar na régua', () => {
  for (const status of ACTIVE_CLIENT_STATUSES) {
    const step = pathStep({ status });
    assert.ok(step >= 0 && step < SCALES.active.steps.length, status);
    assert.ok(phaseAt('active', step) >= 0, status);
  }
  for (const stage of SIGNED_STAGES) assert.ok(pathStep({ status: 'Assinado-Movido', etapaPosAssinatura: stage }) > 0, stage);
  assert.equal(pathStep({ status: 'Assinado-Movido' }), 0);
  assert.equal(pathStep({ status: 'Etapa que não existe' }), -1);
  assert.equal(pathStep({ status: 'Inconforme' }), pathStep({ status: 'Aguardando Conformidade' }), 'uma resposta negativa não é um passo à frente');
  assert.equal(SCALES.active.end, SCALES.active.steps.length, 'depois da última etapa vem a assinatura');
  assert.equal(SCALES.signed.end, null);
});

test('a barra percorre as fases até a etapa atual', () => {
  assert.deepEqual(doneSegments('active', 0), []);
  assert.deepEqual(doneSegments('active', 3), [{ from: 0, to: 2 }, { from: 2, to: 3 }]);
  assert.deepEqual(doneSegments('signed', 2), [{ from: 0, to: 1 }, { from: 1, to: 2 }]);
});

test('a próxima etapa segue o processo, e uma resposta negativa volta para o envio', () => {
  const next = (status, more) => nextStage({ status, ...more });
  assert.deepEqual(next('Documentação Recebida'), { stage: 'Aprovado' });
  assert.deepEqual(next('Aguardando Conformidade'), { stage: 'Conforme - Ag. Contrato' });
  assert.deepEqual(next('Inconforme'), { stage: 'Enviando para Conformidade' });
  assert.deepEqual(next('Assinando Contrato'), { finish: true });
  assert.equal(next('Aprovado', { emEspera: true }), null, 'em espera, primeiro é preciso retomar');
  assert.equal(next('Arquivado'), null);
  const signed = stage => nextStage({ status: 'Assinado-Movido', etapaPosAssinatura: stage });
  assert.deepEqual(signed(null), { stage: 'Em Registro' });
  assert.deepEqual(signed('Exigência'), { stage: 'Em Registro' });
  assert.deepEqual(signed('Garantia Inconforme'), { stage: 'Garantia Enviada' });
  assert.equal(signed('Garantia Conforme'), null);
});

test('cada mudança grava só o campo da etapa', () => {
  assert.deepEqual(stagePatch({ status: 'Aprovado' }, 'Finalizando'), { status: 'Finalizando' });
  assert.equal(stagePatch({ status: 'Aprovado' }, 'Aprovado'), null);
  const signed = { status: 'Assinado', etapaPosAssinatura: 'Em Registro' };
  assert.deepEqual(stagePatch(signed, null), { etapaPosAssinatura: null });
  assert.equal(stagePatch({ status: 'Assinado' }, null), null);
  assert.deepEqual(stageFields({ status: 'Finalizando' }, now), { status: 'Finalizando', statusSince: now.toISOString() });
  assert.deepEqual(stageFields({ etapaPosAssinatura: null }, now), { etapaPosAssinatura: null, etapaPosAssinaturaEm: null });
});

test('os dias contam na etapa em que o cliente está', () => {
  assert.equal(stageDays(client('Aprovado', { statusSince: ago(9) }), now), 9);
  assert.equal(stageDays({ status: 'Assinado', statusSince: ago(50), etapaPosAssinatura: 'Em Registro', etapaPosAssinaturaEm: ago(6) }, now), 6);
  assert.equal(stageDays({ status: 'Assinado', dataAssinaturaContrato: '2026-12-21T00:00:00.000Z' }, now), 10, 'quem só assinou conta desde a assinatura');
  assert.equal(stageDays({ status: 'Assinado', dataAssinaturaContrato: '2026-12-31T00:00:00.000Z' }, new Date('2027-01-01T01:00:00Z')), 0, 'às 22h do mesmo dia ainda é hoje');
  assert.equal(stageDays({ status: 'Assinado' }, now), null);
  assert.deepEqual([null, 0, 1, 2].map(daysLabel), ['', 'desde hoje', 'há 1 dia', 'há 2 dias']);
});

test('laranja é só para quem parou ou teve uma resposta negativa', () => {
  assert.equal(pathState(client('Aprovado', { statusSince: ago(7) }), now), 'alert');
  assert.equal(pathState(client('Aprovado', { statusSince: ago(6) }), now), 'moving');
  assert.equal(pathState(client('Inconforme'), now), 'alert');
  assert.equal(pathState(client('Inconforme', { emEspera: true, statusSince: ago(40) }), now), 'waiting');
  assert.equal(pathState({ status: 'Assinado', etapaPosAssinatura: 'Exigência' }, now), 'alert');
  assert.equal(pathState({ status: 'Assinado', etapaPosAssinatura: 'Em Registro' }, now), 'moving');
});

test('conta só quem está parado, sem quem está em espera ou já assinou', () => {
  const old = { statusSince: ago(30) };
  assert.equal(stalledCount([client('Aprovado', old), client('Aprovado', { ...old, emEspera: true }), client('Assinado', old), client('Aprovado'), { status: 'Aprovado' }], now), 1);
  assert.equal(stalledCount([], now), 0);
});

test('a retomada avisa quando chega o dia', () => {
  const label = day => resumeLabel({ dataRetomada: day && `${day}T00:00:00.000Z` }, '2026-12-31');
  assert.deepEqual(label('2027-01-05'), { text: 'Retomar em 05/01/2027', due: false });
  assert.deepEqual(label('2026-12-31'), { text: 'Retomar hoje', due: true });
  assert.deepEqual(label('2026-12-20'), { text: 'Retomada atrasada, era 20/12/2026', due: true });
  assert.equal(label(null).due, false);
});

test('o andamento copiado não leva CPF, valores nem observações', () => {
  const text = progressText(client('Aguardando Conformidade', { nome: 'Ana Exemplo', imovel: 'CA0001', cidade: 'Sumaré', cpf: '52998224725', valorFinanciado: 187654, comissaoEstimada: '4321', observacoes: 'Anotação interna', statusSince: ago(18) }), now);
  assert.equal(text, '*Ana Exemplo*\nImóvel: CA0001, Sumaré\nEtapa: Aguardando Conformidade (há 18 dias)\nPróxima etapa: Conforme - Ag. Contrato');
  assert.match(progressText(client('Assinando Contrato'), now), /Próxima etapa: assinatura do contrato/);
  assert.match(progressText(client('Aprovado', { emEspera: true, motivoEspera: 'Viagem', dataRetomada: '2027-01-05T00:00:00.000Z' }), now), /Em espera: Viagem, retomada prevista para 05\/01\/2027$/);
});

test('o histórico diz quanto tempo o cliente ficou em cada etapa', () => {
  const stays = stageStays([
    { id: 3, action: 'status_changed', statusAntes: 'Aprovado', statusDepois: 'Finalizando', createdAt: ago(2) },
    { id: 2, action: 'status_changed', statusAntes: 'Documentação Recebida', statusDepois: 'Aprovado', createdAt: ago(10) },
    { id: 9, action: 'updated', statusAntes: 'Aprovado', statusDepois: 'Aprovado', createdAt: ago(5) },
    { id: 1, action: 'created', statusDepois: 'Documentação Recebida', createdAt: ago(13) },
  ]);
  assert.deepEqual([...stays], [[3, { days: 8, stage: 'Aprovado' }], [2, { days: 3, stage: 'Documentação Recebida' }]]);
  assert.equal(stageStays([{ id: 1, action: 'status_changed', statusAntes: 'A', statusDepois: 'B', createdAt: ago(1) }, { id: 0, action: 'status_changed', statusAntes: 'X', statusDepois: 'Y', createdAt: ago(3) }]).size, 0, 'sem a etapa anterior registrada, não inventa');
});

test('a busca acha sem acento, por CPF e pela equipe; as contagens acompanham os filtros', () => {
  const list = [
    client('Aprovado', { nome: 'João Exemplo', cpf: '52998224725', corretor: 'Bia', statusSince: ago(400) }),
    client('Finalizando', { nome: 'Maria Teste', cidade: 'Sumaré', responsavel: 'Lia' }),
    client('Inconforme', { nome: 'Pedro Modelo', corretor: ' BIA ', responsavel: 'Lia' }),
    client('Aprovado', { nome: 'Rita Amostra', emEspera: true, statusSince: ago(400) }),
    { ...client('Assinado-Movido'), nome: 'Saulo Assinado' },
  ];
  const view = options => clientView(list, { tab: 'active', sort: 'name', ...options });
  assert.deepEqual(names(view({ query: 'joao' }).shown), ['João Exemplo']);
  assert.deepEqual(names(view({ query: '529.982' }).shown), ['João Exemplo']);
  assert.deepEqual(names(view({ query: 'CA 529' }).shown), [], 'com letras, o número não é de CPF');
  assert.deepEqual(names(view({ query: 'sumare' }).shown), ['Maria Teste']);
  assert.deepEqual(names(view({ filters: { ...EMPTY_FILTERS, corretor: 'Bia' } }).shown), ['João Exemplo', 'Pedro Modelo'], 'maiúsculas e espaços não separam a mesma pessoa');
  const whole = view({});
  assert.equal(whole.total, 4);
  assert.deepEqual(whole.phases.map(phase => [phase.count, phase.alerts]), [[2, 1], [0, 0], [1, 0], [1, 0], [0, 0]]);
  assert.deepEqual(whole.quick.map(item => [item.key, item.count]), [['stalled', 1], ['attention', 1], ['waiting', 1], ['incomplete', 4]]);
  const first = view({ phase: 0 });
  assert.deepEqual(names(first.shown), ['João Exemplo', 'Rita Amostra']);
  assert.deepEqual(first.phases.map(phase => phase.count), [2, 0, 1, 1, 0], 'a fase escolhida não zera as outras');
  assert.deepEqual(first.quick.map(item => item.count), [1, 0, 1, 2]);
  assert.deepEqual(tabCounts(list), { active: 4, signed: 1, archived: 0 });
});

test('quem vende sem a comissão acertada aparece no filtro, até ser paga', () => {
  const sale = (nome, more) => client('Aprovado', { nome, venda: true, ...more });
  const list = [sale('Sem valor'), sale('Certa', { comissaoEstimada: '5000.00' }), sale('Descontos demais', { comissaoEstimada: '800.00', visitaDiego: true }), sale('Já paga', { comissaoPaga: true }), client('Aprovado', { nome: 'Sem venda' })];
  assert.deepEqual(names(clientView(list, { tab: 'active', sort: 'name', filters: { ...EMPTY_FILTERS, venda: NEEDS_COMMISSION } }).shown), ['Descontos demais', 'Sem valor']);
  assert.deepEqual(list.slice(0, 3).map(item => paymentText(item, 'comissaoPaga').replace(/\s/g, ' ')), ['a informar', 'R$ 5.000', 'a revisar']);
  assert.equal(paymentText({ valorFinanciado: 250000, modalidade: 'FGTS' }, 'remuneracaoPaga').replace(/\s/g, ' '), 'R$ 1.600');
  assert.equal(paymentText({}, 'remuneracaoPaga'), '');
});

test('os filtros dos assinados são a etapa e o mês', () => {
  const signed = (nome, stage, day) => client('Assinado-Movido', { nome, etapaPosAssinatura: stage, dataAssinaturaContrato: day && `${day}T00:00:00.000Z` });
  const list = [signed('Ana', null, '2026-12-01'), signed('Bento', 'Em Registro', '2026-12-31'), signed('Caio', 'Exigência', '2026-11-30'), signed('Dora', null, null)];
  const shown = filters => names(clientView(list, { tab: 'signed', sort: 'signature', filters: { ...EMPTY_FILTERS, ...filters } }).shown);
  assert.deepEqual(shown({ status: NO_STAGE }), ['Ana', 'Dora']);
  assert.deepEqual(shown({ mes: '2026-12' }), ['Bento', 'Ana']);
  assert.deepEqual(groupByMonth(sortClients(list, 'signature')).map(group => [group.label, names(group.clients)]), [
    ['Dezembro de 2026', ['Bento', 'Ana']], ['Novembro de 2026', ['Caio']], ['Sem data de assinatura', ['Dora']],
  ]);
});

test('a ordem começa por quem está mais perto do fim, com quem está em espera embaixo', () => {
  const list = [
    client('Aprovado', { nome: 'Novo', statusSince: ago(1) }), client('Aprovado', { nome: 'Antigo', statusSince: ago(5) }),
    client('Assinando Contrato', { nome: 'Quase' }), client('Assinando Contrato', { nome: 'Pausado', emEspera: true }),
  ];
  assert.deepEqual(names(sortClients(list, 'progress')), ['Quase', 'Antigo', 'Novo', 'Pausado']);
  const moved = list.map(item => (item.nome === 'Novo' ? { ...item, status: 'Assinando Contrato', statusSince: now.toISOString(), placedAs: { status: 'Aprovado', statusSince: ago(1) } } : item));
  assert.deepEqual(names(sortClients(moved, 'progress')), ['Quase', 'Antigo', 'Novo', 'Pausado'], 'quem acabou de mudar de etapa não foge do lugar');
  assert.deepEqual(names(sortClients([client('Aprovado', { nome: 'Sem', responsavel: '' }), client('Aprovado', { nome: 'Com', responsavel: 'Zé' })], 'person')), ['Com', 'Sem']);
  assert.ok(!sortsFor('active', false).some(sort => sort.value === 'amount'), 'quem não vê valores não ordena por eles');
});

test('a remuneração limita o FGTS a R$ 200 mil', () => {
  assert.deepEqual(clientTotals([{ valorFinanciado: 250000, modalidade: 'FGTS' }, { valorFinanciado: '300000', modalidade: 'SBPE' }, { valorFinanciado: null }]), { financing: 550000, remuneration: 4000 });
});

test('as opções dos filtros usam a grafia mais comum, sem repetir', () => {
  assert.deepEqual(filterOptions([{ corretor: 'bia' }, { corretor: 'Bia' }, { corretor: 'Bia ' }, { corretor: 'Álvaro' }, { corretor: '' }], 'corretor'), ['Álvaro', 'Bia']);
});

test('o mesmo CPF é reconhecido com ou sem pontos', () => {
  const list = [client('Aprovado', { id: 70, cpf: '529.982.247-25' }), client('Arquivado', { id: 71, cpf: '11144477735' })];
  assert.deepEqual(sameCpf(list, '52998224725').map(item => item.id), [70]);
  assert.deepEqual(sameCpf(list, '529.982.247-25', 70), [], 'o próprio cliente não conta');
  assert.deepEqual(sameCpf(list, '529'), []);
  assert.deepEqual(['529.982.247-25', '529.982.247-26', '111.111.111-11', ''].map(isValidCPF), [true, false, false, false]);
});

test('os valores digitados viram decimal exato', () => {
  assert.equal(maskMoney('123456', 15), '1.234,56');
  assert.equal(maskMoney('', 15), '');
  assert.equal(maskMoney('1234567890123456', 15), null, 'além do limite, a digitação é recusada');
  assert.equal(parseMoney('1.234,56'), '1234.56');
  assert.equal(parseMoney(''), null);
  assert.equal(moneyFromNumber(0), '0,00');
  assert.equal(moneyFromNumber(null), '');
});

test('assinados e arquivados saem da lista de ativos', () => {
  assert.deepEqual(['Aprovado', 'Assinado', 'Assinado-Movido', 'Arquivado', ''].map(status => clientTab({ status })), ['active', 'signed', 'signed', 'archived', 'active']);
  assert.equal(stageName({ status: 'Assinado' }), 'Assinado');
  assert.equal(stageName({ status: '' }), 'Sem etapa');
});

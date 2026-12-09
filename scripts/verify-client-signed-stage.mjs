import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withSignedStage } from '../api/clientSignedStage.js';

const now = new Date('2026-12-09T15:00:00Z');
const signed = { id: 1, status: 'Assinado-Movido', etapaPosAssinatura: null };

test('define a etapa de um assinado e registra a data e a mudança', () => {
  const { data, stageChange } = withSignedStage({ etapaPosAssinatura: 'Em Registro' }, signed, now);
  assert.equal(data.etapaPosAssinatura, 'Em Registro');
  assert.equal(data.etapaPosAssinaturaEm, now);
  assert.deepEqual(stageChange, { etapaAntes: null, etapaDepois: 'Em Registro' });
});

test('mesma etapa não reinicia a data nem gera histórico', () => {
  const current = { ...signed, etapaPosAssinatura: 'Exigência' };
  const { data, stageChange } = withSignedStage({ etapaPosAssinatura: 'Exigência', observacoes: 'x' }, current, now);
  assert.equal(Object.hasOwn(data, 'etapaPosAssinatura'), false);
  assert.equal(Object.hasOwn(data, 'etapaPosAssinaturaEm'), false);
  assert.equal(data.observacoes, 'x');
  assert.equal(stageChange, null);
});

test('limpar a etapa volta para "Assinado"', () => {
  const current = { ...signed, etapaPosAssinatura: 'Garantia Enviada' };
  const { data, stageChange } = withSignedStage({ etapaPosAssinatura: null }, current, now);
  assert.equal(data.etapaPosAssinatura, null);
  assert.equal(data.etapaPosAssinaturaEm, null);
  assert.deepEqual(stageChange, { etapaAntes: 'Garantia Enviada', etapaDepois: null });
});

test('recusa etapa desconhecida e etapa em cliente ativo', () => {
  assert.throws(() => withSignedStage({ etapaPosAssinatura: 'Registrado' }, signed, now), { status: 400 });
  assert.throws(() => withSignedStage({ etapaPosAssinatura: 'Em Registro' }, { id: 2, status: 'Aprovado' }, now), { status: 400 });
  assert.throws(() => withSignedStage({ status: 'Documentação Recebida', etapaPosAssinatura: 'Em Registro' }, null, now), { status: 400 });
});

test('a data da etapa nunca vem do navegador', () => {
  const { data } = withSignedStage({ etapaPosAssinaturaEm: '2020-01-01', status: 'Aprovado', etapaPosAssinatura: null }, { id: 3, status: 'Aprovado' }, now);
  assert.equal(Object.hasOwn(data, 'etapaPosAssinaturaEm'), false);
});

test('arquivar mantém a etapa; voltar para os ativos limpa', () => {
  const current = { ...signed, etapaPosAssinatura: 'Garantia Conforme' };
  assert.equal(withSignedStage({ status: 'Arquivado' }, current, now).stageChange, null);
  const restored = withSignedStage({ status: 'Aprovado' }, current, now);
  assert.equal(restored.data.etapaPosAssinatura, null);
  assert.deepEqual(restored.stageChange, { etapaAntes: 'Garantia Conforme', etapaDepois: null });
});

test('o Kanban envia o cliente inteiro sem mexer na etapa', () => {
  const active = { id: 4, status: 'Aprovado', etapaPosAssinatura: null, etapaPosAssinaturaEm: null };
  const { data, stageChange } = withSignedStage({ ...active, status: 'Baixando FGTS' }, active, now);
  assert.equal(stageChange, null);
  assert.equal(Object.hasOwn(data, 'etapaPosAssinatura'), false);
  assert.equal(data.status, 'Baixando FGTS');
});

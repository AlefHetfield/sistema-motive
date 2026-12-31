// Atualização automática das tarefas ao voltar para a janela, sem apagar o que a pessoa acabou de mudar.
import assert from 'node:assert/strict';
import { openTasks } from './task-page-fixture.mjs';

const task = { id: 1, title: 'Conferir matrícula', status: 'TODO', category: 'GENERAL', notes: '', assigneeId: 1, dueDate: null, myDay: null,
  assignee: { id: 1, nome: 'Teste' }, version: 1, steps: [{ title: 'Conferir documento', done: false }] };
const result = item => ({ tasks: item ? [structuredClone(item)] : [], total: item ? 1 : 0, page: 1, pages: 1 });
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
};
const calls = [];
const listRequests = [];
const patchRequests = [];
let currentTask = structuredClone(task);

const page = await openTasks({
  stubEditor: true, now: '2026-10-29T12:00:00.000Z',
  api: async (pathname, options) => {
    calls.push({ pathname, options });
    if (pathname === '/options') return { userId: 1, canManageAll: true, lists: [], users: [{ id: 1, nome: 'Teste', isActive: true }] };
    const requests = options.method === 'PATCH' && pathname === '/1' ? patchRequests : pathname.startsWith('?') ? listRequests : null;
    if (!requests) throw Error(`Requisição inesperada: ${options.method || 'GET'} ${pathname}`);
    const request = { pathname, options, ...deferred() };
    requests.push(request);
    return request.promise;
  },
});
const { advance, button, cards, focus, loading, perform } = page;
const settleList = (request, item = currentTask) => perform(() => request.resolve(result(item)));

try {
  assert.equal(loading(), true, 'Primeiro acesso mantém o indicador de carregamento');
  assert.equal(cards().length, 0);
  assert.equal(listRequests.length, 1);
  await settleList(listRequests.at(-1));
  assert.equal(loading(), false);
  assert.equal(cards().length, 1);
  const firstCard = cards()[0];
  const initialCalls = calls.length;
  await focus();
  assert.equal(calls.length, initialCalls, 'Foco logo após o carregamento não repete consultas');

  advance(30001);
  const beforeRefresh = calls.length;
  await perform(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.deepEqual(calls.slice(beforeRefresh).map(call => call.pathname).sort(), ['/options', '?page=1'], 'Retorno após o intervalo sincroniza a lista e as opções, uma vez só');
  assert.equal(loading(), false, 'Sincronização não substitui os cartões por carregamento');
  assert.equal(cards()[0], firstCard, 'O mesmo nó do cartão permanece na tela enquanto a API responde');
  advance(30001);
  const inFlightCalls = calls.length;
  await focus();
  assert.equal(calls.length, inFlightCalls, 'Mesmo após 30 segundos, foco não duplica consulta em andamento');
  await settleList(listRequests.at(-1));
  assert.equal(cards()[0], firstCard, 'Resposta idêntica não remonta o cartão');

  // O que a equipe mudou aparece no mesmo cartão, sem ele sumir.
  advance(30001);
  await focus();
  currentTask = { ...currentTask, title: 'Matrícula atualizada pela equipe', version: 2 };
  await settleList(listRequests.at(-1));
  assert.equal(cards()[0], firstCard);
  assert.match(firstCard.textContent, /Matrícula atualizada pela equipe/);
  const recentCalls = calls.length;
  await focus();
  assert.equal(calls.length, recentCalls, 'Retorno imediato após sincronizar também respeita o intervalo');

  // Janela escondida e gravação em andamento não começam uma leitura.
  advance(30001);
  Object.defineProperty(document, 'hidden', { configurable: true, value: true });
  const hiddenCalls = calls.length;
  await focus();
  assert.equal(calls.length, hiddenCalls);
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  await perform(() => document.querySelector('button[aria-label="Subtarefas de Matrícula atualizada pela equipe: 0 de 1"]').click());
  const step = document.querySelector('input[type="checkbox"][aria-label="Concluir subtarefa Conferir documento"]');
  assert.ok(step);
  await perform(() => step.click());
  assert.equal(patchRequests.length, 1);
  const duringMutation = calls.length;
  await focus();
  assert.equal(calls.length, duringMutation, 'Foco não inicia leitura durante gravação de subtarefa');
  currentTask = { ...currentTask, version: 3, steps: [{ title: 'Conferir documento', done: true }] };
  await perform(() => patchRequests.at(-1).resolve(structuredClone(currentTask)));
  assert.equal(cards()[0], firstCard);
  assert.ok(document.querySelector('input[aria-label="Reabrir subtarefa Conferir documento"]')?.checked);

  // Uma leitura que já estava em andamento não desfaz uma mudança feita depois dela.
  await focus();
  const beforeMutationSnapshot = listRequests.at(-1);
  const staleTask = structuredClone(currentTask);
  await perform(() => document.querySelector('input[aria-label="Reabrir subtarefa Conferir documento"]').click());
  currentTask = { ...currentTask, version: 4, steps: [{ title: 'Conferir documento', done: false }] };
  await perform(() => patchRequests.at(-1).resolve(structuredClone(currentTask)));
  await settleList(beforeMutationSnapshot, staleTask);
  assert.equal(cards()[0], firstCard);
  assert.equal(document.querySelector('input[aria-label="Concluir subtarefa Conferir documento"]')?.checked, false, 'Leitura anterior à gravação não restaura uma versão antiga da subtarefa');

  advance(30001);
  const afterStaleCalls = calls.length;
  await focus();
  assert.equal(calls.length - afterStaleCalls, 2, 'Descartar uma resposta antiga também libera a próxima atualização');
  await perform(() => listRequests.at(-1).reject(new Error('Falha temporária de rede')));
  assert.equal(loading(), false);
  assert.equal(cards()[0], firstCard, 'Falha em segundo plano preserva os dados visíveis');
  assert.match(document.querySelector('[role="alert"]').textContent, /Falha temporária de rede/);
  await perform(() => button('Tentar novamente').click());
  assert.equal(cards()[0], firstCard, 'Tentar novamente usa a lista já carregada enquanto aguarda');
  await settleList(listRequests.at(-1));
  assert.equal(document.querySelector('[role="alert"]'), null);

  // Filtrar é na hora, com o que já está na tela, e a leitura em andamento continua valendo.
  advance(30001);
  await focus();
  const beforeFilter = calls.length;
  await perform(() => page.labelled('Importantes: 0').click());
  assert.equal(calls.length, beforeFilter, 'Filtrar não volta ao servidor');
  assert.equal(cards().length, 0);
  await settleList(listRequests.at(-1), { ...currentTask, important: true, version: 5 });
  assert.equal(cards().length, 1, 'A atualização respeita o filtro escolhido');

  // Quem mudou a tarefa primeiro foi outra pessoa: a página busca de novo em vez de sobrescrever.
  const beforeConflict = calls.length;
  await perform(() => page.labelled('Tirar Matrícula atualizada pela equipe das importantes').click());
  await perform(() => patchRequests.at(-1).reject(Object.assign(new Error('Esta tarefa mudou.'), { status: 409 })));
  assert.equal(page.toasts.at(-1).message, 'Esta tarefa mudou.');
  assert.deepEqual(calls.slice(beforeConflict).map(call => call.pathname).sort(), ['/1', '/options', '?page=1'], 'Conflito busca a versão atual uma vez');
  await settleList(listRequests.at(-1), { ...currentTask, important: true, title: 'Versão da outra pessoa', version: 6 });
  assert.match(cards()[0].textContent, /Versão da outra pessoa/);
  console.log('Tarefas validadas: atualização ao voltar para a janela com intervalo de 30 s, leitura em andamento, janela escondida e gravação protegidas, cartões preservados, resposta antiga descartada, falha com nova tentativa, filtro sem voltar ao servidor e conflito com outra pessoa. Nenhuma API real acessada.');
} finally {
  await page.close();
}

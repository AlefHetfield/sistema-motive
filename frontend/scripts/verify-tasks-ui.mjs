// A página Tarefas em uso: prédios, colunas, equipe, publicações, concluídas, linha rápida, painel e "Desfazer".
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { openTasks } from './task-page-fixture.mjs';

// Quinta-feira, 3 de dezembro de 2026.
const users = [{ id: 1, nome: 'Você Mesmo', isActive: true }, { id: 2, nome: 'Ana', isActive: true }, { id: 3, nome: 'Beto', isActive: false }];
const at = date => (date ? `${date}T00:00:00.000Z` : null);
const make = (id, title, dueDate, more = {}) => ({ id, title, dueDate: at(dueDate), myDay: null, status: 'TODO', category: 'GENERAL', important: false, notes: '', steps: [], version: 1,
  assigneeId: 1, assignee: users.find(user => user.id === (more.assigneeId || 1)), createdById: 1, isPrivate: false, isNew: false, listId: null, clientId: null, client: null, propertyId: null, property: null, createdAt: at('2026-12-01'), completedAt: null, ...more });
const seed = () => [
  make(1, 'Matrícula atrasada', '2026-12-01'),
  make(2, 'Ligar hoje', '2026-12-03'),
  make(3, 'Contrato no dia', '2026-12-20', { myDay: at('2026-12-03') }),
  make(4, 'FGTS amanhã', '2026-12-04', { client: { id: 9, nome: 'Bruno' }, clientId: 9 }),
  make(5, 'Tabela de preços', null, { important: true }),
  make(6, 'Laudo da engenharia', null, { status: 'WAITING' }),
  make(7, 'Vistoria da Ana', '2026-12-02', { assigneeId: 2 }),
  make(8, 'Postar casa', '2026-12-05', { category: 'SOCIAL', assigneeId: 2, property: { id: 1, code: 'SO0040', title: 'Casa', price: 190000, status: 'Disponível' }, propertyId: 1 }),
];
const doneSeed = [make(20, 'Assinatura no banco', null, { status: 'DONE', completedAt: '2026-12-03T11:00:00.000Z' }), make(21, 'Postar vendido', null, { status: 'DONE', assigneeId: 2, completedAt: '2026-12-02T15:00:00.000Z' })];

const pages = [];
after(async () => { for (const page of pages) await page.close(); });

// Servidor de mentira: guarda as tarefas e anota o que foi gravado.
async function start({ url, before, role = 'ADM', tasks = seed() } = {}) {
  await pages.pop()?.close();
  const writes = [];
  const reads = [];
  const people = role === 'ADM' ? users : users.slice(0, 1);
  const page = await openTasks({ url, before, role, api: async (path, options) => {
    if (!options.method) {
      reads.push(path);
      if (path === '/options') return { userId: 1, canManageAll: role === 'ADM', canReadClients: role === 'ADM', users: people, lists: [] };
      if (path.startsWith('?')) {
        const found = path.includes('view=done') ? doneSeed : tasks;
        return { tasks: structuredClone(found), total: found.length, page: 1, pages: 1 };
      }
      const id = Number(path.slice(1));
      if (id) return structuredClone([...tasks, ...doneSeed].find(task => task.id === id));
    }
    if (path.startsWith('/notifications')) return {};
    writes.push([options.method, path, options.body]);
    if (options.method === 'POST') return make(99, options.body.title, options.body.dueDate, { assigneeId: options.body.assigneeId });
    const task = [...tasks, ...doneSeed].find(item => `/${item.id}` === path);
    Object.assign(task, options.body, { version: task.version + 1 });
    for (const key of ['dueDate', 'myDay']) if (options.body[key]) task[key] = at(options.body[key]);
    task.assignee = users.find(user => user.id === task.assigneeId);
    task.deletedAt = options.body.remove ? at('2026-12-03') : null;
    return structuredClone(task);
  } });
  pages.push(page);
  return Object.assign(page, {
    writes, reads,
    columns: () => page.all('.task-column-head').map(head => head.textContent),
    towers: () => page.all('.week-towers button').map(tower => tower.getAttribute('aria-label')),
    click: element => { assert.ok(element, 'Botão que o teste ia usar não está na tela'); return page.perform(() => element.click()); },
    undo: () => page.perform(() => page.toasts.at(-1).action.onClick()),
  });
}

test('Minhas: colunas por dia, prédios da semana e números, com uma única leitura', async () => {
  const page = await start();
  assert.deepEqual(page.reads.sort(), ['/options', '?page=1']);
  assert.equal(page.columns().length, 4);
  for (const [index, pattern] of [/^Hoje\s*3/, /^Próximos dias\s*1/, /^Sem prazo\s*1/, /^Aguardando retorno\s*1/].entries()) assert.match(page.columns()[index], pattern);
  assert.deepEqual(page.titles().slice(0, 3), ['Matrícula atrasada', 'Ligar hoje', 'Contrato no dia'], 'Atrasada primeiro');
  assert.equal(page.towers().length, 8);
  assert.match(page.towers()[0], /3 tarefas/);
  assert.ok(page.labelled('Atrasadas: 1'));
  assert.ok(page.labelled('Importantes: 1'));
  assert.ok(page.labelled('Sem prazo: 1'), 'O número é o mesmo da coluna: quem aguarda retorno não conta aqui');
  assert.ok(!page.titles().includes('Vistoria da Ana'), 'Tarefa de outra pessoa não entra em Minhas');
});

test('clicar em um prédio ou número filtra na hora, muda o endereço e volta', async () => {
  const page = await start();
  await page.click(page.all('.week-towers button')[1]);
  assert.deepEqual(page.titles(), ['FGTS amanhã']);
  assert.equal(page.place(), '/tasks?show=2026-12-04');
  await page.click(page.button('Mostrar todas'));
  assert.equal(page.place(), '/tasks');
  await page.click(page.labelled('Atrasadas: 1'));
  assert.deepEqual(page.titles(), ['Matrícula atrasada']);
  await page.click(page.labelled('Atrasadas: 1'));
  assert.equal(page.titles().length, 6);
  assert.equal(page.reads.length, 2, 'Nenhuma volta ao servidor');
});

test('os endereços antigos continuam abrindo no lugar certo', async () => {
  for (const [url, titles] of [
    ['/tasks?view=overdue', ['Matrícula atrasada']],
    ['/tasks?view=important', ['Tabela de preços']],
    ['/tasks?view=day', ['Matrícula atrasada', 'Ligar hoje', 'Contrato no dia']],
    ['/tasks?view=social', ['Postar casa']],
    ['/tasks?client=9', ['FGTS amanhã']],
  ]) assert.deepEqual((await start({ url })).titles(), titles, url);
});

test('pesquisar procura no título e no cliente', async () => {
  const page = await start();
  await page.type(page.labelled('Pesquisar tarefas'), 'bruno');
  assert.deepEqual(page.titles(), ['FGTS amanhã']);
  await page.type(page.labelled('Pesquisar tarefas'), 'nada disso');
  assert.match(document.body.textContent, /Nenhuma tarefa com “nada disso”/);
});

test('linha rápida entende o dia escrito e grava com a pessoa certa', async () => {
  const page = await start();
  const input = page.labelled('Título da nova tarefa');
  await page.type(input, 'Ligar para o cartório amanhã');
  await page.click(page.button('Adicionar'));
  assert.deepEqual(page.writes, [['POST', '', { title: 'Ligar para o cartório', assigneeId: 1, dueDate: '2026-12-04' }]]);
  assert.equal(input.value, '');
  assert.ok(page.titles().includes('Ligar para o cartório'));
  assert.match(page.toasts.at(-1).message, /amanhã/);
});

test('marcar o dia pelo cartão grava só a data e pode ser desfeito', async () => {
  const page = await start();
  await page.click(page.labelled('Dia de Tabela de preços: sem prazo'));
  const friday = page.all('[role="dialog"] button').find(day => day.textContent.startsWith('sex'));
  await page.click(friday);
  assert.deepEqual(page.writes.at(-1), ['PATCH', '/5', { dueDate: '2026-12-04', version: 1 }]);
  assert.match(page.columns()[1], /^Próximos dias\s*2/);
  assert.equal(page.toasts.at(-1).message, 'Marcada para amanhã.');
  await page.undo();
  assert.deepEqual(page.writes.at(-1), ['PATCH', '/5', { dueDate: null, version: 2 }]);
  assert.match(page.columns()[2], /^Sem prazo\s*1/);
});

test('concluir tira o cartão; desfazer durante a saída mantém na tela', async () => {
  const page = await start();
  await page.click(page.labelled('Concluir Ligar hoje'));
  assert.deepEqual(page.writes.at(-1), ['PATCH', '/2', { status: 'DONE', version: 1 }]);
  await page.undo();
  await page.wait(500);
  assert.ok(page.titles().includes('Ligar hoje'), 'Desfeito antes do fim da animação');
  await page.click(page.labelled('Concluir Ligar hoje'));
  await page.wait(500);
  assert.ok(!page.titles().includes('Ligar hoje'));
  assert.match(page.columns()[0], /^Hoje\s*2/);
});

test('excluir pelo cartão oferece desfazer', async () => {
  const page = await start();
  await page.click(page.labelled('Ações de Tabela de preços'));
  await page.click(page.button('Excluir tarefa'));
  assert.deepEqual(page.writes.at(-1), ['PATCH', '/5', { remove: true, version: 1 }]);
  await page.wait(500);
  assert.ok(!page.titles().includes('Tabela de preços'));
  await page.undo();
  assert.deepEqual(page.writes.at(-1), ['PATCH', '/5', { restore: true, version: 2 }]);
  assert.ok(page.titles().includes('Tabela de preços'));
});

test('Equipe: uma coluna por pessoa, passar a tarefa pelo menu e abrir o quadro de alguém', async () => {
  const page = await start({ url: '/tasks?view=team' });
  assert.match(page.columns()[0], /Você Mesmo.*6 tarefas, 1 atrasada/, 'Com o mesmo atraso, quem tem mais tarefas vem na frente');
  assert.match(page.columns()[1], /Ana.*2 tarefas, 1 atrasada/);
  assert.ok(!page.columns().some(column => column.includes('Beto')), 'Pessoa inativa e sem tarefa não ocupa coluna');
  await page.click(page.labelled('Ações de Ligar hoje'));
  await page.click(page.all('[role="group"][aria-label="Passar para"] button').find(person => person.textContent.includes('Ana')));
  assert.deepEqual(page.writes.at(-1), ['PATCH', '/2', { assigneeId: 2, version: 1 }]);
  assert.equal(page.toasts.at(-1).message, 'Passada para Ana.');
  await page.click(page.all('.task-column-head button').find(name => name.textContent.includes('Ana')));
  assert.match(page.place(), /person=2/);
  assert.match(document.body.textContent, /Quadro de Ana/);
  assert.match(page.columns()[0], /^Hoje/);
  await page.click(page.button('Toda a equipe'));
  assert.equal(page.place(), '/tasks?view=team');
});

test('Concluídas: por dia, com a semana no topo e reabrir', async () => {
  const page = await start({ url: '/tasks?view=done' });
  const text = document.body.textContent;
  assert.match(text, /Hoje.*Assinatura no banco.*Ontem.*Postar vendido/s);
  assert.equal(page.towers().length, 7);
  await page.click(page.labelled('Reabrir Assinatura no banco'));
  assert.deepEqual(page.writes.at(-1), ['PATCH', '/20', { status: 'TODO', version: 1 }]);
});

test('painel: abre pelo cartão, grava só depois de Salvar e o endereço com ?task= abre direto', async () => {
  const page = await start({ url: '/tasks?task=5' });
  const title = page.all('[role="dialog"] textarea, [role="dialog"] input').find(field => field.value === 'Tabela de preços');
  assert.ok(title, 'A tarefa do endereço abre no painel');
  await page.type(title, 'Tabela de preços de janeiro');
  assert.equal(page.writes.length, 0);
  await page.click(page.button('Salvar'));
  const [method, path, body] = page.writes.at(-1);
  assert.deepEqual([method, path, body.title, body.version], ['PATCH', '/5', 'Tabela de preços de janeiro', 1]);
  assert.ok(page.titles().includes('Tabela de preços de janeiro'));
  assert.equal(page.all('[role="dialog"]').length, 0);
});

test('quem não é da administração não vê Equipe nem escolhe responsável', async () => {
  const page = await start({ role: 'CORRETOR', tasks: seed().filter(task => task.assigneeId === 1), url: '/tasks?view=team' });
  assert.equal(page.button('Equipe'), undefined);
  assert.equal(page.labelled('Responsável pela nova tarefa'), undefined);
  assert.match(page.columns()[0], /^Hoje/);
});

test('página vazia ensina o primeiro passo', async () => {
  const page = await start({ tasks: [] });
  assert.equal(page.cards().length, 0);
  assert.equal(page.towers().length, 8);
  assert.ok(page.labelled('Título da nova tarefa'));
});

test('voltar fecha a tarefa aberta e mantém o filtro; com algo digitado, pergunta antes', async () => {
  const page = await start({ url: '/tasks?show=late', before: ['/dashboard'] });
  const title = () => page.all('[aria-label="Título da tarefa"]')[0];
  await page.click(page.cards()[0].querySelector('button.min-w-0'));
  assert.equal(page.place(), '/tasks?show=late&task=1');
  assert.ok(title());
  assert.equal(page.reads.filter(path => path === '/1').length, 0, 'abre na hora, sem buscar de novo');
  await page.back();
  assert.equal(title(), undefined);
  assert.equal(page.place(), '/tasks?show=late');
  await page.forward();
  assert.ok(title(), 'avançar reabre');
  assert.equal(page.reads.filter(path => path === '/1').length, 1, 'com a tarefa buscada de novo');
  await page.type(title(), 'Outro título');
  await page.back();
  assert.ok(page.all('[role="alertdialog"]')[0].textContent.includes('As mudanças nesta tarefa ainda não foram salvas.'));
  await page.click(page.button('Continuar preenchendo'));
  assert.equal(title().value, 'Outro título');
  await page.click(page.labelled('Fechar detalhes'));
  assert.equal(title(), undefined, 'o X fecha direto');
  assert.equal(page.place(), '/tasks?show=late');
  await page.back();
  assert.equal(page.place(), '/dashboard');
});

test('voltar fecha a tarefa nova; quem volta de outra tela encontra a busca, e pelo menu ela começa limpa', async () => {
  const page = await start();
  await page.type(page.labelled('Pesquisar tarefas'), 'ligar');
  await page.click(page.button('Nova tarefa'));
  assert.equal(page.place(), '/tasks', 'a tarefa nova não tem endereço');
  await page.back();
  assert.equal(page.all('[aria-label="Título da tarefa"]').length, 0);
  await page.go('/clients');
  await page.back();
  assert.equal(page.labelled('Pesquisar tarefas').value, 'ligar');
  await page.go('/clients');
  await page.go('/tasks');
  assert.equal(page.labelled('Pesquisar tarefas').value, '');
});

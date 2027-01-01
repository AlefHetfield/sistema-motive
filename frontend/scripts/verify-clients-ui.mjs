// A página Clientes inteira, em um navegador simulado: o caminho, o quadro, a ficha, o cadastro e o que cada um grava.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openClients } from './clients-page-fixture.mjs';

const now = new Date('2026-12-31T15:00:00Z');
const ago = days => new Date(now.getTime() - days * 86400000).toISOString();
const day = value => `${value}T00:00:00.000Z`;
let serial = 0;
const client = (nome, status, more = {}) => ({ id: ++serial, nome, status, statusSince: ago(1), createdAt: ago(30), corretor: 'Bia', responsavel: 'Lia', modalidade: 'FGTS', valorFinanciado: 100000, venda: false, emEspera: false, ...more });
const active = () => [
  client('Ana Exemplo', 'Documentação Recebida', { cpf: '52998224725', cidade: 'Sumaré' }),
  client('Bento Exemplo', 'Aguardando Conformidade', { statusSince: ago(18), venda: true, comissaoEstimada: '6000.00', imovel: 'CA0001' }),
  client('Caio Exemplo', 'Assinando Contrato', { responsavel: 'Davi' }),
  client('Dora Exemplo', 'Aprovado', { emEspera: true, motivoEspera: 'Viagem', dataRetomada: day('2027-01-05'), statusSince: ago(40) }),
];
const signed = () => [
  client('Eva Exemplo', 'Assinado-Movido', { dataAssinaturaContrato: day('2026-12-20') }),
  client('Fred Exemplo', 'Assinado-Movido', { dataAssinaturaContrato: day('2026-11-20'), etapaPosAssinatura: 'Exigência', etapaPosAssinaturaEm: ago(5), remuneracaoPaga: true, venda: true }),
];
const archived = () => [client('Gil Exemplo', 'Arquivado', { dataAssinaturaContrato: day('2026-08-20'), etapaPosAssinatura: 'Garantia Conforme' })];
const everyone = () => [...active(), ...signed(), ...archived()];

const run = (name, options, check) => test(name, async () => {
  const page = await openClients({ now, clients: everyone(), ...options });
  try { await check(page); } finally { await page.close(); }
});
const alertOf = element => element.dataset.state;

run('a lista mostra cada cliente na régua, do mais perto da assinatura ao mais longe', {}, async page => {
  assert.deepEqual(page.names(), ['Caio Exemplo', 'Bento Exemplo', 'Ana Exemplo', 'Dora Exemplo']);
  assert.deepEqual(page.phases(), ['Cadastro: 2 clientes', 'Engenharia: 0 clientes', 'FGTS e fichas: 0 clientes', 'Conformidade: 1 cliente, 1 parado', 'Contrato: 1 cliente']);
  assert.equal(alertOf(page.lane('Bento')), 'alert');
  assert.match(page.lane('Bento').textContent, /Aguardando Conformidade.*há 18 dias/);
  assert.equal(alertOf(page.lane('Dora')), 'waiting');
  assert.match(page.lane('Dora').textContent, /Aprovado.*Viagem\. Retomar em 05\/01\/2027/);
  assert.equal(page.tip('Dora'), null, 'em espera, a barra não se mexe');
  assert.match(page.totals(), /4 clientes.*R\$\s400\.000,00.*R\$\s3\.200,00.*R\$\s6\.000,00/);
  assert.equal(page.tab('Assinados').textContent, 'Assinados 2');
});

run('puxar a ponta da barra muda a etapa, e desfazer devolve tudo', {}, async page => {
  const id = page.page.database.find(item => item.nome.startsWith('Bento')).id;
  await page.pull('Bento', 8);
  assert.deepEqual(page.writes, [{ id, status: 'Aguardando Reserva' }], 'grava só a etapa');
  assert.match(page.lane('Bento').textContent, /Aguardando Reserva.*desde hoje/);
  assert.equal(page.toasts.at(-1).message, 'Bento Exemplo passou para Aguardando Reserva.');
  assert.equal(page.all('[role="dialog"]').length, 0, 'o clique de quem soltou não abre a lista de etapas');
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.deepEqual(page.writes.at(-1), { id, status: 'Aguardando Conformidade' });
  assert.equal(page.stage('Bento'), 'Aguardando Conformidade');
  assert.deepEqual(page.names(), ['Caio Exemplo', 'Bento Exemplo', 'Ana Exemplo', 'Dora Exemplo']);
});

run('quem muda de etapa fica no lugar até a lista ser reordenada', {}, async page => {
  await page.pull('Ana', 12);
  assert.equal(page.stage('Ana'), 'Assinando Contrato');
  assert.deepEqual(page.names().slice(0, 3), ['Caio Exemplo', 'Bento Exemplo', 'Ana Exemplo']);
  await page.click(page.tab('Assinados'));
  await page.click(page.tab('Ativos'));
  assert.deepEqual(page.names().slice(0, 3), ['Caio Exemplo', 'Ana Exemplo', 'Bento Exemplo']);
});

run('Esc e soltar no mesmo lugar não gravam nada', {}, async page => {
  await page.pull('Bento', 3, { drop: false });
  assert.match(page.lane('Bento').textContent, /Engenharia Solicitada/, 'durante o arrasto, o nome da etapa acompanha');
  await page.key('Escape');
  assert.equal(page.stage('Bento'), 'Aguardando Conformidade');
  await page.pull('Bento', 10);
  assert.equal(page.writes.length, 0);
});

run('clicar na ponta ou no nome da etapa mostra todas, por fase', {}, async page => {
  await page.click(page.tip('Bento'));
  assert.equal(page.dialog().querySelector('[aria-pressed="true"]').textContent, 'Aguardando Conformidade');
  await page.click('Inconforme');
  assert.equal(page.writes.at(-1).status, 'Inconforme');
  assert.equal(page.dialog(), undefined);
  await page.click('Ações de Bento Exemplo');
  await page.click('Passar para Enviando para Conformidade');
  assert.equal(page.writes.at(-1).status, 'Enviando para Conformidade');
});

run('o próximo passo fica a um clique', {}, async page => {
  await page.click('Passar Ana Exemplo para Aprovado');
  assert.equal(page.writes.at(-1).status, 'Aprovado');
  assert.ok(page.labelled('Passar Ana Exemplo para Solicitando Engenharia'));
});

run('só quem está na última etapa conclui, e a data vai junto', {}, async page => {
  await page.pull('Bento', 14);
  assert.equal(page.writes.at(-1).status, 'Assinando Contrato', 'os outros param na última etapa');
  await page.pull('Caio', 13);
  assert.match(page.dialog().textContent, /Concluir processo.*Caio Exemplo/);
  await page.type(document.querySelector('#signature-date'), '30/12/2026');
  await page.submit(page.dialog());
  const { id } = page.page.database.find(item => item.nome.startsWith('Caio'));
  assert.deepEqual(page.writes.at(-1), { id, status: 'Assinado-Movido', dataAssinaturaContrato: day('2026-12-30') });
  assert.equal(page.dialog(), undefined);
  assert.equal(page.tab('Assinados').textContent, 'Assinados 3');
});

run('se o servidor recusa, a barra volta e o motivo aparece', {}, async page => {
  page.page.refusal = 'Etapa recusada.';
  await page.pull('Bento', 2);
  assert.equal(page.stage('Bento'), 'Aguardando Conformidade');
  assert.match(page.lane('Bento').textContent, /há 18 dias/);
  assert.deepEqual(page.toasts.map(item => [item.type, item.message]), [['error', 'A etapa não mudou: Etapa recusada.']]);
});

run('duas mudanças seguidas são gravadas em ordem, e uma releitura não apaga nenhuma', {}, async page => {
  page.hold();
  await page.pull('Ana', 1);
  await page.pull('Ana', 2);
  assert.deepEqual(page.writes.map(item => item.status), ['Aprovado'], 'a segunda espera a primeira');
  page.advance(60000);
  await page.focus();
  assert.equal(page.page.requests, 1, 'não relê a lista no meio de uma gravação');
  await page.release();
  assert.deepEqual(page.writes.map(item => item.status), ['Aprovado', 'Solicitando Engenharia']);
  assert.equal(page.stage('Ana'), 'Solicitando Engenharia');
  await page.focus();
  assert.equal(page.page.requests, 2);
});

run('busca, atalhos, fases e filtros se somam, e "Limpar tudo" desfaz', {}, async page => {
  const search = document.querySelector('input[type="search"], input[placeholder*="CPF"]');
  await page.type(search, 'bento');
  assert.deepEqual(page.names(), ['Bento Exemplo']);
  await page.type(search, '529982');
  assert.deepEqual(page.names(), ['Ana Exemplo']);
  await page.type(search, '');
  await page.click(page.quick('Parados'));
  assert.deepEqual(page.names(), ['Bento Exemplo']);
  await page.click(page.phase('Cadastro'));
  assert.match(document.body.textContent, /Nenhum cliente com estes filtros/);
  await page.click('Limpar tudo');
  assert.equal(page.names().length, 4);
  await page.click(page.phase('Cadastro'));
  assert.deepEqual(page.names(), ['Ana Exemplo', 'Dora Exemplo']);
  assert.match(page.totals(), /2 de 4 clientes/);
  await page.click(page.phase('Cadastro'));
  await page.click(page.all('button').find(element => element.textContent.startsWith('Filtros')));
  await page.type(page.dialog().querySelector('select[aria-label="Responsável"]'), 'Davi');
  await page.click('Pronto');
  assert.deepEqual(page.names(), ['Caio Exemplo']);
});

run('a soma leva às vendas em que falta a comissão', { url: '/clients?tab=signed' }, async page => {
  await page.click('1 a informar');
  assert.deepEqual(page.names(), ['Fred Exemplo']);
  assert.match(document.body.textContent, /Venda.*Comissão a completar/);
  assert.equal(page.button('1 a informar'), undefined, 'já filtrado, o número é só um número');
});

run('em espera: colocar com motivo e retomar', {}, async page => {
  await page.click('Ações de Dora Exemplo');
  await page.click('Retomar atendimento');
  assert.deepEqual(Object.keys(page.writes.at(-1)), ['id', 'emEspera']);
  assert.equal(page.writes.at(-1).emEspera, false);
  assert.ok(page.tip('Dora'));
  await page.click('Ações de Ana Exemplo');
  await page.click('Colocar em espera');
  assert.match(page.dialog().textContent, /Ana Exemplo/);
});

run('os assinados ficam por mês, com o que falta receber', { url: '/clients?tab=signed' }, async page => {
  assert.equal(page.place(), '/clients', 'o endereço é limpo depois de usado');
  assert.deepEqual(page.all('[data-client-list] section').map(section => section.getAttribute('aria-label')), ['Dezembro de 2026', 'Novembro de 2026']);
  assert.match(page.lane('Eva').textContent, /Assinado.*há 11 dias/);
  assert.equal(alertOf(page.lane('Fred')), 'alert');
  const payment = name => page.all('[role="switch"]').find(element => element.getAttribute('aria-label').startsWith(name));
  assert.match(payment('Remuneração de Eva Exemplo').textContent, /R\$\s800$/);
  assert.equal(payment('Comissão de Fred Exemplo').textContent, 'Comissãoa informar');
  const paid = payment('Remuneração de Eva Exemplo');
  assert.equal(paid.getAttribute('aria-checked'), 'false');
  await page.click(paid);
  assert.equal(page.writes.at(-1).remuneracaoPaga, true);
  assert.equal(payment('Remuneração de Eva Exemplo').getAttribute('aria-checked'), 'true');
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.equal(page.writes.at(-1).remuneracaoPaga, false);
  assert.equal(payment('Comissão de Eva Exemplo'), undefined, 'sem venda não há comissão');
  await page.pull('Eva', 1);
  assert.deepEqual(Object.keys(page.writes.at(-1)), ['id', 'etapaPosAssinatura']);
  assert.equal(page.writes.at(-1).etapaPosAssinatura, 'Em Registro');
  await page.pull('Eva', 0);
  assert.equal(page.writes.at(-1).etapaPosAssinatura, null);
});

run('arquivar e restaurar pedem confirmação', { url: '/clients?tab=signed' }, async page => {
  await page.click('Ações de Fred Exemplo');
  await page.click('Arquivar');
  assert.equal(page.writes.length, 0);
  await page.click(page.button('Arquivar', page.dialog()));
  assert.equal(page.writes.at(-1).status, 'Arquivado');
  await page.click(page.tab('Arquivados'));
  assert.deepEqual(page.names(), ['Fred Exemplo', 'Gil Exemplo']);
  await page.click('Restaurar Gil Exemplo');
  await page.click(page.button('Voltar para Assinados', page.dialog()));
  assert.equal(page.writes.at(-1).status, 'Assinado-Movido');
  assert.deepEqual(page.names(), ['Fred Exemplo']);
});

run('a ficha passa de um cliente a outro e avança a etapa', {}, async page => {
  await page.click(page.row('Bento').querySelector('.path-side'));
  const sheet = () => page.drawer('client-sheet');
  const title = () => document.querySelector('#client-sheet-title').textContent;
  assert.equal(title(), 'Bento Exemplo');
  assert.match(sheet().textContent, /2 de 4/);
  assert.match(sheet().textContent, /Comissão líquida estimada\s*R\$\s6\.000,00/);
  await page.click(page.button('Passar para Conforme - Ag. Contrato', sheet()));
  assert.equal(page.writes.at(-1).status, 'Conforme - Ag. Contrato');
  await page.click('Próximo cliente');
  assert.equal(title(), 'Ana Exemplo');
  await page.click('Cliente anterior');
  await page.click('Cliente anterior');
  assert.equal(title(), 'Caio Exemplo');
  assert.ok(page.labelled('Cliente anterior').disabled);
  assert.ok(page.button('Concluir o processo', sheet()));
});

// O clique de verdade deixa o foco no botão; o do navegador simulado, não. A ficha recebe o foco no quadro seguinte ao que abre.
const openMenu = async (page, label) => {
  await page.perform(() => new Promise(resolve => window.requestAnimationFrame(resolve)));
  const button = page.all('[aria-haspopup="dialog"]', page.drawer('client-sheet')).find(element => element.getAttribute('aria-label').startsWith(label));
  button.focus();
  await page.click(button);
  return button;
};
const menu = () => document.querySelector('[data-popover]');

run('Esc num menu da ficha fecha só o menu; outro Esc fecha a ficha', {}, async page => {
  await page.click('Bento Exemplo');
  for (const label of ['Ações de', 'Etapa']) {
    const button = await openMenu(page, label);
    assert.ok(menu().contains(document.activeElement), `${label}: o foco entra no menu`);
    await page.key('Escape');
    assert.equal(menu(), null);
    assert.ok(page.drawer('client-sheet'), `${label}: a ficha continua aberta`);
    assert.ok(document.activeElement === button, `${label}: o foco volta ao botão`);
  }
  await openMenu(page, 'Ações de');
  document.activeElement.blur();
  await page.key('Escape');
  assert.ok(!menu() && page.drawer('client-sheet'), 'também depois de clicar num texto do menu');
  await page.key('Escape');
  assert.equal(page.drawer('client-sheet'), null);
});

run('no toque, abrir um menu não mexe no foco, para o teclado não abrir nem fechar sozinho', { mobile: true }, async page => {
  window.matchMedia = query => ({ matches: query === '(pointer: coarse)', addEventListener() {}, removeEventListener() {} });
  await page.click('Bento Exemplo');
  const button = await openMenu(page, 'Ações de');
  assert.ok(menu() && document.activeElement === button);
  await page.key('Escape');
  assert.ok(!menu() && page.drawer('client-sheet'));
});

// O tempo na etapa que só aparece com o mouse na linha.
const quiet = (page, name) => page.lane(name).querySelector('[data-quiet]')?.textContent;

run('o tempo na etapa fica discreto até o segundo dia, menos na ordem por tempo', {}, async page => {
  assert.equal(quiet(page, 'Ana'), 'há 1 dia');
  assert.equal(quiet(page, 'Bento'), undefined);
  await page.click('Ordenar: Mais perto da assinatura');
  await page.click('Há mais tempo na etapa');
  assert.equal(quiet(page, 'Ana'), undefined);
  assert.match(page.lane('Ana').textContent, /há 1 dia/);
});

run('no celular, a lista só diz o tempo que importa, e a ficha diz sempre', { mobile: true }, async page => {
  assert.doesNotMatch(page.row('Ana').textContent, /há 1 dia/);
  assert.match(page.row('Bento').textContent, /há 18 dias/);
  await page.click('Ana Exemplo');
  assert.match(page.drawer('client-sheet').textContent, /há 1 dia/);
});

run('"Informar valor" abre a ficha já no campo, e a lista mostra o que foi salvo', { clients: [client('Ana Exemplo', 'Aprovado', { valorFinanciado: null, imovel: 'CA0001' })], before: ['/dashboard'] }, async page => {
  const input = () => page.drawer('client-sheet').querySelector('input[aria-label="Valor financiado"]');
  await page.click('Informar valor de Ana Exemplo');
  assert.equal(page.place(), '/clients?client=' + page.page.database[0].id);
  assert.ok(document.activeElement === input());
  await page.type(input(), '25000000');
  await page.submit(input().closest('form'));
  assert.equal(page.writes.at(-1).valorFinanciado, 250000);
  assert.match(page.row('Ana').textContent, /R\$\s250\.000/);
  await page.click(page.tab('Documentos'));
  await page.click(page.tab('Ficha'));
  assert.equal(input(), null, 'preenchido, o campo não abre de novo');
  await page.back();
  assert.equal(page.place(), '/clients');
  await page.click('Ana Exemplo');
  assert.equal(input(), null);
});

run('"Informar imóvel" abre a escolha do imóvel; outro cliente da ficha abre sem campo nenhum', {}, async page => {
  const choice = () => page.drawer('client-sheet').querySelector('[aria-label="Origem do imóvel"]');
  assert.match(page.row('Ana').textContent, /Informar imóvel\s*em Sumaré/);
  assert.equal(page.labelled('Informar imóvel de Bento Exemplo'), undefined, 'quem já tem imóvel não precisa');
  await page.click('Informar imóvel de Caio Exemplo');
  assert.ok(choice());
  await page.click('Próximo cliente');
  await page.click('Próximo cliente');
  assert.equal(document.querySelector('#client-sheet-title').textContent, 'Ana Exemplo');
  assert.equal(choice(), null);
});

run('quem não vê valores não é chamado a informar o valor', { role: 'ASSISTENTE', clients: [client('Ana Exemplo', 'Aprovado', { valorFinanciado: null })] }, async page => {
  assert.equal(page.labelled('Informar valor de Ana Exemplo'), undefined);
  assert.ok(page.labelled('Informar imóvel de Ana Exemplo'));
});

run('no Quadro, "Informar imóvel" também abre a ficha no campo', { view: 'board' }, async page => {
  await page.click('Informar imóvel de Ana Exemplo');
  assert.ok(page.drawer('client-sheet').querySelector('[aria-label="Origem do imóvel"]'));
});

run('as observações se escrevem na ficha', {}, async page => {
  await page.click('Ana Exemplo');
  await page.click('Escrever');
  await page.type(page.drawer('client-sheet').querySelector('textarea'), '  Prefere contato à tarde ');
  page.page.refusal = 'Sem conexão.';
  await page.click('Salvar');
  assert.equal(page.drawer('client-sheet').querySelector('textarea').value, '  Prefere contato à tarde ', 'o texto não se perde');
  page.page.refusal = '';
  await page.click('Salvar');
  assert.equal(page.writes.at(-1).observacoes, 'Prefere contato à tarde');
  assert.match(page.drawer('client-sheet').textContent, /Prefere contato à tarde/);
});

const history = [
  { id: 2, action: 'status_changed', statusAntes: 'Documentação Recebida', statusDepois: 'Aprovado', createdAt: ago(3), userName: 'Lia' },
  { id: 1, action: 'created', statusDepois: 'Documentação Recebida', createdAt: ago(12), userName: 'Davi' },
];
test('documentos e histórico ficam nas abas da ficha', async () => {
  const clients = [client('Hugo Exemplo', 'Aprovado')];
  const [{ id }] = clients;
  const page = await openClients({ now, clients, url: `/clients?client=${id}`, activities: { [id]: history }, contracts: { [id]: [{ id: 5, buyerName: 'Hugo Exemplo', propertyValue: 200000, financed: 150000, createdAt: ago(2), createdByName: 'Lia', contractData: {} }] } });
  try {
    assert.equal(document.querySelector('#client-sheet-title').textContent, 'Hugo Exemplo', 'o endereço abre a ficha');
    assert.equal(page.place(), `/clients?client=${id}`, 'e continua nele enquanto a ficha está aberta');
    const panel = () => document.querySelector('#client-panel').textContent;
    assert.equal(document.querySelector('#client-tab-documents').textContent, 'Documentos1');
    await page.click(document.querySelector('#client-tab-documents'));
    assert.match(panel(), /R\$\s200\.000,00/);
    await page.click(document.querySelector('#client-tab-history'));
    assert.match(panel(), /Passou para Aprovado.*9 dias em Documentação Recebida.*Cliente cadastrado/);
  } finally { await page.close(); }
});

run('quem vem de Interessados começa com os dados preenchidos e encerra o interessado ao salvar', { url: '/clients?new=1', state: { lead: { leadId: 12, nome: 'Rui Exemplo', corretor: 'Bia', cidade: 'Sumaré', telefone: '19999990001', observacoes: 'Procura: Casa' } } }, async page => {
  const form = page.drawer('client-form');
  assert.match(form.textContent, /Os dados vieram de Interessados\. Ao salvar, Rui Exemplo passa para Viraram clientes\./);
  assert.equal(form.querySelector('#nome').value, 'Rui Exemplo');
  await page.submit(form);
  const { leadId, nome, corretor, cidade, telefone, observacoes, status } = page.writes[0];
  assert.deepEqual({ leadId, nome, corretor, cidade, telefone, observacoes, status }, { leadId: 12, nome: 'Rui Exemplo', corretor: 'Bia', cidade: 'Sumaré', telefone: '19999990001', observacoes: 'Procura: Casa', status: 'Documentação Recebida' });
  assert.equal(page.place(), '/clients');
  await page.click('Novo cliente');
  assert.equal(page.drawer('client-form').querySelector('#nome').value, '', 'o próximo cadastro começa vazio');
  await page.type(page.drawer('client-form').querySelector('#nome'), 'Sara Exemplo');
  assert.ok(!page.drawer('client-form').textContent.includes('Interessados'));
});

run('cadastrar avisa do CPF repetido e guarda o que foi digitado se der erro', { url: '/clients?new=1' }, async page => {
  const field = id => document.getElementById(id);
  const form = page.drawer('client-form');
  await page.type(field('nome'), '  Iara Exemplo ');
  await page.type(field('corretor'), 'Bia');
  await page.type(field('cpf'), '52998224725');
  assert.equal(field('cpf').value, '529.982.247-25');
  assert.match(form.textContent, /Ana Exemplo já tem este CPF, em Ativos \(Documentação Recebida\)/);
  await page.type(field('cpf'), '52998224726');
  assert.match(form.textContent, /não conferem/);
  await page.type(field('cpf'), '11144477735');
  assert.doesNotMatch(form.textContent, /não conferem|já tem este CPF/);
  await page.type(field('valorFinanciado'), '15000050');
  page.page.refusal = 'Servidor ocupado.';
  await page.submit(form);
  assert.match(form.textContent, /Servidor ocupado\./);
  assert.equal(field('nome').value, '  Iara Exemplo ');
  page.page.refusal = '';
  await page.submit(form);
  const saved = page.writes.at(-1);
  assert.deepEqual([saved.nome, saved.status, saved.cpf, saved.valorFinanciado, 'id' in saved], ['Iara Exemplo', 'Documentação Recebida', '11144477735', 150000.5, false]);
  assert.equal(page.drawer('client-form'), null);
  assert.ok(page.names().includes('Iara Exemplo'));
});

run('editar não mexe na etapa', {}, async page => {
  await page.click('Ações de Bento Exemplo');
  await page.click('Editar cadastro');
  await page.type(document.getElementById('cidade'), 'Campinas');
  await page.submit(page.drawer('client-form'));
  assert.equal(page.writes.at(-1).cidade, 'Campinas');
  assert.ok(!('status' in page.writes.at(-1)) && !('etapaPosAssinatura' in page.writes.at(-1)));
});

run('excluir manda para a lixeira depois de confirmar', {}, async page => {
  await page.click('Ações de Ana Exemplo');
  await page.click('Excluir cliente');
  assert.deepEqual(page.page.removed, []);
  await page.click(page.all('button', page.dialog()).find(element => /lixeira|excluir/i.test(element.textContent)));
  assert.equal(page.page.removed.length, 1);
  assert.ok(!page.names().includes('Ana Exemplo'));
});

run('no quadro, o cartão vai para qualquer etapa, mesmo vazia', { view: 'board' }, async page => {
  const stages = () => page.all('[data-stage]').map(element => element.dataset.stage);
  assert.deepEqual(stages(), ['Documentação Recebida', 'Aprovado', 'Aguardando Conformidade', 'Assinando Contrato'], 'parado, só as etapas com alguém');
  await page.carry('Bento', 'Engenharia Solicitada');
  assert.equal(page.writes.at(-1).status, 'Engenharia Solicitada');
  assert.ok(!stages().includes('Aguardando Conformidade'));
  await page.carry('Caio', '__assinar');
  assert.match(page.dialog().textContent, /Concluir processo/);
  assert.equal(page.writes.length, 1, 'assinar passa pela data');
});

run('só quem está na última etapa pode ser levado para a assinatura', { view: 'board' }, async page => {
  await assert.rejects(page.carry('Ana', '__assinar'), /a etapa __assinar/);
});

run('assistente não vê valores em lugar nenhum', { role: 'ASSISTENTE' }, async page => {
  const quiet = () => assert.doesNotMatch(document.body.textContent, /R\$|Remuneração|Comissão|A receber|Financiamento/);
  quiet();
  await page.click(page.tab('Assinados'));
  quiet();
  await page.click('Eva Exemplo');
  quiet();
});

run('no celular a lista vira cartões, sem o quadro', { mobile: true, view: 'board' }, async page => {
  assert.equal(page.all('[data-stage]').length, 0);
  assert.equal(page.button('Quadro'), undefined);
  assert.equal(page.all('.lane-mini').length, 4);
  await page.click('Etapa de Ana Exemplo: Documentação Recebida. Mudar');
  await page.click('Aprovado');
  assert.equal(page.writes.at(-1).status, 'Aprovado');
});

run('os atalhos do Dashboard chegam filtrados', { url: '/clients?fase=4' }, async page => {
  assert.deepEqual(page.names(), ['Bento Exemplo']);
  assert.equal(page.phase('Conformidade').getAttribute('aria-pressed'), 'true');
  assert.equal(page.place(), '/clients');
});

run('uma ficha que não existe mais avisa', { url: '/clients?client=99999' }, async page => {
  assert.equal(page.toasts.at(-1).type, 'info');
  assert.equal(page.drawer('client-sheet'), null);
});

run('sem servidor, a página diz o que houve, sem números, e tenta de novo', { failure: 'Servidor fora do ar.' }, async page => {
  assert.match(document.body.textContent, /Não foi possível abrir os clientes.*Servidor fora do ar\./);
  assert.equal(page.phase('Cadastro').textContent.trim(), 'CadastroCadastro');
  assert.equal(page.quick('Parados').textContent, 'Parados');
  page.page.failure = '';
  await page.click('Tentar de novo');
  assert.equal(page.names().length, 4);
  page.page.failure = 'Sem conexão.';
  page.advance(60000);
  await page.focus();
  assert.equal(page.names().length, 4, 'a lista que já estava na tela continua');
  assert.match(document.querySelector('[role="alert"]').textContent, /A lista pode estar desatualizada: Sem conexão\./);
});

run('sem nenhum cliente, convida a cadastrar', { clients: [] }, async page => {
  await page.click(page.all('button').find(element => element.textContent === 'Novo cliente' && element.closest('[data-client-list]') === null));
  assert.ok(page.drawer('client-form'));
});

// O "voltar" do celular -----------------------------------------------------------
const sheetName = () => document.querySelector('#client-sheet-title')?.textContent ?? null;
const field = id => document.getElementById(id);
const from = { before: ['/dashboard'] };

run('voltar fecha só a ficha, e a lista continua filtrada', from, async page => {
  await page.click(page.quick('Parados'));
  await page.click('Bento Exemplo');
  assert.equal(sheetName(), 'Bento Exemplo');
  await page.back();
  assert.equal(sheetName(), null);
  assert.equal(page.place(), '/clients');
  assert.deepEqual(page.names(), ['Bento Exemplo']);
  await page.back();
  assert.equal(page.place(), '/dashboard', 'sem nada aberto, volta para a tela anterior');
});

run('voltar fecha uma camada de cada vez', from, async page => {
  await page.click('Caio Exemplo');
  await page.click('Concluir o processo');
  assert.match(page.dialog().textContent, /Concluir processo/);
  await page.back();
  assert.ok(!/Data da assinatura/.test(document.body.textContent));
  assert.equal(sheetName(), 'Caio Exemplo');
  await page.click('Editar cadastro');
  assert.ok(page.drawer('client-form'));
  await page.back();
  assert.equal(page.drawer('client-form'), null, 'sem nada digitado, não pergunta');
  assert.equal(sheetName(), 'Caio Exemplo');
  await page.back();
  assert.equal(page.place(), '/clients');
});

run('fechar pelo botão não deixa sobra no histórico, nem com dois toques', from, async page => {
  await page.click('Ana Exemplo');
  await page.click('Próximo cliente');
  const close = page.labelled('Fechar');
  await page.perform(() => { close.click(); close.click(); });
  assert.equal(page.place(), '/clients');
  await page.back();
  assert.equal(page.place(), '/dashboard');
});

run('voltar com o cadastro pela metade pergunta antes de descartar', { ...from, url: '/clients' }, async page => {
  await page.click('Novo cliente');
  await page.type(field('nome'), 'Iara Modelo');
  await page.back();
  assert.match(page.dialog().textContent, /Descartar o que você digitou\?/);
  await page.click('Continuar preenchendo');
  assert.equal(field('nome').value, 'Iara Modelo');
  await page.back();
  assert.match(page.dialog().textContent, /Descartar/, 'pergunta de novo');
  await page.click('Descartar');
  assert.equal(page.drawer('client-form'), null);
  assert.equal(page.place(), '/clients');
  await page.back();
  assert.equal(page.place(), '/dashboard');
});

run('sair pelo menu com o cadastro pela metade também pergunta; cancelar fecha direto', from, async page => {
  await page.click('Novo cliente');
  await page.type(field('nome'), 'Iara Modelo');
  await page.go('/agenda');
  assert.match(page.dialog().textContent, /Descartar/);
  await page.click('Continuar preenchendo');
  assert.equal(field('nome').value, 'Iara Modelo');
  await page.click('Cancelar');
  assert.equal(page.drawer('client-form'), null);
  await page.go('/agenda');
  assert.equal(page.place(), '/agenda');
});

run('a ficha aberta pelo Dashboard fecha para a lista, e voltar leva ao Dashboard', { ...from, clients: [client('Hugo Exemplo', 'Aprovado', { id: 700 })], url: '/clients?client=700' }, async page => {
  assert.equal(sheetName(), 'Hugo Exemplo');
  await page.click('Fechar');
  assert.equal(page.place(), '/clients');
  assert.equal(sheetName(), null);
  await page.back();
  assert.equal(page.place(), '/dashboard');
});

run('ir da ficha para o contrato e voltar encontra a mesma ficha, na mesma parte', from, async page => {
  await page.click(page.quick('Parados'));
  await page.click('Bento Exemplo');
  await page.click(field('client-tab-documents'));
  await page.click('Novo contrato');
  assert.equal(page.place(), '/contract-generator');
  await page.back();
  assert.equal(sheetName(), 'Bento Exemplo');
  assert.equal(field('client-tab-documents').getAttribute('aria-selected'), 'true');
  await page.back();
  assert.deepEqual(page.names(), ['Bento Exemplo']);
});

run('a tela volta como ficou: aba, busca, filtros e ordem', from, async page => {
  await page.click(page.tab('Assinados'));
  await page.type(document.querySelector('input[placeholder*="CPF"]'), 'fred');
  await page.click('Ordenar: Assinatura mais recente');
  await page.click('Nome');
  await page.go('/agenda');
  await page.go('/clients');
  assert.equal(page.tab('Assinados').getAttribute('aria-selected'), 'true');
  assert.deepEqual(page.names(), ['Fred Exemplo']);
  assert.ok(page.labelled('Ordenar: Nome'));
  await page.go('/clients?tab=active');
  assert.deepEqual(page.names().length, 4, 'o que outra tela pede vale mais do que estava guardado');
});

run('o que outra pessoa deixou nesta janela não aparece', { saved: { 'motive-clients-list': JSON.stringify({ userId: 2, tab: 'signed', query: 'fred' }) } }, async page => {
  assert.equal(page.names().length, 4);
});

run('se a gravação termina depois de voltar, nada mais se fecha', from, async page => {
  await page.click('Caio Exemplo');
  await page.click('Concluir o processo');
  page.hold();
  await page.type(field('signature-date'), '30/12/2026');
  await page.submit(page.dialog());
  await page.back();
  await page.release();
  assert.equal(page.writes.at(-1).status, 'Assinado-Movido');
  assert.equal(sheetName(), 'Caio Exemplo');
});

run('excluir pela ficha volta para a lista, e desfazer traz de volta', from, async page => {
  const sheet = () => page.drawer('client-sheet');
  await page.click('Ana Exemplo');
  await page.click(page.all('[aria-label="Ações de Ana Exemplo"]', sheet())[0]);
  await page.click('Excluir cliente');
  await page.click('Mover para a lixeira');
  await page.perform(() => {});
  assert.equal(sheetName(), null);
  assert.equal(page.place(), '/clients');
  assert.deepEqual(page.toasts.map(item => item.type), ['success'], 'sem o aviso de cliente que não existe');
  await page.perform(() => page.toasts.at(-1).action.onClick());
  await page.click('Ana Exemplo');
  assert.equal(sheetName(), 'Ana Exemplo');
});

run('depois de cadastrar, "Abrir ficha" leva ao cliente novo, e voltar volta para a lista', from, async page => {
  await page.click('Novo cliente');
  await page.type(field('nome'), 'Iara Modelo');
  await page.type(field('corretor'), 'Bia');
  await page.submit(page.drawer('client-form'));
  assert.equal(page.place(), '/clients');
  await page.perform(() => page.toasts.at(-1).action.onClick());
  assert.equal(sheetName(), 'Iara Modelo');
  assert.equal(page.drawer('client-form'), null);
  await page.back();
  assert.equal(page.place(), '/clients');
  await page.back();
  assert.equal(page.place(), '/dashboard');
});

// WhatsApp, preencher na ficha e cadastro incompleto -----------------------------------
run('o que falta se preenche na própria ficha', {}, async page => {
  await page.click('Bento Exemplo');
  const sheet = () => page.drawer('client-sheet');
  await page.click('Preencher WhatsApp');
  const input = () => sheet().querySelector('input[aria-label="WhatsApp"]');
  await page.type(input(), '9999');
  await page.submit(input().closest('form'));
  assert.match(sheet().textContent, /Complete o número com o DDD\./);
  await page.type(input(), '19999990002');
  page.page.refusal = 'Sem conexão.';
  await page.submit(input().closest('form'));
  assert.equal(input().value, '(19) 99999-0002', 'o número não se perde');
  assert.match(sheet().textContent, /Sem conexão\./);
  page.page.refusal = '';
  await page.submit(input().closest('form'));
  assert.deepEqual(Object.entries(page.writes.at(-1)).slice(1), [['telefone', '19999990002']], 'grava só o campo');
  assert.ok(page.all('a', sheet()).some(element => element.textContent === '(19) 99999-0002' && element.href.endsWith('/5519999990002')));
  await page.click('Preencher Cidade');
  await page.click('Sumaré');
  assert.equal(page.writes.at(-1).cidade, 'Sumaré', 'um nome já usado grava com um toque');
  await page.click('Preencher CPF');
  await page.type(sheet().querySelector('input[aria-label="CPF"]'), '52998224725');
  assert.match(sheet().textContent, /Ana Exemplo já tem este CPF\./);
  await page.key('Escape');
  assert.ok(sheet(), 'Esc fecha o campo, não a ficha');
  assert.ok(page.labelled('Preencher CPF'));
});

run('o imóvel se escolhe do mapa na ficha', { properties: [{ id: 31, code: 'CA0031', neighborhood: 'Jardim Um', city: 'Sumaré', price: 300000 }] }, async page => {
  await page.click('Caio Exemplo');
  await page.click('Preencher Imóvel');
  await page.click(page.button('Salvar', page.drawer('client-sheet')));
  assert.match(page.drawer('client-sheet').textContent, /Escolha um imóvel\./);
  await page.type(page.drawer('client-sheet').querySelector('select[aria-label="Imóvel do cliente"]'), '31');
  await page.click(page.button('Salvar', page.drawer('client-sheet')));
  const { id, ...patch } = page.writes.at(-1);
  assert.ok(id);
  assert.deepEqual(patch, { propertyId: 31, imovel: 'CA0031 - Jardim Um', cidade: 'Sumaré' });
});

run('"Cadastro incompleto" mostra quem está sem imóvel, valor ou responsável', { clients: [
  client('Ana Exemplo', 'Aprovado', { imovel: 'CA0001' }), client('Bento Exemplo', 'Aprovado', { imovel: 'CA0002', valorFinanciado: null }),
  client('Caio Exemplo', 'Aprovado'), client('Dora Exemplo', 'Aprovado', { propertyId: 4, responsavel: ' ' }),
] }, async page => {
  assert.equal(page.quick('Cadastro incompleto').textContent, 'Cadastro incompleto3');
  await page.click(page.quick('Cadastro incompleto'));
  assert.deepEqual(page.names(), ['Bento Exemplo', 'Caio Exemplo', 'Dora Exemplo']);
});

run('o assistente não é cobrado pelo valor que não vê', { role: 'ASSISTENTE', clients: [client('Ana Exemplo', 'Aprovado', { imovel: 'CA0001', valorFinanciado: null }), client('Caio Exemplo', 'Aprovado')] }, async page => {
  await page.click(page.quick('Cadastro incompleto'));
  assert.deepEqual(page.names(), ['Caio Exemplo']);
  assert.equal(page.quick('Cadastro incompleto').title, 'Sem imóvel ou responsável');
});

run('cadastrar avisa quando já existe um nome parecido', { url: '/clients?new=1', clients: [client('Luiz Carlos Modelo', 'Aprovado', { imovel: 'CA0001' }), client('Bia Exemplo', 'Aprovado')] }, async page => {
  await page.type(field('nome'), 'luis modelo');
  assert.match(page.drawer('client-form').textContent, /Nome parecido.*Luiz Carlos Modelo, em Ativos \(Aprovado, CA0001\)/);
  await page.type(field('nome'), 'Lucas Modelo');
  assert.doesNotMatch(page.drawer('client-form').textContent, /Nome parecido/);
  await page.type(field('nome'), 'luis modelo');
  await page.click('Abrir a ficha');
  await page.click('Descartar');
  assert.equal(sheetName(), 'Luiz Carlos Modelo');
});

run('o WhatsApp do cadastro precisa do DDD', { url: '/clients?new=1' }, async page => {
  await page.type(field('nome'), 'Iara Modelo');
  await page.type(field('corretor'), 'Bia');
  await page.type(field('telefone'), '99999-0001');
  await page.submit(page.drawer('client-form'));
  assert.equal(page.writes.length, 0);
  assert.match(page.drawer('client-form').textContent, /Complete o WhatsApp com o DDD\./);
  await page.type(field('telefone'), '19999990001');
  await page.submit(page.drawer('client-form'));
  assert.equal(page.writes.at(-1).telefone, '19999990001');
});

run('a busca acha pelo WhatsApp', { clients: [client('Ana Exemplo', 'Aprovado', { telefone: '19999990001' }), client('Caio Exemplo', 'Aprovado', { telefone: '19988880002' })] }, async page => {
  await page.type(document.querySelector('input[placeholder*="CPF"]'), '8888-0002');
  assert.deepEqual(page.names(), ['Caio Exemplo']);
});

run('no celular a linha diz quem cuida, e a ficha passa de um cliente a outro pelo fim', { mobile: true }, async page => {
  assert.match(page.row('Caio').textContent, /Responsável: Davi/);
  await page.click('Caio Exemplo');
  assert.ok(!page.labelled('Próximo cliente'));
  const order = [...page.drawer('client-sheet').querySelectorAll('h3')].map(element => element.textContent);
  assert.deepEqual(order, ['Observações', 'Contato', 'Imóvel', 'Atendimento', 'Financiamento']);
  await page.click('Próximo');
  assert.equal(sheetName(), 'Bento Exemplo');
  await page.back();
  assert.equal(sheetName(), null);
});

run('voltar enquanto o cadastro é salvo não prende a pessoa na pergunta', from, async page => {
  await page.click('Novo cliente');
  await page.type(field('nome'), 'Iara Modelo');
  await page.type(field('corretor'), 'Bia');
  page.hold();
  await page.submit(page.drawer('client-form'));
  await page.back();
  assert.match(page.dialog().textContent, /Descartar/);
  await page.release();
  assert.equal(page.dialog(), undefined, 'salvou: não há mais o que descartar');
  assert.equal(page.place(), '/clients');
  assert.ok(page.names().includes('Iara Modelo'));
  await page.back();
  assert.equal(page.place(), '/dashboard');
});

run('editar não regrava o WhatsApp que não mudou, e apagar o tira do cadastro', { clients: [client('Ana Exemplo', 'Aprovado', { telefone: '19999990001' })] }, async page => {
  await page.click('Ana Exemplo');
  await page.click('Editar cadastro');
  assert.equal(field('telefone').value, '(19) 99999-0001');
  await page.type(field('cidade'), 'Campinas');
  await page.submit(page.drawer('client-form'));
  assert.equal(page.writes.at(-1).telefone, undefined);
  assert.equal(sheetName(), 'Ana Exemplo', 'salvar volta para a ficha de onde a pessoa veio');
  await page.click('Editar cadastro');
  await page.type(field('telefone'), '');
  await page.submit(page.drawer('client-form'));
  assert.equal(page.writes.at(-1).telefone, null);
});

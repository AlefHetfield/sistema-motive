import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { simulate } from '../src/utils/simulatorForm.js';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5173/simulador', pretendToBeVisual: true });
const { document } = dom.window;
// A página monta de verdade; só a rede, o PDF, o diálogo de salvar e a largura da tela são de mentira.
const state = { location: null, mobile: false, clientAccess: true, pdf: [], saved: [], toasts: [], copied: [] };
Object.defineProperty(dom.window.navigator, 'clipboard', { value: { writeText: async text => { state.copied.push(text); } } });
const globals = { window: dom.window, document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, __simulator: state, fetch: () => { throw Error('A tela não fala com o servidor'); } };
const previous = new Map(Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });

const FIXTURES = {
  'react-router-dom': 'export const Link=()=>null;export const useLocation=()=>({state:globalThis.__simulator.location});',
  sonner: 'const add=text=>globalThis.__simulator.toasts.push(text);export const toast={error:add,success:add};',
  AuthContext: 'export const useAuth=()=>({canAccessClients:()=>globalThis.__simulator.clientAccess});',
  useMobileLayout: 'export default()=>globalThis.__simulator.mobile;',
  housingSimulationPdf: 'export const downloadHousingSimulationPdf=(...args)=>globalThis.__simulator.pdf.push(args);',
  SaveSimulationModal: 'import React from "react";export default props=>{globalThis.__simulator.dialog=props;return React.createElement("div",{role:"dialog"})};',
};
const bundles = [];
async function loadPage(bradesco) {
  const path = fileURLToPath(new URL(`../.verify-simulator-navigation-${randomUUID()}.mjs`, import.meta.url));
  bundles.push(path);
  const output = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: ['src/pages/HousingSimulator.jsx'], bundle: true, write: false,
    platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
    plugins: [{ name: 'fixtures', setup(builder) {
      builder.onResolve({ filter: /^react(?:\/.*)?$/ }, args => ({ path: args.path, external: true }));
      builder.onResolve({ filter: /(?:^|\/)(?:react-router-dom|sonner|AuthContext|useMobileLayout|housingSimulationPdf|SaveSimulationModal|config\/features)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: path.endsWith('features') ? `export const SIMULATOR_BRADESCO_ENABLED=${bradesco};` : FIXTURES[path.split('/').at(-1)], resolveDir: fileURLToPath(new URL('../', import.meta.url)) }));
    } }],
  });
  await writeFile(path, output.outputFiles[0].text);
  return (await import(pathToFileURL(path).href)).default;
}

let Page;
let WithBradesco;
let root;
let createRoot;
before(async () => {
  ({ createRoot } = await import('react-dom/client'));
  [Page, WithBradesco] = await Promise.all([loadPage(false), loadPage(true)]);
});
after(async () => {
  await act(async () => root?.unmount());
  await Promise.all(bundles.map(path => unlink(path).catch(() => {})));
  dom.window.close();
  for (const [name, descriptor] of previous) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});
beforeEach(() => Object.assign(state, { location: null, mobile: false, clientAccess: true, pdf: [], saved: [], toasts: [], copied: [], dialog: null }));

const mount = async (Component = Page) => {
  if (root) await act(async () => root.unmount());
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(Component)));
};
const plain = text => String(text).replace(/\u00a0/g, ' ');
const field = id => document.getElementById(id);
const pageText = () => plain(document.getElementById('root').textContent);
const result = () => plain(field('simulation-result').textContent);
const answer = () => [...document.querySelectorAll('.answer-top h2 + p')].map(item => plain(item.textContent));
const button = (label, scope = document) => [...scope.querySelectorAll('button')].find(item => item.textContent.trim() === label || item.getAttribute('aria-label') === label);
const group = label => document.querySelector(`[role="group"][aria-label="${label}"]`);
const bar = () => document.querySelector('[data-result-bar]');
const line = id => field(`line-${id}`);
const slider = label => document.querySelector(`[role="slider"][aria-label="${label}"]`);
const click = async element => {
  assert.ok(element, 'Controle esperado na tela');
  await act(async () => element.click());
};
const fill = async (id, value) => {
  assert.ok(field(id), `Campo ${id} na tela`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(field(id), value);
    field(id).dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
};
const press = (element, key) => act(async () => element.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
const point = (element, type, position) => act(async () => element.dispatchEvent(Object.assign(new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...position }), { pointerId: 1 })));
const box = (element, size) => { element.getBoundingClientRect = () => ({ left: 0, top: 0, right: size.width, bottom: size.height, ...size }); };
// O recálculo depois da digitação e o foco agendado para o próximo quadro.
const settle = () => act(async () => new Promise(resolve => setTimeout(resolve, 360)));
const submit = () => act(async () => field('housing-simulator-form').requestSubmit());
const client = async (over = {}) => {
  const data = { 'sim-birth-date': '20051990', 'sim-income': '800000', 'sim-property-value': '35000000', ...over };
  for (const [id, value] of Object.entries(data)) await fill(id, value);
  // A tela começa no Minha Casa, Minha Vida e no PRICE; os números destes testes são do SBPE no SAC.
  await click(line('SBPE'));
  await click(button('SAC'));
  await settle();
};
const chooseCity = async text => {
  await act(async () => field('sim-municipality').focus());
  await fill('sim-municipality', text);
  await press(field('sim-municipality'), 'Enter');
  await act(async () => field('sim-municipality').blur());
};

test('sem dados: as regras de cada linha e o que falta, sem erros antes da hora', async () => {
  await mount();
  assert.match(plain(line('SBPE').textContent), /Sem limite de renda nem de valor\. Taxa de 11,19% a 11,49%\./);
  assert.match(plain(line('MCMV').textContent), /Renda de até R\$ 13\.000/);
  assert.match(plain(line('PROCOTISTA').textContent), /3 anos de FGTS/);
  assert.equal(line('MCMV').getAttribute('aria-selected'), 'true', 'O Minha Casa, Minha Vida já vem escolhido');
  assert.match(result(), /Faltam 4 dados para calcular/);
  assert.doesNotMatch(pageText(), /Informe a|Informe o/);
  assert.deepEqual([...document.querySelectorAll('[role="tab"]')].map(item => item.id), ['line-MCMV', 'line-SBPE', 'line-PROCOTISTA']);
  assert.deepEqual(['PRICE', 'SAC'].map(system => button(system).getAttribute('aria-pressed')), ['true', 'false'], 'O PRICE já vem escolhido');
  assert.ok(button('PRICE').compareDocumentPosition(button('SAC')) & 4, 'E vem antes do SAC');
  await submit();
  await settle();
  assert.match(pageText(), /Informe a data de nascimento\./);
  assert.match(pageText(), /Informe a renda familiar\./);
  assert.match(pageText(), /Informe o valor do imóvel\./);
  assert.match(pageText(), /Escolha o município do imóvel\./);
  assert.equal(document.activeElement.id, 'sim-birth-date', 'Enter leva ao primeiro dado que falta');
  await click(button('Preencher valor do imóvel'));
  await settle();
  assert.equal(document.activeElement.id, 'sim-property-value');
  assert.equal(button('Bradesco'), undefined);
  assert.doesNotMatch(pageText(), /Bradesco/);
});

test('o resultado acompanha a digitação', async () => {
  await mount();
  await fill('sim-birth-date', '31022990');
  assert.match(pageText(), /Essa data não existe/);
  await client({ 'sim-birth-date': '20051990' });
  assert.equal(field('sim-income').value, '8.000,00');
  assert.match(pageText(), /\d+ anos, até 420 meses/);
  assert.match(pageText(), /Faixa 3 no Minha Casa/);
  const [entry, first] = answer();
  assert.match(plain(line('SBPE').textContent), new RegExp(`${first.replace(/[$.]/g, '\\$&')}1ª parcela.*Entrada de ${entry.replace(/[$.]/g, '\\$&')}, taxa de 11,29%`));
  await fill('sim-income', '2000000');
  assert.deepEqual(answer(), [entry, first], 'Espera a pausa na digitação');
  await settle();
  assert.equal(answer()[0], 'R$ 70.000,00');
  assert.match(result(), /Dentro dos parâmetros/);
  await fill('sim-down-payment', '40000000');
  await settle();
  assert.match(pageText(), /A entrada é maior que o valor do imóvel\./);
  assert.match(result(), /Revise os dados/);
});

test('as três linhas lado a lado: escolher uma muda a folha e o município entra só no Minha Casa, Minha Vida', async () => {
  await mount();
  await client();
  assert.match(line('MCMV').textContent, /Escolha o município/);
  assert.match(line('PROCOTISTA').textContent, /1ª parcela/, 'As outras linhas já aparecem calculadas');
  assert.ok(button('Bonificação 111,29%'), 'O relacionamento é do SBPE');
  await click(line('MCMV'));
  await settle();
  assert.equal(line('MCMV').getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement.id, 'sim-municipality', 'Sem município, o cursor vai para ele');
  assert.match(result(), /Falta o município para calcular/);
  assert.equal(button('Bonificação 111,29%'), undefined);
  assert.deepEqual([...document.querySelectorAll('[role="option"]')].slice(0, 2).map(item => plain(item.textContent)), ['Sumaré, SPteto R$ 264.000', 'Nova Odessa, SPteto R$ 220.000'], 'Antes de digitar, as cidades da região');
  await chooseCity('hortolandia');
  assert.equal(field('sim-municipality').value, 'Hortolândia, SP');
  assert.match(result(), /MCMV, Faixa 3/);
  await fill('sim-municipality', 'xyz');
  assert.match(pageText(), /Nenhuma cidade com esse nome/);
  await press(field('sim-municipality'), 'Escape');
  assert.equal(field('sim-municipality').value, 'Hortolândia, SP', 'Esc devolve a cidade escolhida');
  await fill('sim-municipality', '');
  assert.match(result(), /Falta o município/, 'Apagar o texto tira a cidade');
});

test('linha que não atende: o motivo e o atalho para a que atende', async () => {
  await mount();
  await client({ 'sim-income': '1500000' });
  await click(line('MCMV'));
  assert.match(line('MCMV').textContent, /Renda acima de R\$\s13\.000/);
  assert.match(result(), /Minha Casa, Minha Vida não atende este cliente/);
  assert.match(result(), /A renda ultrapassa o limite de R\$ 13\.000 do programa/);
  assert.equal(button('Gerar PDF'), undefined);
  assert.equal(button('Simular no Pró-Cotista'), undefined, 'Imóvel usado: renda acima de R$ 12.000');
  await click(button('Novo', group('Condição do imóvel')));
  assert.ok(button('Simular no Pró-Cotista'), 'No novo, o Pró-Cotista não tem limite de renda');
  await click(button('Não', group('Tem 3 anos de FGTS?')));
  assert.match(line('PROCOTISTA').textContent, /Exige 3 anos de FGTS/);
  await click(button('Simular no SBPE'));
  assert.equal(line('SBPE').getAttribute('aria-selected'), 'true');
  assert.equal(answer().length, 2);
});

test('sistema, prazo e entrada pelos campos', async () => {
  await mount();
  await client();
  await click(button('PRICE'));
  assert.equal(button('PRICE').getAttribute('aria-pressed'), 'true');
  assert.match(result(), /fica em R\$ [\d.,]+ na última/);
  assert.equal(button('420').disabled, true, 'SBPE no PRICE vai até 360 meses');
  await click(button('300'));
  assert.match(result(), /300 meses/);
  await click(button('Outro'));
  await settle();
  assert.equal(field('sim-term').value, '300', 'Começa do prazo atual');
  assert.equal(document.activeElement.id, 'sim-term');
  await fill('sim-term', '200');
  await settle();
  assert.match(result(), /200 meses/);
  await click(button('Máximo'));
  assert.equal(field('sim-term'), null);
  await fill('sim-down-payment', '7000000');
  await settle();
  assert.match(pageText(), /Faltam R\$ [\d.,]+: a menor é R\$/);
  assert.match(result(), /Ainda falta/);
  assert.match(result(), /Para dar menos entrada.*Com renda familiar de R\$ [\d.]+, a entrada cai para R\$ 105\.000,00/);
});

test('valor financiado: calcula a entrada, e a entrada calcula o financiado', async () => {
  await mount();
  await client({ 'sim-income': '2000000' });
  assert.match(pageText(), /Preencher um calcula o outro\./);
  await fill('sim-financed', '20000000');
  assert.equal(field('sim-down-payment').value, '150.000,00');
  await settle();
  assert.equal(answer()[0], 'R$ 150.000,00');
  assert.match(result(), /O banco financiaR\$ 200\.000,00/);
  assert.match(pageText(), /A menor é R\$ 70\.000,00\..*O máximo é R\$ 280\.000,00\./);
  await fill('sim-property-value', '40000000');
  await settle();
  assert.deepEqual([field('sim-financed').value, field('sim-down-payment').value, answer()[0]], ['200.000,00', '200.000,00', 'R$ 200.000,00'], 'Muda o imóvel, fica o financiamento');
  await fill('sim-down-payment', '10000000');
  assert.equal(field('sim-financed').value, '300.000,00');
  await press(slider('Entrada'), 'End');
  assert.equal(field('sim-financed').value, '', 'A entrada paga tudo');
  await fill('sim-financed', '35000000');
  await settle();
  assert.equal(field('sim-down-payment').value, '50.000,00');
  assert.equal(answer()[0], 'R$ 80.000,00', 'O banco vai só até o limite');
  assert.match(result(), /Ainda faltaR\$ 30\.000,00EntradaR\$ 50\.000,00/);
  await fill('sim-financed', '40000000');
  await settle();
  assert.match(result(), /Ainda faltaR\$ 80\.000,00EntradaR\$ 0,00/, 'Sem nada de entrada, falta tudo');
  await fill('sim-financed', '40000001');
  assert.doesNotMatch(pageText(), /maior que o do imóvel/, 'O erro espera a pausa na digitação');
  await settle();
  assert.match(pageText(), /O valor financiado é maior que o do imóvel\./);
  await submit();
  await settle();
  assert.equal(document.activeElement.id, 'sim-financed');
  await fill('sim-financed', '');
  await settle();
  assert.deepEqual([field('sim-financed').value, field('sim-down-payment').value, answer()[0]], ['', '', 'R$ 80.000,00'], 'Sem nenhum dos dois, vale a menor entrada');
});

test('puxar a entrada e o prazo no desenho', async () => {
  await mount();
  await client({ 'sim-income': '2000000' });
  box(document.querySelector('.tower-body'), { width: 100, height: 350 });
  const entry = slider('Entrada');
  await point(entry, 'pointerdown', { clientX: 90, clientY: 280 });
  await point(entry, 'pointermove', { clientX: 90, clientY: 200 });
  assert.equal(field('sim-down-payment').value, '150.000,00', 'Cada pixel vale mil reais aqui');
  assert.equal(answer()[0], 'R$ 150.000,00');
  await point(entry, 'pointermove', { clientX: 90, clientY: 345 });
  assert.equal(field('sim-down-payment').value, '', 'Encostar na menor entrada deixa o campo vazio');
  assert.equal(answer()[0], 'R$ 70.000,00');
  await point(entry, 'pointerup');
  await point(entry, 'pointermove', { clientX: 90, clientY: 100 });
  assert.equal(answer()[0], 'R$ 70.000,00', 'Depois de soltar, o mouse não muda nada');
  await press(slider('Entrada'), 'ArrowUp');
  assert.equal(field('sim-down-payment').value, '71.000,00');
  await press(slider('Entrada'), 'Home');
  assert.equal(field('sim-down-payment').value, '');

  box(document.querySelector('.slope-plot'), { width: 420, height: 200 });
  const term = slider('Prazo');
  assert.equal(term.getAttribute('aria-valuetext'), '420 meses, 35 anos');
  await point(term, 'pointerdown', { clientX: 420, clientY: 100 });
  await point(term, 'pointermove', { clientX: 243, clientY: 100 });
  assert.equal(slider('Prazo').getAttribute('aria-valuenow'), '240', 'De 12 em 12 meses');
  assert.equal(button('240').getAttribute('aria-pressed'), 'true');
  await point(term, 'pointermove', { clientX: 900, clientY: 100 });
  assert.equal(button('Máximo').getAttribute('aria-pressed'), 'true');
  await point(term, 'pointerup');
  await press(slider('Prazo'), 'ArrowLeft');
  assert.equal(slider('Prazo').getAttribute('aria-valuenow'), '408');
  await press(slider('Prazo'), 'End');
  assert.equal(slider('Prazo').getAttribute('aria-valuenow'), '420');
});

test('por dentro da parcela: o mês embaixo do mouse, a composição e o ano a ano', async () => {
  await mount();
  await client();
  const plot = document.querySelector('.slope-plot');
  box(plot, { width: 420, height: 200 });
  await point(plot, 'pointermove', { clientX: 120, clientY: 50 });
  assert.match(plain(document.querySelector('.slope-tip').textContent), /^Parcela 120: R\$ [\d.,]+.*aos \d+ anos.*Amortização.*Juros.*Saldo devedor/);
  const sum = [...document.querySelectorAll('.details section:first-child dd')].map(item => Number(plain(item.textContent).replace(/[^\d,]/g, '').replace(',', '.')));
  assert.ok(Math.abs(sum.slice(0, -1).reduce((total, value) => total + value, 0) - sum.at(-1)) < .02, 'As partes somam a parcela');
  assert.match(result(), /Limite da renda: R\$ 2\.400,00/);
  assert.equal(document.querySelector('table'), null);
  await click(button('Ver ano a ano'));
  assert.equal(document.querySelectorAll('tbody tr').length, 35);
});

test('PDF, resumo e cadastro do cliente recebem os mesmos dados de sempre', async () => {
  await mount();
  await client({ 'sim-down-payment': '15000000' });
  await click(button('Copiar resumo'));
  assert.match(state.copied[0], /^🏠 \*SIMULAÇÃO HABITACIONAL\*/);
  await click(button('Gerar PDF'));
  await settle();
  const [pdfResult, date, input] = state.pdf[0];
  const { inputSnapshot, resultSnapshot } = await (async () => { await click(button('Salvar no cliente')); return state.dialog.simulationData; })();
  assert.deepEqual(pdfResult, simulate(inputSnapshot));
  assert.deepEqual(resultSnapshot, pdfResult);
  assert.ok(date instanceof Date);
  assert.deepEqual(input, { ...inputSnapshot, income: 8000 });
  assert.deepEqual(inputSnapshot, { bank: 'CAIXA', modality: 'SBPE', birthDate: '20/05/1990', income: '8.000,00', fgts3y: true, previousSubsidy: 'no', uf: '', municipality: '', propertyValue: '350.000,00', downPayment: '150.000,00', financedAmount: '', propertyCondition: 'Usado', system: 'SAC', term: '', targetInstallment: '', relationship: 'b1' });
  await act(async () => state.dialog.onSaved({}, { nome: 'Pessoa de Teste' }));
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.deepEqual(state.toasts, ['Resumo copiado.', 'PDF da simulação gerado.', 'Simulação salva no cadastro de Pessoa de Teste.']);
  await click(button('Limpar simulação'));
  await settle();
  assert.equal(field('sim-income').value, '');
  assert.match(result(), /Faltam 4 dados/);
  assert.equal(line('MCMV').getAttribute('aria-selected'), 'true', 'Limpar volta ao Minha Casa, Minha Vida');
  assert.equal(document.activeElement.id, 'sim-birth-date');
  assert.equal(button('PRICE').getAttribute('aria-pressed'), 'true', 'Limpar volta ao PRICE');
});

test('sem acesso aos clientes não há como salvar', async () => {
  state.clientAccess = false;
  await mount();
  await client();
  assert.equal(button('Salvar no cliente'), undefined);
  assert.ok(button('Gerar PDF') && button('Copiar resumo'));
});

const savedInput = { bank: 'CAIXA', modality: 'SBPE', birthDate: '20/05/1990', income: '8.000,00', fgts3y: true, previousSubsidy: 'no', uf: '', municipality: '', propertyValue: '350.000,00', downPayment: '70.000,00', propertyCondition: 'Usado', system: 'SAC', term: '360', targetInstallment: '', relationship: 'b1' };
const reopen = (inputSnapshot, resultSnapshot) => { state.location = { housingSimulation: { id: 9, inputSnapshot, resultSnapshot, createdAt: '2026-10-08T15:00:00.000Z' } }; };

test('simulação salva abre com os valores gravados até alguém mexer', async () => {
  const today = simulate(savedInput);
  reopen(savedInput, { ...today, requiredEntry: today.requiredEntry + 1000, financed: today.financed - 1000 });
  await mount();
  const [entry] = answer();
  assert.match(result(), /Valores gravados em 08\/10\/2026\. Hoje, com os mesmos dados, a 1ª parcela é de/);
  await click(button('Atualizar para hoje'));
  assert.notEqual(answer()[0], entry);
  assert.doesNotMatch(result(), /Valores gravados/);
  reopen(savedInput, today);
  await mount();
  assert.match(result(), /Simulação salva em 08\/10\/2026\. Hoje os valores seriam os mesmos\./);
  assert.equal(button('Atualizar para hoje'), undefined);
});

test('simulação salva no Bradesco: abre como foi gravada e volta para a CAIXA na primeira alteração', async () => {
  const input = { ...savedInput, bank: 'BRADESCO', modality: 'MCMV' };
  reopen(input, simulate(input));
  await mount();
  assert.match(result(), /Simulação salva no Bradesco, que não faz mais parte do simulador\. Ao alterar qualquer dado, ela é refeita na CAIXA\./);
  assert.match(result(), /Bradesco SAC/);
  assert.equal(document.querySelectorAll('[role="tab"][aria-selected="true"]').length, 0);
  await fill('sim-income', '900000');
  await settle();
  assert.equal(line('SBPE').getAttribute('aria-selected'), 'true');
  assert.doesNotMatch(pageText(), /Bradesco/);
});

test('com o Bradesco ligado, ele é mais uma linha na comparação', async () => {
  await mount(WithBradesco);
  await client();
  assert.match(plain(line('BRADESCO').textContent), /^Bradesco.*R\$ [\d.,]+1ª parcela/);
  await click(line('BRADESCO'));
  assert.match(result(), /Bradesco SAC/);
  await click(line('SBPE'));
  assert.match(result(), /EnquadramentoSBPE/);
});

test('celular: a barra de baixo leva ao dado que falta ou à resposta', async () => {
  state.mobile = true;
  await mount();
  assert.match(bar().textContent, /Faltam 4 dados para calcular/);
  await click(bar());
  await settle();
  assert.equal(document.activeElement.id, 'sim-birth-date');
  await fill('sim-birth-date', '20051990');
  await fill('sim-income', '800000');
  assert.match(bar().textContent, /Faltam 2 dados para calcular/);
  await fill('sim-property-value', '35000000');
  await settle();
  assert.match(bar().textContent, /Falta o município para calcular/);
  assert.match(line('SBPE').textContent, /1ª parcela/, 'As outras linhas não esperam o município');
  await click(bar());
  await settle();
  assert.equal(document.activeElement.id, 'sim-municipality');
  await chooseCity('sumare');
  assert.match(result(), /MCMV, Faixa 3/);
  await fill('sim-property-value', '');
  await settle();
  assert.match(bar().textContent, /Falta o valor do imóvel para calcular/);
  await fill('sim-property-value', '35000000');
  assert.match(bar().textContent, /Calculando/);
  await settle();
  assert.match(plain(bar().textContent), /Entrada\s*R\$ [\d.,]+1ª parcela\s*R\$/);
  assert.ok(field('sim-financed').compareDocumentPosition(field('simulation-result')) & 4, 'O valor financiado vem antes do resultado');
  assert.equal(document.querySelectorAll('#sim-financed').length, 1);
  let scrolled = 0;
  field('simulation-result').scrollIntoView = () => { scrolled += 1; };
  await click(bar());
  await settle();
  await submit();
  await settle();
  assert.equal(scrolled, 2, 'A barra e o Enter mostram a resposta');
  await fill('sim-birth-date', '20051940');
  await settle();
  assert.match(bar().textContent, /Esta linha não atende/);
});

test('nada fica guardado no navegador', () => {
  assert.equal(dom.window.localStorage.length + dom.window.sessionStorage.length, 0);
});

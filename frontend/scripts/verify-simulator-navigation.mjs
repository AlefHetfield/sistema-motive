import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5173/simulador', pretendToBeVisual: true });
dom.window.scrollTo = () => {};
const descriptors = new Map();
const forbidSideEffect = () => { globalThis.__simulatorSideEffects++; throw Error('Unexpected external action in navigation test'); };
const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, __simulatorSideEffects: 0, fetch: forbidSideEffect };
for (const [name, value] of Object.entries(globals)) {
  descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

const frontend = fileURLToPath(new URL('../', import.meta.url));
const bundlePath = fileURLToPath(new URL(`../.verify-simulator-navigation-${randomUUID()}.mjs`, import.meta.url));
let root;
try {
  const output = await build({
    absWorkingDir: frontend, entryPoints: ['src/pages/HousingSimulator.jsx'], bundle: true, write: false,
    platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic',
    plugins: [{ name: 'local-simulator-fixtures', setup(builder) {
      builder.onResolve({ filter: /^react(?:\/.*)?$/ }, args => ({ path: args.path, external: true }));
      builder.onResolve({ filter: /(?:\/housingSimulationPdf|\/SaveSimulationModal|\/FancySelect|\/useMobileLayout)$|^react-router-dom$|^sonner$/ }, args => ({ path: args.path, namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => {
        if (path === 'react-router-dom') return { contents: 'export const useLocation=()=>({state:null});' };
        if (path === 'sonner') return { contents: 'export const toast={error(){},success(){}};' };
        if (path.endsWith('/useMobileLayout')) return { contents: 'export default()=>true;' };
        if (path.endsWith('/housingSimulationPdf')) return { contents: 'export const downloadHousingSimulationPdf=()=>{globalThis.__simulatorSideEffects++;throw Error("Unexpected PDF export");};' };
        if (path.endsWith('/SaveSimulationModal')) return { contents: 'export default()=>{globalThis.__simulatorSideEffects++;throw Error("Unexpected save dialog");};' };
        return { contents: 'import React from "react";export default function Select({options=[],value,onChange,ariaLabel,disabled}){return React.createElement("select",{value,disabled,onChange:event=>onChange(event.target.value),"aria-label":ariaLabel},React.createElement("option",{value:""},"Selecione"),options.filter(item=>item.value!=="").map(item=>React.createElement("option",{key:item.value,value:item.value},item.label)));}' };
      });
    } }],
  });
  await writeFile(bundlePath, output.outputFiles[0].text);
  const { default: HousingSimulator } = await import(pathToFileURL(bundlePath).href);
  const { createRoot } = await import('react-dom/client');
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(HousingSimulator)));

  const button = label => [...document.querySelectorAll('button')].find(item => item.textContent.trim() === label);
  const bar = () => document.querySelector('[data-result-bar]');
  const form = () => document.getElementById('housing-simulator-form');
  const aside = () => document.querySelector('aside[aria-label="Resultado da simulação"]');
  const onResult = () => form().classList.contains('hidden') && !aside().classList.contains('hidden');
  const click = async element => {
    assert.ok(element, 'Controle esperado presente');
    await act(async () => element.click());
  };
  const fill = async (selector, value) => {
    const input = document.querySelector(selector);
    assert.ok(input, `Campo ${selector} presente`);
    await act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    });
  };
  const select = async (label, value) => {
    const element = document.querySelector(`select[aria-label="${label}"]`);
    assert.ok(element, `Lista ${label} presente`);
    await act(async () => {
      element.value = value;
      element.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    });
  };
  // Espera o recálculo (feito após uma pausa na digitação) e o foco agendado para o próximo quadro.
  const settle = () => act(async () => new Promise(resolve => setTimeout(resolve, 400)));
  const nativeSubmit = async () => act(async () => form().requestSubmit());
  const fillClient = async () => { await fill('#sim-birth-date', '20051990'); await fill('#sim-income', '800000'); };

  // Página única no celular: sem etapas, sem abas e sem Continuar.
  assert.equal(document.querySelector('nav[aria-label="Etapas dos dados da simulação"]'), null, 'Sem etapas no celular');
  assert.equal(button('Continuar'), undefined);
  assert.equal(button('2. Resultado'), undefined);
  for (const id of ['sim-birth-date', 'sim-income', 'sim-property-value', 'sim-down-payment', 'sim-target-installment']) {
    assert.ok(document.getElementById(id), `${id} na mesma página`);
  }
  assert.match(bar().textContent, /Faltam 3 dados para calcular/);
  assert.doesNotMatch(form().textContent, /Informe a data de nascimento/, 'Erros só aparecem depois de tentar ver o resultado');

  await click(bar());
  await settle();
  assert.equal(onResult(), false, 'Sem dados não abre o resultado');
  assert.match(form().textContent, /Informe a data de nascimento\./);
  assert.match(form().textContent, /Informe a renda familiar\./);
  assert.match(form().textContent, /Informe o valor do imóvel\./);
  assert.equal(document.activeElement?.id, 'sim-birth-date', 'A barra leva ao primeiro dado que falta');
  assert.equal(document.getElementById('sim-birth-date').getAttribute('aria-invalid'), 'true');

  await fill('#sim-birth-date', '31022990');
  assert.match(form().textContent, /Data de nascimento inválida/);
  await fillClient();
  await settle();
  assert.doesNotMatch(form().textContent, /Informe a data de nascimento\.|Informe a renda familiar\./, 'Erro some ao preencher');
  assert.match(form().textContent, /\d+ anos · prazo máximo de 420 meses\./, 'Idade e prazo máximo ao lado da data');
  assert.match(bar().textContent, /Falta 1 dado para calcular/);
  await click(bar());
  await settle();
  assert.equal(document.activeElement?.id, 'sim-property-value');
  await fill('#sim-property-value', '35000000');
  assert.match(bar().textContent, /Calculando/, 'Enquanto espera a pausa da digitação');
  await settle();
  assert.match(bar().textContent, /1ª parcela\s*R\$/, 'A barra mostra a parcela ao vivo');
  assert.match(bar().textContent, /Financiado\s*R\$/);
  assert.equal(onResult(), false, 'O cálculo ao vivo não troca de tela sozinho');

  await fill('#sim-down-payment', '40000000');
  await settle();
  assert.match(bar().textContent, /Revise os dados informados/);
  await click(bar());
  await settle();
  assert.equal(onResult(), false, 'Entrada maior que o imóvel não abre o resultado');
  assert.match(form().textContent, /A entrada não pode ser maior que o valor do imóvel\./);
  assert.equal(document.activeElement?.id, 'sim-down-payment');
  await fill('#sim-down-payment', '7000000');

  // Sistema e prazo em botões.
  await click(button('PRICE'));
  assert.equal(button('PRICE').getAttribute('aria-pressed'), 'true');
  assert.equal(button('420').disabled, true, 'SBPE PRICE vai até 360 meses');
  assert.match(form().textContent, /prazo máximo de 360 meses\./);
  await click(button('300'));
  assert.equal(button('300').getAttribute('aria-pressed'), 'true');
  await click(button('Outro'));
  assert.equal(document.getElementById('sim-term').value, '300', 'Outro abre o campo com o prazo atual');
  await fill('#sim-term', '200');
  await settle();
  assert.equal(button('Outro').getAttribute('aria-pressed'), 'true');
  await click(button('Máximo'));
  assert.equal(document.getElementById('sim-term'), null);
  assert.equal(button('Máximo').getAttribute('aria-pressed'), 'true');

  await click(bar());
  assert.equal(onResult(), true, 'A barra abre o resultado completo na hora');
  const resultText = aside().textContent;
  assert.match(resultText, /1ª parcela[\s\S]*Entrada necessária[\s\S]*Valor financiado/, 'Destaque com parcela, entrada e financiamento');
  assert.match(resultText, /Praticamente estável; a última fica em cerca de R\$\s*[\d.,]+ \(PRICE\)/);
  assert.match(resultText, /% do imóvel/);
  assert.doesNotMatch(resultText, /Cota utilizada|Limite pela renda|Ajustar cenário/, 'Termos antigos e ajuste duplicado removidos');
  assert.equal(bar(), null, 'A barra some no resultado');
  await click(button('Editar dados'));
  assert.equal(onResult(), false);
  assert.equal(document.getElementById('sim-property-value').value, '350.000,00', 'Dados preservados');
  assert.equal(document.getElementById('sim-income').value, '8.000,00');
  for (const id of ['sim-income', 'sim-property-value', 'sim-down-payment', 'sim-target-installment']) {
    assert.equal(document.getElementById(id).placeholder, '', `${id} sem exemplo que pareça valor preenchido`);
  }

  // MCMV: perguntas em botões, faixa pela renda e teto do município.
  await click(button('MCMV'));
  assert.equal(button('MCMV').title, 'Minha Casa, Minha Vida', 'Nome completo no celular');
  assert.ok(button('Sim') && button('Não'), 'FGTS e subsídio em botões');
  assert.match(form().textContent, /Pela renda: Faixa 3 do MCMV\./);
  await select('Estado', 'SP');
  await select('Município', 'Campinas');
  assert.match(form().textContent, /Teto do MCMV em Campinas: R\$\s*[\d.,]+\./);

  // Pró-Cotista: só a pergunta do FGTS, sem estado e município, e a cota pela condição do imóvel.
  await click(button('Pró-Cotista'));
  assert.equal(button('Pró-Cotista').getAttribute('aria-pressed'), 'true');
  assert.equal(document.querySelector('select[aria-label="Estado"]'), null, 'Pró-Cotista não pede município');
  assert.doesNotMatch(form().textContent, /subsídio|Pela renda/, 'Sem perguntas e faixas do MCMV');
  assert.match(form().textContent, /Pró-Cotista: financia até 50% no SAC e 40% no PRICE\./, 'Cota do usado');
  await click(button('Novo'));
  assert.match(form().textContent, /Pró-Cotista: financia até 80% no SAC e 60% no PRICE\./, 'Cota do novo');
  await click(button('Não'));
  assert.match(form().textContent, /Sem 3 anos de FGTS o cliente não pode usar o Pró-Cotista\./);
  await click(button('Sim'));
  await fill('#sim-property-value', '120000000');
  assert.match(form().textContent, /Acima do teto de R\$ 1\.000\.000 do Pró-Cotista\./);
  await fill('#sim-property-value', '35000000');
  await click(button('Usado'));
  await fill('#sim-income', '1300000');
  assert.match(form().textContent, /Renda acima do limite de R\$ 12\.000 do Pró-Cotista para imóvel usado\./);
  await fill('#sim-income', '800000');

  await click(button('Bradesco'));
  assert.equal(button('MCMV').disabled, true, 'MCMV só na CAIXA');
  assert.equal(button('Pró-Cotista').disabled, true, 'Pró-Cotista só na CAIXA');
  assert.equal(button('SBPE').getAttribute('aria-pressed'), 'true');

  await click([...document.querySelectorAll('button')].find(item => item.textContent.includes('Limpar simulação')));
  assert.match(bar().textContent, /Faltam 3 dados para calcular/, 'Limpar apaga os dados');
  assert.doesNotMatch(form().textContent, /Informe a data de nascimento/, 'Limpar também esconde os erros');
  assert.equal(document.getElementById('sim-income').value, '');
  await nativeSubmit();
  await settle();
  assert.equal(onResult(), false, 'Enter sem dados não abre o resultado');
  assert.equal(document.activeElement?.id, 'sim-birth-date');
  await fillClient();
  await fill('#sim-property-value', '35000000');
  await nativeSubmit();
  assert.equal(onResult(), true, 'Enter com os dados completos abre o resultado');
  await settle();
  assert.equal(globalThis.__simulatorSideEffects, 0);
  assert.equal(window.localStorage.length, 0, 'Dados sintéticos não são persistidos');
  assert.equal(window.sessionStorage.length, 0);
  console.log('Simulador validado: celular em página única com barra de resultado ao vivo, erros por campo e foco no dado que falta, sistema e prazo em botões, retorno de idade, faixa e teto, resultado com dados preservados e nenhuma persistência.');
} finally {
  if (root) await act(async () => root.unmount());
  await unlink(bundlePath).catch(() => {});
  dom.window.close();
  for (const [name, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
}

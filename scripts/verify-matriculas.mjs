import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import { createMatriculaSearch, getMatriculaSearch, numberParts } from '../api/matriculaSearch.js';
import { createMatriculaRouter } from '../api/matriculaRoutes.js';
import { encodeMatriculaData, decodeMatriculaData } from '../api/matriculaData.js';
import { matchStreetSuggestions, nameWords, parseStreet, prepareStreetCatalog } from '../frontend/src/utils/matriculaStreets.js';
import { initialFilters, paramsToSearch, searchToParams } from '../frontend/src/utils/matriculaSearchParams.js';

const columns = ['matricula', 'indicadorFiscal', 'tipoImovel', 'endereco', 'numero', 'lote', 'quadra', 'bairro', 'cidade', 'imovel'];

test('formato compacto preserva todos os campos, vazios, zeros e ordem', () => {
  const records = [
    ['00123', '1.02', '', 'Rua São João', 's/nº', '04-A', '01', '', 'SUMARÉ', 'Lote'],
    ['0', '', '', 'Rua São João', '', '', '', '', 'Sumaré', 'Lote'],
  ];
  const encoded = encodeMatriculaData({ columns, records });
  const decoded = decodeMatriculaData(JSON.parse(JSON.stringify(encoded)));
  assert.deepEqual(records.map((_, row) => columns.map((_, column) => decoded.dictionaries[column][decoded.rows[row * 10 + column]])), records);
  assert.equal(encoded.dictionaries[3].length, 1);
  assert.throws(() => decodeMatriculaData({ ...encoded, rowCount: 3 }), /incompleta/);
  assert.throws(() => decodeMatriculaData({ ...encoded, version: 3 }), /Formato inválido/);
});
const fixture = createMatriculaSearch({ columns, records: [
  ['00123', '1.002.003', 'Urbano', 'Avenida São João', '012', '04-A', '01', 'Jardim Azul', 'SUMARÉ', 'Casa'],
  ['456', '', 'Urbano', 'Avenida São João', '120', '04-B', '01', 'Jardim Azul', 'Sumaré', 'Casa'],
  ['789', '', 'Urbano', 'Avenida São João', '12', '04-A', '01', 'Jardim Azul', 'Hortolândia', 'Casa'],
  ['0', '', 'Urbano', 'Rua das Flores', '', '', '', '', 'Sumaré', 'Lote'],
] });

test('acentos, abreviações, cidades e filtros combinados preservam identificadores', () => {
  const result = fixture.search({ street: 'Av. sao joao', city: 'sumare', number: '12', lot: '4a', block: '1' });
  assert.equal(result.total, 1);
  assert.equal(result.results[0].matricula, '00123');
  assert.equal(result.results[0].sourceRow, 2);
  assert.equal(fixture.search({ street: 'sao joao', number: '12' }).total, 2);
  assert.equal(fixture.search({ registration: '123' }).results[0].matricula, '00123');
  assert.equal(fixture.search({ fiscal: '1002003' }).total, 1);
});

test('autocomplete deduplica ruas e filtra localmente por cidade, acentos e abreviações', () => {
  assert.equal(fixture.metadata.streets.length, 2);
  const catalog = prepareStreetCatalog(fixture.metadata.streets);
  assert.deepEqual(matchStreetSuggestions(catalog, 'av. sao', 'sumare').map(street => street.name), ['Avenida São João']);
  assert.equal(matchStreetSuggestions(catalog, 'sao', 'hortolandia').length, 1);
  assert.equal(matchStreetSuggestions(catalog, 'flores', 'hortolandia').length, 0);
  assert.equal(matchStreetSuggestions(catalog, 'flores', '').length, 1);
  assert.equal(matchStreetSuggestions(catalog, 's', '').length, 0);
  assert.equal(matchStreetSuggestions(catalog, 'inexistente', '').length, 0);
  assert.equal(matchStreetSuggestions(catalog, 'rua flores', 'sumare')[0].name, 'Rua das Flores');
});

test('autocomplete prioriza início do nome e limita a oito sugestões', () => {
  const catalog = Array.from({ length: 12 }, (_, i) => ({ name: `Rua João ${i}`, key: `joao ${i}`, cities: ['sumare'] }));
  catalog.unshift({ name: 'Rua Doutor João', key: 'doutor joao', cities: ['sumare'] });
  const results = matchStreetSuggestions(catalog, 'joao', 'sumare');
  assert.equal(results.length, 8);
  assert.ok(results.every(street => street.key.startsWith('joao')));
});

test('nomes são lidos com abreviações por extenso, sem "de/da/do" e sem o tipo do logradouro', () => {
  assert.deepEqual(parseStreet('R. Dr. Paulo'), { type: 'rua', key: 'doutor paulo' });
  assert.deepEqual(parseStreet('Rua Doutor Paulo'), parseStreet('R. Dr. Paulo'));
  assert.deepEqual(parseStreet('Rua das Flores'), { type: 'rua', key: 'flores' });
  assert.deepEqual(parseStreet('Avenida AV.DOM PEDRO I'), { type: 'avenida', key: 'dom pedro i' });
  assert.deepEqual(parseStreet('RUa. 06'), { type: 'rua', key: '6' });
  assert.deepEqual(parseStreet('Estr. 06'), { type: 'estrada', key: '6' });
  assert.deepEqual(parseStreet('Rua Sta.Bárbara'), { type: 'rua', key: 'santa barbara' });
  assert.deepEqual(parseStreet('Rua E'), { type: 'rua', key: 'e' }, 'Ruas com nome de letra continuam pesquisáveis.');
  assert.deepEqual(parseStreet('Rua'), { type: '', key: 'rua' });
  assert.deepEqual(parseStreet('Rua S'), { type: 'rua', key: 's' }, 'Letras soltas não viram abreviações.');
  assert.deepEqual(nameWords('PQ.RES.CASARAO'), ['parque', 'residencial', 'casarao']);
  assert.deepEqual(nameWords('JD. DO BOSQUE'), ['jardim', 'bosque']);
});

test('rua e bairro casam por início de palavra, com abreviações e em qualquer ordem', () => {
  const index = createMatriculaSearch({ columns, records: [
    ['1', '', '', 'Rua Dr. Paulo Mangabeira', '10', '', '', 'JARDIM BASILICATA', 'Sumaré', ''],
    ['2', '', '', 'Rua Doutor Paulo Mangabeira', '20', '', '', 'JD. BASILICATA', 'Sumaré', ''],
    ['3', '', '', 'Rua Geraldo Rodrigues', '30', '', '', 'PQ. DAS NAÇÕES', 'Sumaré', ''],
    ['4', '', '', 'Rua 06', '40', '', '', 'VILA SOMA', 'Sumaré', ''],
    ['5', '', '', 'Avenida 6', '50', '', '', 'VILA SOMA', 'Sumaré', ''],
    ['6', '', '', 'Rua 60', '60', '', '', 'VILA SOMA', 'Sumaré', ''],
    ['7', '', '', 'Rua das Flores', '70', '', '', 'VILA SOMA', 'Sumaré', ''],
  ] });
  const found = params => index.search(params).results.map(row => row.matricula);
  assert.deepEqual(found({ street: 'Rua Doutor Paulo' }), ['1', '2']);
  assert.deepEqual(found({ street: 'dr. mangabeira' }), ['1', '2']);
  assert.deepEqual(found({ street: 'dou paulo' }), ['1', '2']);
  assert.deepEqual(found({ street: 'dr' }), ['1', '2'], '"dr" não casa com o meio de "Rodrigues".');
  assert.deepEqual(found({ street: 'Rua 6' }), ['4', '5'], '"6" encontra "06" mas não "60".');
  assert.deepEqual(found({ street: 'Avenida 6' }), ['5', '4'], 'O tipo digitado vem primeiro.');
  assert.deepEqual(found({ street: 'rua flores' }), ['7']);
  assert.deepEqual(found({ street: 'Rua de las Flores' }), [], 'Palavras que não existem no nome continuam exigidas.');
  for (const neighborhood of ['jd basilicata', 'basilicata jardim', 'Jardim Basilicata', 'basil']) {
    assert.deepEqual(found({ neighborhood }), ['1', '2'], neighborhood);
  }
  assert.deepEqual(found({ neighborhood: 'parque nacoes' }), ['3']);
  assert.deepEqual(found({ neighborhood: 'licata' }), [], 'O bairro casa pelo início das palavras.');
});

test('catálogo de ruas reúne grafias da mesma rua sob a mais usada e mantém tipos distintos', () => {
  const index = createMatriculaSearch({ columns, records: [
    ['1', '', '', 'Rua Dr. Paulo', '', '', '', '', 'Sumaré', ''],
    ['2', '', '', 'Rua Dr. Paulo', '', '', '', '', 'Sumaré', ''],
    ['3', '', '', 'R. Doutor Paulo', '', '', '', '', 'Hortolândia', ''],
    ['4', '', '', 'Avenida Doutor Paulo', '', '', '', '', 'Sumaré', ''],
  ] });
  assert.deepEqual(index.metadata.streets, [
    { name: 'Avenida Doutor Paulo', cities: ['sumare'] },
    { name: 'Rua Dr. Paulo', cities: ['sumare', 'hortolandia'] },
  ]);
  const catalog = prepareStreetCatalog(index.metadata.streets);
  assert.deepEqual(matchStreetSuggestions(catalog, 'doutor paulo', '').map(street => street.name), ['Avenida Doutor Paulo', 'Rua Dr. Paulo']);
  assert.deepEqual(matchStreetSuggestions(catalog, 'r dr paulo', '').map(street => street.name), ['Rua Dr. Paulo', 'Avenida Doutor Paulo']);
  assert.deepEqual(matchStreetSuggestions(catalog, 'pau', 'hortolandia').map(street => street.name), ['Rua Dr. Paulo']);
  assert.deepEqual(index.search({ street: 'paulo' }).suggestions, ['Avenida Doutor Paulo', 'Rua Dr. Paulo']);
});

test('ausência de dados, entrada inválida e busca sem critérios', () => {
  assert.equal(fixture.search({ street: 'flores' }).results[0].matriculaDisponivel, false);
  assert.equal(fixture.search({ street: 'flores', number: '0' }).total, 0);
  assert.equal(fixture.search({ street: 'inexistente' }).total, 0);
  assert.equal(fixture.search({ city: 'sumare' }).needsQuery, true);
  assert.equal(fixture.search({ street: ['a', 'b'] }).needsQuery, true);
  assert.equal(fixture.search({ q: 'JARDIM AZUL', page: '-4' }).page, 1);
  assert.equal(fixture.search({ q: 'JOAO AZUL SUMARE 00123' }).total, 1);
  assert.equal(fixture.search({ q: 'JOAO JOAO' }).total, 3);
});

test('número encontra variações da fonte e s/n reúne os registros sem número', () => {
  assert.deepEqual(numberParts('120-A'), ['120']);
  assert.deepEqual(numberParts('482 e 650'), ['482', '650']);
  assert.deepEqual(numberParts('1.486'), ['1486']);
  assert.deepEqual(numberParts('0120'), ['120']);
  assert.deepEqual(numberParts('647 C1'), ['647']);
  for (const value of ['', '0', 's/n', 's/nº', 's/n3', 'Lote']) assert.deepEqual(numberParts(value), [], value);
  const index = createMatriculaSearch({ columns, records: ['120', '120-A', '118 e 120', '1120', 'C120', '1.486', 's/nº', '0', '', 'S/N']
    .map((number, row) => [String(row + 1), '', '', 'Rua A', number, '', '', '', 'Sumaré', '']) });
  const numbers = query => index.search({ street: 'Rua A', number: query }).results.map(row => row.numero);
  assert.deepEqual(numbers('120'), ['118 e 120', '120', '120-A']);
  assert.deepEqual(numbers('120-a'), ['120-A']);
  assert.deepEqual(numbers('1486'), ['1.486']);
  assert.deepEqual(numbers('s/n').sort(), ['', '0', 'S/N', 's/nº'].sort());
  assert.deepEqual(numbers('sem número').sort(), ['', '0', 'S/N', 's/nº'].sort());
  assert.equal(index.search({ number: 's/n' }).numberContext, null, 'Sem rua ou bairro não há contexto a oferecer.');
});

test('número ausente mostra quantos registros os demais filtros encontram e os números próximos', () => {
  const index = createMatriculaSearch({ columns, records: [
    ['1', '', '', 'Rua Jatobá', '30', '', '', 'Jardim', 'Sumaré', ''],
    ['2', '', '', 'Rua Jatoba', '125', '', '', 'Jardim', 'Sumaré', ''],
    ['3', '', '', 'Rua Jatobá', '125-A', '', '', 'Jardim', 'Sumaré', ''],
    ['4', '', '', 'Rua Jatobá', '155', '', '', 'Jardim', 'Sumaré', ''],
    ['5', '', '', 'Rua Jatobá', '900', '', '', 'Jardim', 'Sumaré', ''],
    ['6', '', '', 'Rua Jatobá', 's/n', '04', '11', 'Jardim', 'Sumaré', ''],
    ['7', '', '', 'Rua Jatobá', '0', '02', '11', 'Jardim', 'Sumaré', ''],
    ['8', '', '', 'Rua Jatobá', '120', '', '', 'Jardim', 'Hortolândia', ''],
  ] });
  const miss = index.search({ street: 'Rua Jatobá', number: '120', city: 'sumare' });
  assert.equal(miss.total, 0);
  assert.equal(miss.numberContext.total, 7);
  assert.equal(miss.numberContext.withoutNumber, 2);
  assert.equal(miss.numberContext.withoutNumberSearch, false);
  assert.deepEqual(miss.numberContext.nearby, ['30', '125', '125-A', '155', '900']);
  const hit = index.search({ street: 'Rua Jatobá', number: '125', city: 'sumare' });
  assert.equal(hit.total, 2);
  assert.ok(!hit.numberContext.nearby.some(value => value.startsWith('125')), 'Números já encontrados não são sugeridos.');
  const withoutNumber = index.search({ street: 'Rua Jatobá', number: 's/n', city: 'sumare' });
  assert.equal(withoutNumber.numberContext.withoutNumberSearch, true);
  assert.deepEqual(withoutNumber.numberContext.nearby, []);
  assert.deepEqual(withoutNumber.results.map(row => row.lote), ['02', '04'], 'Sem número, a ordem segue quadra e lote.');
  assert.equal(index.search({ street: 'Rua Jatobá', number: '7000', city: 'americana' }).numberContext.total, 0);
});

test('resultados seguem rua, cidade, número, quadra e lote, com o nome exato da rua primeiro', () => {
  const index = createMatriculaSearch({ columns, records: [
    ['1', '', '', 'Rua Antônio Jatobá', '1', '', '', '', 'Sumaré', ''],
    ['2', '', '', 'Rua Jatobá', 's/n', '10', '02', '', 'Sumaré', ''],
    ['3', '', '', 'Rua Jatobá do Sul', '5', '', '', '', 'Sumaré', ''],
    ['4', '', '', 'Rua Jatobá', '100', '', '', '', 'Sumaré', ''],
    ['5', '', '', 'RUA JATOBA', '9', '', '', '', 'Sumaré', ''],
    ['6', '', '', 'Rua Jatobá', '0', '2', '02', '', 'Sumaré', ''],
    ['7', '', '', 'Rua Jatobá', 's/nº', '01', '01', '', 'Sumaré', ''],
    ['8', '', '', 'Rua Jatobá', '9', '', '', '', 'Hortolândia', ''],
  ] });
  assert.deepEqual(index.search({ street: 'jatoba' }).results.map(row => row.matricula), ['8', '5', '4', '7', '6', '2', '3', '1']);
  assert.deepEqual(index.search({ street: 'jatoba' }).suggestions, ['Rua Jatobá', 'Rua Jatobá do Sul', 'Rua Antônio Jatobá']);
});

test('cidade selecionada informa quantos registros a mesma busca encontra nas outras cidades', () => {
  const index = createMatriculaSearch({ columns, records: [
    ['1', '', '', 'Rua Jatobá', '10', '', '', '', 'Sumaré', ''],
    ['2', '', '', 'Rua Jatobá', '20', '', '', '', 'Hortolândia', ''],
    ['3', '', '', 'Rua Jatobá', '30', '', '', '', 'HORTOLANDIA', ''],
    ['4', '', '', 'Rua Jatobá', '10', '', '', '', '', ''],
    ['5', '', '', 'Rua Jatobá', '10', '', '', '', '0', ''],
    ['6', '', '', 'Rua Jatobá', '40', '', '', '', 'Campinas', ''],
  ] });
  const sumare = index.search({ street: 'jatoba', city: 'sumare' });
  assert.equal(sumare.total, 1);
  assert.deepEqual(sumare.cityContext, { withoutCity: 2, cities: [
    { value: 'hortolandia', label: 'Hortolândia', total: 2 }, { value: 'campinas', label: 'Campinas', total: 1 },
  ] });
  const number = index.search({ street: 'jatoba', number: '10', city: 'hortolandia' });
  assert.equal(number.total, 0);
  assert.deepEqual(number.cityContext, { withoutCity: 2, cities: [{ value: 'sumare', label: 'Sumaré', total: 1 }] }, 'Conta só o que passa em todos os filtros, inclusive o número.');
  assert.equal(number.numberContext.total, 2, 'O contexto do número continua restrito à cidade selecionada.');
  assert.equal(index.search({ street: 'jatoba' }).cityContext, null, 'Sem cidade selecionada não há o que oferecer.');
  assert.equal(index.search({ street: 'jatoba', number: '40', city: 'campinas' }).cityContext, null);
});

test('indicador fiscal aceita o início a partir de seis dígitos', () => {
  const index = createMatriculaSearch({ columns, records: [
    ['1', '1.135.1038.050.4', '', 'Rua A', '', '', '', '', '', ''],
    ['2', '1.135.1038.050.4.01', '', 'Rua A', '', '', '', '', '', ''],
    ['3', '1.135.1038.050.4.02', '', 'Rua A', '', '', '', '', '', ''],
    ['4', '1.135.1038.051.2', '', 'Rua A', '', '', '', '', '', ''],
    ['5', '05.01.002.0109.001', '', 'Rua B', '', '', '', '', '', ''],
    ['6', '1.135', '', 'Rua C', '', '', '', '', '', ''],
  ] });
  const found = fiscal => index.search({ fiscal }).results.map(row => row.matricula).sort();
  assert.deepEqual(found('1.135.1038.050.4'), ['1', '2', '3'], 'O indicador do lote encontra as unidades.');
  assert.deepEqual(found('1.135.1038.050.4.01'), ['2']);
  assert.deepEqual(found('113510380504-02'), ['3']);
  assert.deepEqual(found('1.135.1038'), ['1', '2', '3', '4'], 'O início da quadra fiscal lista os lotes.');
  assert.deepEqual(found('1.135'), ['6'], 'Abaixo de seis dígitos o indicador precisa ser completo.');
  assert.deepEqual(found('05.01.002'), ['5']);
  assert.deepEqual(found('5.01.002.0109.001'), ['5']);
});

test('busca no endereço da página: nomes legíveis, Sumaré implícita e volta sem perdas', () => {
  const search = { ...initialFilters, street: ' Rua das Flores ', number: '120', lot: '7' };
  const params = searchToParams(search, 3);
  assert.equal(params.toString(), 'rua=Rua+das+Flores&numero=120&lote=7&pagina=3', 'Sumaré fica fora do endereço e os valores sem espaços nas pontas.');
  assert.deepEqual(paramsToSearch(params), { filters: { ...initialFilters, street: 'Rua das Flores', number: '120', lot: '7' }, page: 3 });
  assert.equal(searchToParams({ ...initialFilters, q: 'jatoba', city: '' }).toString(), 'cidade=todas&texto=jatoba');
  assert.equal(paramsToSearch(new URLSearchParams('texto=jatoba&cidade=todas')).filters.city, '', 'cidade=todas volta como todas as cidades.');
  assert.equal(paramsToSearch(new URLSearchParams('indicador=1.135.1038&cidade=hortolandia')).filters.city, 'hortolandia');
  assert.equal(paramsToSearch(new URLSearchParams('rua=A')).filters.city, 'sumare', 'Sem cidade no endereço, a busca é em Sumaré.');
  assert.equal(paramsToSearch(new URLSearchParams('')), null, 'Endereço sem busca não dispara consulta.');
  assert.equal(paramsToSearch(new URLSearchParams('cidade=todas&pagina=2&rua=++')), null, 'Cidade, página e espaços não bastam como busca.');
  assert.equal(paramsToSearch(new URLSearchParams('rua=A&pagina=-4')).page, 1);
  assert.equal(paramsToSearch(new URLSearchParams('rua=A&pagina=abc')).page, 1);
  assert.equal(paramsToSearch(new URLSearchParams('texto=' + 'a'.repeat(500))).filters.q.length, 180, 'Valores longos são cortados.');
  assert.equal(searchToParams(paramsToSearch(new URLSearchParams('numero=s%2Fn&bairro=Jd.+Amanda')).filters).toString(), 'numero=s%2Fn&bairro=Jd.+Amanda');
});

test('paginação não perde registros nem repete linhas', () => {
  const index = createMatriculaSearch({ columns, records: Array.from({ length: 55 }, (_, i) => [String(i + 1), '', '', 'Rua A', '', '', '', '', '', '']) });
  const results = [1, 2, 3].flatMap(page => index.search({ street: 'Rua A', page: String(page) }).results);
  assert.equal(results.length, 55);
  assert.equal(new Set(results.map(row => row.id)).size, 55);
  assert.equal(index.search({ street: 'Rua A', page: '99999' }).page, 3);
});

test('base real: contagem, registro conhecido e distinção por lote', () => {
  const started = performance.now();
  const index = getMatriculaSearch();
  assert.equal(index.metadata.total, 171239);
  const result = index.search({ street: 'r. jatoba', city: 'sumare', neighborhood: 'basilicata', lot: '04-B', block: '11' });
  assert.ok(result.results.some(row => row.matricula === '226740' && row.numero === 's/nº'));
  assert.ok(!result.results.some(row => row.matricula === '226739'));
  const miss = index.search({ street: 'Rua Jatobá', number: '120', city: 'sumare' });
  assert.equal(miss.total, 0);
  assert.equal(miss.numberContext.total, 56);
  assert.equal(miss.numberContext.withoutNumber, 37);
  assert.ok(miss.numberContext.nearby.includes('125'));
  assert.equal(index.search({ street: 'Rua Jatobá', number: 's/n', city: 'sumare' }).total, 37);
  const otherCity = index.search({ registration: '226740', city: 'hortolandia' });
  assert.equal(otherCity.total, 0);
  assert.deepEqual(otherCity.cityContext.cities.map(city => city.value), ['sumare']);
  assert.ok(index.search({ fiscal: '1.135.1038.050.4' }).results.some(row => row.matricula === '226740' && row.indicadorFiscal === '1.135.1038.050.4.01'));
  console.log(`Base carregada e consultada em ${Math.round(performance.now() - started)} ms; ${index.metadata.unavailable} registros sem matrícula válida.`);
});

test('número no nome da rua vale por extenso ou em algarismo', () => {
  assert.deepEqual(['Rua Sete de Modelo', 'Rua 07 de Modelo', 'Rua Vinte e Um', 'Rua 21', 'Rua Trinta e Um', 'Rua Vinte', 'Rua Primeiro de Modelo'].map(name => parseStreet(name).key), ['7 modelo', '7 modelo', '21', '21', '31', '20', '1 modelo']);
  const service = createMatriculaSearch({ columns, records: ['Rua Sete de Modelo', 'Rua 7 de Modelo', 'Rua 21 de Modelo', 'Rua Modelo'].map((street, index) => [String(index + 1), '', 'Urbano', street, '', '', '', '', 'Sumaré', 'Lote']) });
  for (const street of ['sete de modelo', '7 de modelo', 'Rua 07 de Modelo']) assert.deepEqual(service.search({ street }).results.map(row => row.matricula).sort(), ['1', '2'], street);
  assert.equal(service.metadata.streets.length, 3, 'as duas grafias são uma rua só no catálogo');
  const dates = createMatriculaSearch({ columns, records: ['Rua 07', 'Rua 10', 'Rua 7 de Setembro', 'Rua 15 de Novembro', 'Rua Vinte e Cinco de Dezembro'].map((street, index) => [String(index + 1), '', 'Urbano', street, '', '', '', '', 'Sumaré', 'Lote']) });
  const catalog = prepareStreetCatalog(dates.metadata.streets);
  for (const [typed, expected] of [['sete de set', ['Rua 7 de Setembro']], ['quinz', ['Rua 15 de Novembro']], ['15 de nove', ['Rua 15 de Novembro']], ['25 de dez', ['Rua Vinte e Cinco de Dezembro']], ['rua dez', ['Rua 10']]]) {
    assert.deepEqual(dates.search({ street: typed }).results.map(row => row.endereco), expected, typed);
    assert.deepEqual(matchStreetSuggestions(catalog, typed, '').map(street => street.name), expected, typed);
  }
});

test('nome entre aspas vale só ele, e os bairros vêm nos metadados por tamanho', () => {
  const service = createMatriculaSearch({ columns, records: [['Rua Modelo', 'JARDIM INVENTADO'], ['Rua Modelo Novo', 'JARDIM INVENTADO II'], ['Av. Modelo', 'JARDIM INVENTADO II']].map(([street, place], index) => [String(index + 1), '', 'Urbano', street, '', '1', '1', place, 'Sumaré', 'Lote']) });
  assert.equal(service.search({ street: 'rua modelo' }).total, 3);
  assert.deepEqual(service.search({ street: '"Rua Modelo"' }).results.map(row => row.matricula), ['1']);
  assert.equal(service.search({ neighborhood: 'jardim inventado' }).total, 3);
  assert.equal(service.search({ neighborhood: '"Jd. Inventado"' }).total, 1);
  assert.deepEqual(service.metadata.neighborhoods, [{ name: 'JARDIM INVENTADO II', city: 'sumare', total: 2 }, { name: 'JARDIM INVENTADO', city: 'sumare', total: 1 }]);
});

test('planta: quadras inteiras com os achados marcados, ou os bairros e quadras para escolher', () => {
  const row = (matricula, street, number, lot, block, place = 'JARDIM INVENTADO') => [matricula, '', 'Urbano', street, number, lot, block, place, 'Sumaré', 'Lote'];
  const service = createMatriculaSearch({ columns, records: [
    row('1', 'Rua Modelo', '100', '1', '01'), row('2', 'Rua 07', '', '2', '01'), row('3', 'Rua Modelo', '120', '3', '1'), row('4', 'Rua Outra', '8', '4', '1'), row('5', 'Rua Modelo', '', '', ''),
    ...Array.from({ length: 13 }, (_, index) => row(String(100 + index), 'Rua das Peras', '', '1', ['AA', 'B', '10', '9'][index] || String(index + 20), 'PARQUE INVENTADO')),
  ] });
  const drawn = service.plan({ street: 'rua modelo' });
  assert.deepEqual([drawn.total, drawn.looseTotal, drawn.loose.map(record => record.matricula), drawn.blocks.length], [3, 1, ['5'], 1], '"01" e "1" são a mesma quadra');
  assert.deepEqual(drawn.blocks[0].records.map(record => [record.matricula, Boolean(record.match)]).sort(), [['1', true], ['2', false], ['3', true], ['4', false]]);
  const guess = service.plan({ street: 'rua modelo', number: '110' });
  assert.equal(guess.total, 0);
  assert.deepEqual([guess.guess[0].between, guess.guess[0].numbers], [['1', '3'], [100, 120]]);
  const choose = service.plan({ neighborhood: 'parque inventado' });
  assert.equal(choose.blocks, null);
  assert.equal(choose.places[0].blockCount, 13);
  assert.deepEqual([...choose.places[0].blocks.slice(0, 2), ...choose.places[0].blocks.slice(-2)].map(block => block.name), ['9', '10', 'B', 'AA']);
  assert.equal(service.plan({}).needsQuery, true);
  assert.equal(service.plan({ q: 'nadaparecido' }).total, 0);
});

test('API exige autenticação e retorna metadados e páginas', async () => {
  const app = express();
  app.use('/api/matriculas', createMatriculaRouter((req, res, next) => {
    if (req.headers.authorization !== 'test-session') return res.sendStatus(401);
    next();
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/matriculas`;
  try {
    assert.equal((await fetch(base)).status, 401);
    assert.equal((await fetch(`${base}/metadata`)).status, 401);
    assert.equal((await fetch(`${base}/planta?registration=226740`)).status, 401);
    const headers = { Authorization: 'test-session' };
    const metadata = await (await fetch(`${base}/metadata`, { headers })).json();
    assert.equal(metadata.total, 171239);
    assert.ok(metadata.streets.some(street => street.name === 'Rua Jatobá' && street.cities.includes('sumare')));
    assert.ok(metadata.streets.every(street => Object.keys(street).sort().join(',') === 'cities,name'));
    const response = await fetch(`${base}?registration=226740`, { headers });
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const data = await response.json();
    assert.ok(data.results.some(row => row.endereco === 'Rua Jatobá'));
    const plan = await (await fetch(`${base}/planta?registration=226740`, { headers })).json();
    assert.ok(plan.blocks.some(block => block.records.some(record => record.match && record.endereco === 'Rua Jatobá')));
  } finally { await new Promise(resolve => server.close(resolve)); }
});

// O que o campo único do Buscador de Matrículas entende, e a planta que sai dos registros. Ruas e bairros inventados.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guessNumber, lotsOf, sidesOf } from '../src/utils/matriculaPlan.js';
import { applyPatch, filledFields, readSearch, requestOf } from '../src/utils/matriculaQuery.js';
import { initialFilters } from '../src/utils/matriculaSearchParams.js';
import { prepareStreetCatalog } from '../src/utils/matriculaStreets.js';

const streets = prepareStreetCatalog(['Rua Ipê Amarelo', 'Rua Ipê Roxo', 'Rua 06', 'Avenida 06', 'Rua 24 de Maio', 'Rua Q', 'Rua Modelo', 'Rua Vila Modelo', 'Rua Quinze de Outubro'].map(name => ({ name, cities: ['sumare'] })).concat({ name: 'Rua dos Tachos', cities: ['hortolandia'] }));
const neighborhoods = [
  { name: 'JARDIM EXEMPLO', city: 'sumare', total: 900 }, { name: 'JARDIM EXEMPLO II', city: 'sumare', total: 1200 }, { name: 'BAIRRO RESIDENCIAL MODELO', city: 'sumare', total: 300 },
  { name: 'VILA FICTÍCIA', city: 'hortolandia', total: 500 }, { name: 'CENTRO', city: 'sumare', total: 90 }, { name: 'PARQUE 9', city: 'sumare', total: 40 },
];
const catalog = { streets, neighborhoods, cities: [{ value: 'sumare', label: 'Sumaré' }, { value: 'hortolandia', label: 'Hortolândia' }] };
const first = (text, filters) => readSearch(text, catalog, filters)[0]?.patch;
const reads = cases => { for (const [text, expected] of cases) assert.deepEqual(first(text), expected, text); };

test('endereço: o número no fim, com vírgula ou sem, e a rua que já tem número no nome', () => reads([
  ['Rua Ipê Amarelo, 120', { street: 'Rua Ipê Amarelo', number: '120' }],
  ['rua ipe amarelo 120', { street: 'rua ipe amarelo', number: '120' }],
  ['ipê roxo 120-A', { street: 'ipê roxo', number: '120-A' }],
  ['Rua Ipê Amarelo nº 1.486', { street: 'Rua Ipê Amarelo', number: '1.486' }],
  ['R. Ipê Roxo s/n', { street: 'R. Ipê Roxo', number: 's/n' }],
  ['Rua 6', { street: 'Rua 6' }],
  ['Rua 6, 120', { street: 'Rua 6', number: '120' }],
  ['Av 6 120', { street: 'Av 6', number: '120' }],
  ['Rua 24 de Maio 55', { street: 'Rua 24 de Maio', number: '55' }],
]));

test('quadra e lote, por extenso ou abreviados, em qualquer ordem', () => reads([
  ['Jardim Exemplo quadra 11 lote 4-B', { neighborhood: 'Jardim Exemplo', block: '11', lot: '4-B' }],
  ['Jd Exemplo Q 11 L 04', { neighborhood: 'Jd Exemplo', block: '11', lot: '04' }],
  ['lote 7, quadra B, jd. exemplo', { neighborhood: 'jd. exemplo', block: 'B', lot: '7' }],
  ['q11 l4', { block: '11', lot: '4' }],
  ['qd. 11 lt. 04 - B', { block: '11', lot: '04-B' }],
  ['Rua Q', { street: 'Rua Q' }],
  ['Rua Q 11', { street: 'Rua Q', number: '11' }],
]));

test('endereço inteiro, como vem no contrato ou no IPTU', () => reads([
  ['Rua Ipê Amarelo, 120, Jardim Exemplo, Sumaré - SP', { street: 'Rua Ipê Amarelo', number: '120', neighborhood: 'Jardim Exemplo', city: 'sumare' }],
  ['Rua Ipê Amarelo 120 Jd Exemplo', { street: 'Rua Ipê Amarelo', number: '120', neighborhood: 'Jd Exemplo' }],
  ['ipê roxo 15 vila fictícia hortolândia', { street: 'ipê roxo', number: '15', neighborhood: 'vila fictícia', city: 'hortolandia' }],
  ['Vila Fictícia, Hortolândia, CEP 13180-000', { neighborhood: 'Vila Fictícia', city: 'hortolandia' }],
  ['Rua Vila Modelo 12', { street: 'Rua Vila Modelo', number: '12' }],
  ['rua ipe roxo 120 centro', { street: 'rua ipe roxo', number: '120', neighborhood: 'centro' }],
  ['Rua 24 de Maio 55 Centro Sumaré', { street: 'Rua 24 de Maio', number: '55', neighborhood: 'Centro', city: 'sumare' }],
]));

test('matrícula e indicador fiscal', () => {
  reads([
    ['226740', { registration: '226740' }], ['226.740', { registration: '226740' }],
    ['matrícula nº 226.740', { registration: '226740' }], ['mat 123', { registration: '123' }],
    ['1.135.1038.050.4', { fiscal: '1.135.1038.050.4' }], ['indicador fiscal 05.01.002', { fiscal: '05.01.002' }], ['113510380504', { fiscal: '113510380504' }],
  ]);
  assert.equal(requestOf({ ...initialFilters, registration: '1' }).city, '', 'a cidade escolhida não esconde uma matrícula');
  assert.equal(requestOf({ ...initialFilters, street: 'a' }).city, 'sumare');
});

test('número sozinho é o que falta na busca que já está na tela', () => {
  const fields = filters => readSearch('12', catalog, { ...initialFilters, ...filters }).map(option => Object.keys(option.patch)[0]);
  assert.deepEqual(fields({}), ['registration']);
  assert.deepEqual(fields({ street: 'Rua 6' }), ['number', 'block', 'registration']);
  assert.deepEqual(fields({ neighborhood: 'Jardim Exemplo' }), ['block', 'registration']);
  assert.deepEqual(fields({ neighborhood: 'Jardim Exemplo', block: '11' }), ['lot', 'registration']);
  assert.deepEqual(Object.keys(readSearch('4-B', catalog)[0].patch), ['q']);
  assert.deepEqual(readSearch('226.740', catalog, { ...initialFilters, street: 'Rua 6' })[0].patch, { registration: '226740' }, 'comprido demais para número de casa');
});

test('nomes da outra cidade são oferecidos com ela, sem trocar a escolhida', () => {
  const [typed, place] = readSearch('vila ficticia', catalog);
  assert.deepEqual(typed.patch, { neighborhood: 'vila ficticia' });
  assert.deepEqual([place.city, place.patch], ['Hortolândia', { neighborhood: '"VILA FICTÍCIA"', city: 'hortolandia' }]);
  assert.deepEqual(readSearch('tachos 12', catalog)[1].patch, { city: 'hortolandia', street: '"Rua dos Tachos"', number: '12' });
  assert.equal(readSearch('vila ficticia, sumaré', catalog).length, 1, 'a cidade escrita vale mais');
  assert.equal(readSearch('vila ficticia', catalog, { ...initialFilters, city: '' })[1].city, undefined, 'com todas as cidades não há outra');
});

test('ruas e bairros da base aparecem enquanto se escreve, com o resto do que foi escrito', () => {
  const options = readSearch('ipe 120', catalog);
  assert.deepEqual(options.map(option => option.name), [undefined, 'Rua Ipê Amarelo', 'Rua Ipê Roxo']);
  assert.deepEqual(options[1].patch, { street: '"Rua Ipê Amarelo"', number: '120' });
  assert.deepEqual(readSearch('exemplo', catalog).map(option => option.name), [undefined, 'JARDIM EXEMPLO II', 'JARDIM EXEMPLO']);
  assert.equal(readSearch('jardim exemplo', catalog)[1].name, 'JARDIM EXEMPLO', 'o nome igual vem antes do maior');
  assert.deepEqual(readSearch('modelo', catalog).slice(1).map(option => option.kind), ['street', 'street', 'neighborhood']);
  assert.equal(first('bairro modelo').neighborhood, 'bairro modelo');
  assert.deepEqual(readSearch('bairro modelo', catalog)[1].patch, { neighborhood: '"BAIRRO RESIDENCIAL MODELO"' });
  assert.deepEqual(first('Parque 9'), { neighborhood: 'Parque 9' }, 'o número faz parte do nome');
  assert.deepEqual(readSearch('15 de out', catalog).map(option => option.name), [undefined, 'Rua Quinze de Outubro'], 'número por extenso ou em algarismo');
  assert.deepEqual(readSearch('quinz', catalog).map(option => option.name), [undefined, 'Rua Quinze de Outubro'], 'ainda sendo escrito');
  assert.deepEqual(readSearch('nadaparecido', catalog).map(option => option.patch), [{ q: 'nadaparecido' }]);
  assert.deepEqual(readSearch('   ', catalog), []);
  assert.deepEqual(readSearch('qualquer nome', { streets: [] })[0].patch, { street: 'qualquer nome' }, 'sem a lista de ruas ainda dá para buscar');
});

test('o que se escreve depois completa a busca, ou começa outra', () => {
  const street = { ...initialFilters, city: '', street: 'Rua 6' };
  assert.deepEqual(filledFields(applyPatch(street, { number: '12' })), [['street', 'Rua 6'], ['number', '12']]);
  assert.deepEqual(filledFields(applyPatch({ ...street, number: '12' }, { neighborhood: '"JARDIM EXEMPLO"' })), [['street', 'Rua 6'], ['number', '12'], ['neighborhood', 'JARDIM EXEMPLO']]);
  assert.deepEqual(filledFields(applyPatch({ ...street, number: '12' }, { street: 'Rua Q' })), [['street', 'Rua Q']]);
  assert.deepEqual(filledFields(applyPatch({ ...initialFilters, neighborhood: 'A', block: '1', lot: '2' }, { block: '3' })), [['neighborhood', 'A'], ['block', '3']]);
  assert.deepEqual(filledFields(applyPatch({ ...initialFilters, registration: '1' }, { block: '3' })), [['block', '3']]);
  assert.equal(applyPatch(street, { registration: '9' }).city, '', 'a cidade escolhida continua');
});

// Uma quadra inventada: a Rua 07 mudou de nome para Rua Modelo, e a base tem os dois.
let id = 0;
const record = (lote, endereco, numero = '', more = {}) => { id += 1; return { id, lote, endereco, numero, match: endereco === 'Rua Modelo', ...more }; };
const block = () => [
  record('10', 'Rua Ipê', '310'), record('02', 'Rua 07'), record('01', 'Rua Modelo', '100'), record('03', 'Rua 07'), record('04-A', 'Rua Modelo', '131'), record('04', 'Rua Modelo', '130'), record('05', 'Rua 07'),
  record('06', 'RUA MODELO', '150'), record('07', 'Rua das Flores'), record('08', ''), record('09', 'Rua Ipê', '330'), record('04', 'Rua 07'), record('Área Verde 1', ''), record('B', 'Rua Ipê'),
];

test('os lotes ficam em ordem, e um lote com dois registros é um só', () => {
  const lots = lotsOf(block());
  assert.deepEqual(lots.map(lot => lot.label), ['01', '02', '03', '04', '04-A', '05', '06', '07', '08', '09', '10', 'B', 'Área Verde 1']);
  assert.equal(lots[3].records.length, 2);
  assert.deepEqual([lots[0].match, lots[1].match, lots.at(-1).lot], [true, false, false]);
});

test('ruas que se alternam são o mesmo lado, com o nome atual na frente', () => {
  const sides = sidesOf(lotsOf(block()));
  assert.deepEqual(sides.map(side => [side.names, side.lots[0].label, side.lots.at(-1).label]), [
    [['Rua Modelo', 'Rua 07'], '01', '06'], [['Rua das Flores'], '07', '08'], [['Rua Ipê'], '09', 'B'], [[], 'Área Verde 1', 'Área Verde 1'],
  ]);
  assert.equal(sides.at(-1).areas, true);
  const corner = [...Array.from({ length: 4 }, (_, index) => record(String(index + 1), 'Rua Ipê')), ...Array.from({ length: 9 }, (_, index) => record(String(index + 5), 'Rua Modelo')), record('14', 'Rua Ipê')];
  assert.deepEqual(sidesOf(lotsOf(corner)).map(side => side.names[0]), ['Rua Ipê', 'Rua Modelo', 'Rua Ipê'], 'a mesma rua na outra ponta é outro lado');
  assert.deepEqual(sidesOf([]), []);
  assert.equal(sidesOf(lotsOf([record('1', ''), record('2', '')])).length, 1, 'quadra sem nenhuma rua');
});

test('número que não está na base: entre os vizinhos do mesmo lado da rua', () => {
  assert.deepEqual(guessNumber(block(), 140), { between: ['4', '6'], numbers: [130, 150] });
  assert.deepEqual(guessNumber(block(), 120), { between: ['1', '4'], numbers: [100, 130] });
  assert.equal(guessNumber(block(), 141), null, 'só há um número ímpar');
  assert.equal(guessNumber(block(), 400), null, 'fora do trecho conhecido');
  assert.equal(guessNumber(block().map(record => (record.numero === '150' ? { ...record, numero: '1150' } : record)), 300), null, 'um salto desse tamanho é erro da base');
  assert.equal(guessNumber(block(), 320), null, 'a outra rua não foi a buscada');
});

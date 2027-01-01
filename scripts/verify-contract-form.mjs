// As regras do formulário de contrato: o que falta, o rascunho, e preencher a partir do cliente e do imóvel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { contractProblems, contractPropertyLabel, isContractDraft, partProgress, paymentGap, requestText, validCpf } from '../frontend/src/utils/contractForm.js';
import { agreeMarital, closeGap, emptyContract, fillFromClient, fillFromProperty, hasContent, maritalOptions, samePerson } from '../frontend/src/utils/contractFill.js';
import { normalizeAndValidateContractData } from '../api/contractGenerator.js';

const person = (nome, more = {}) => ({ nome, cpf: '529.982.247-25', rg: '123', orgaoEmissor: 'SSP', ufRg: 'SP', genero: 'M', estadoCivil: 'solteiro', endereco: 'Rua de teste, 100', ...more });
const fixture = () => ({
  vendedores: [person('Vendedor de teste')],
  compradores: [person('Comprador de teste')],
  imovel: { categoria: 'apartamento', matricula: '12345', cartorio: 'Cartório de teste', endereco: 'Rua de teste, 300', descricao: '' },
  valores: { valorImovel: 380000, sinal: 10000, fgts: 10000, recursosProprios: 60000, financiamento: 300000, reservaDocumentacao: 5000, banco: 'Banco de teste', prazoDias: 120 },
  contrato: { cidade: 'Sumaré', data: '2026-10-06' },
});
const edited = change => { const data = fixture(); change(data); return data; };
const fields = data => contractProblems(data).map(problem => problem.field);
const server = data => { try { normalizeAndValidateContractData(data); return true; } catch { return false; } };

test('contrato completo não tem pendências e o servidor aceita', () => {
  assert.deepEqual(contractProblems(fixture()), []);
  assert.ok(server(fixture()));
  assert.deepEqual(partProgress(fixture()).map(part => part.done), [1, 1, 1, 1, 1]);
});

test('sem pendências na tela, o servidor nunca recusa', () => {
  const broken = [
    ...['nome', 'cpf', 'rg', 'estadoCivil', 'endereco'].flatMap(key => ['vendedores', 'compradores'].map(group => data => { data[group][0][key] = ' '; })),
    ...['categoria', 'matricula', 'cartorio', 'endereco'].map(key => data => { data.imovel[key] = ''; }),
    data => { data.compradores[0].cpf = '111.111.111-11'; }, data => { data.valores.sinal += 100; }, data => { data.valores.fgts = -1; }, data => { data.valores.valorImovel = 0; },
    data => { data.valores.banco = ''; }, data => { data.valores.prazoDias = 0; }, data => { data.valores.prazoDias = 731; }, data => { data.contrato.cidade = ''; }, data => { data.contrato.data = '2026-02-30'; }, data => { data.contrato.data = ''; },
    data => { data.valores.reservaDocumentacao = 1000000000; },
  ];
  for (const change of broken) {
    const data = edited(change);
    assert.equal(server(data), false, change.toString());
    assert.notDeepEqual(fields(data), [], change.toString());
  }
});

test('sem financiamento, banco e prazo não são pedidos', () => {
  const data = edited(item => { Object.assign(item.valores, { financiamento: 0, recursosProprios: 360000, banco: '', prazoDias: 0 }); });
  assert.deepEqual(contractProblems(data), []);
  assert.ok(server(data));
  delete data.valores.prazoDias;
  assert.equal(normalizeAndValidateContractData(data).valores.prazoDias, 0, 'guarda um número, que a página sabe abrir de novo');
});

test('cada pendência diz de quem é e se falta ou está errada', () => {
  const data = edited(item => { item.vendedores.push(person('', { cpf: '111.111.111-11', ufRg: 'S1' })); });
  assert.deepEqual(contractProblems(data).map(({ field, owner, missing }) => [field, owner, missing]), [
    ['vendedores.1.nome', '2º vendedor', true], ['vendedores.1.ufRg', '2º vendedor', false], ['vendedores.1.cpf', '2º vendedor', false],
  ]);
  assert.ok(validCpf('529.982.247-25'));
  assert.equal(validCpf('123'), false);
});

test('a descrição da matrícula dispensa os outros dados do imóvel, mas não o pagamento', () => {
  const data = edited(item => { item.imovel = { categoria: '', matricula: '', cartorio: '', endereco: '', descricao: 'Descrição jurídica de teste' }; });
  assert.deepEqual(contractProblems(data), []);
  data.imovel.descricao = '';
  assert.equal(contractProblems(data).length, 4);
});

test('a conta do pagamento: o que falta, o que sobra e a reserva de fora', () => {
  assert.equal(paymentGap(fixture().valores), 0);
  const short = edited(item => { item.valores.financiamento = 280000.55; });
  assert.equal(paymentGap(short.valores), 19999.45);
  assert.match(contractProblems(short)[0].message, /^Faltam R\$ 19\.999,45 /);
  assert.equal(closeGap(short.valores, 'recursosProprios').recursosProprios, 79999.45);
  assert.equal(paymentGap(closeGap(short.valores, 'financiamento')), 0);
  const over = edited(item => { item.valores.fgts = 20000; });
  assert.match(contractProblems(over)[0].message, /^A soma passa R\$ 10\.000,00 /);
  assert.equal(contractProblems(over)[0].missing, false);
  assert.equal(closeGap(over.valores, 'recursosProprios').recursosProprios, 50000);
  assert.equal(closeGap(edited(item => { item.valores.fgts = 100000; }).valores, 'sinal'), null, 'não há de onde tirar');
});

test('formulário vazio: nada feito, e só a data e a cidade já vêm prontas', () => {
  const parts = partProgress(emptyContract('2026-12-31'));
  assert.deepEqual(parts.map(part => [part.id, part.pending, part.done]), [['vendedores', 5, 0], ['compradores', 5, 0], ['imovel', 4, 0], ['valores', 1, 0], ['contrato', 0, 1]]);
  assert.equal(hasContent(emptyContract('2026-12-31')), false);
  assert.ok(hasContent(fixture()));
});

test('a lista para pedir o que falta junta por pessoa', () => {
  const data = edited(item => { item.vendedores[0].rg = ''; item.vendedores[0].endereco = ''; item.compradores[0] = person('', { cpf: '123' }); item.imovel.cartorio = ''; });
  assert.equal(requestText(contractProblems(data), data), 'Para o contrato, falta:\nVendedor (Vendedor de teste): RG, endereço\nComprador: nome completo, CPF (conferir)\nImóvel: cartório');
});

test('escolher o imóvel do mapa preenche o vendedor, sem misturar documentos', () => {
  const property = { id: 7, address: 'Rua Nova, 1', propertyType: 'Sobrado', ownerName: 'Dona de Teste', price: 400000 };
  const filled = fillFromProperty(fixture(), property);
  assert.deepEqual(filled.imovel, { categoria: 'casa', matricula: '12345', cartorio: 'Cartório de teste', endereco: 'Rua Nova, 1', descricao: '', propertyId: 7 });
  assert.deepEqual([filled.vendedores[0].nome, filled.vendedores[0].cpf, filled.vendedores[0].rg, filled.valores.valorImovel], ['Dona de Teste', '', '', 400000]);
  const same = fillFromProperty(fixture(), { ...property, ownerName: 'VENDEDOR DE TESTE' });
  assert.equal(same.vendedores[0].rg, '123', 'a mesma pessoa continua com os documentos');
  const typed = emptyContract('2026-12-31');
  typed.vendedores[0].rg = '999';
  assert.equal(fillFromProperty(typed, property).vendedores[0].rg, '999', 'sem nome ainda, o que foi digitado é dela');
  const other = fillFromProperty(filled, { id: 8, address: 'Rua Outra, 2', propertyType: 'Lote', ownerName: '', price: null });
  assert.deepEqual([other.imovel.matricula, other.imovel.cartorio, other.imovel.categoria, other.valores.valorImovel], ['', '', 'terreno', 400000]);
});

test('escolher o cliente traz imóvel, valores e os documentos do último contrato', () => {
  const client = { nome: 'Comprador de Teste', cpf: '52998224725', imovel: 'AP1 - Teste', matricula: '777', cidade: 'Hortolândia', valorFinanciado: '250000' };
  const contract = { compradores: [person('Outra pessoa', { cpf: '111.444.777-35', rg: '1' }), person('Comprador de teste', { genero: 'F', estadoCivil: 'casada', rg: '55', endereco: 'Rua Antiga, 5' })] };
  const filled = fillFromClient(emptyContract('2026-12-31'), { client, contract, simulation: { propertyValue: '300000', financed: '240000', bank: 'BRADESCO' } });
  assert.deepEqual(filled.compradores, [person('Comprador de Teste', { genero: 'F', estadoCivil: 'casada', rg: '55', endereco: 'Rua Antiga, 5' })]);
  assert.deepEqual([filled.imovel.endereco, filled.imovel.matricula, filled.contrato.cidade], ['AP1 - Teste', '777', 'Hortolândia']);
  assert.deepEqual([filled.valores.valorImovel, filled.valores.financiamento, filled.valores.recursosProprios, filled.valores.banco], [300000, 240000, 60000, 'Banco Bradesco']);
  const plain = fillFromClient(emptyContract('2026-12-31'), { client, property: { id: 3, address: 'Rua do Mapa, 3', price: 310000, propertyType: 'Casa', ownerName: 'Dona' } });
  assert.deepEqual([plain.imovel.endereco, plain.vendedores[0].nome, plain.valores.valorImovel, plain.valores.financiamento, plain.valores.recursosProprios, plain.valores.banco], ['Rua do Mapa, 3', 'Dona', 310000, 250000, 60000, 'Caixa Econômica Federal']);
  const swapped = fillFromClient(fixture(), { client: { nome: 'Quem chegou depois', cpf: null } });
  assert.deepEqual([swapped.compradores[0].nome, swapped.compradores[0].rg, swapped.compradores[0].cpf], ['Quem chegou depois', '', ''], 'o RG de outra pessoa não fica');
  assert.equal(swapped.valores.recursosProprios, 60000, 'a conta que já fechava não muda');
});

test('a mesma pessoa: pelo CPF e, sem ele, pelo nome', () => {
  assert.ok(samePerson({ nome: 'A', cpf: '529.982.247-25' }, { nome: 'B', cpf: '52998224725' }));
  assert.ok(samePerson({ nome: 'JOSÉ  da Silva' }, { nome: 'jose da silva', cpf: '1' }));
  assert.equal(samePerson({ nome: 'A', cpf: '1' }, { nome: 'A', cpf: '2' }), false);
  assert.equal(samePerson({ nome: '' }, { nome: '' }), false);
});

test('o estado civil concorda com o tratamento', () => {
  assert.deepEqual([agreeMarital('casado', 'F'), agreeMarital('Viúva', 'M'), agreeMarital('solteiro(a)', 'F'), agreeMarital('casado sob o regime de comunhão parcial', 'F'), agreeMarital('em união estável', 'F'), agreeMarital('', 'F')],
    ['casada', 'viúvo', 'solteira', 'casada sob o regime de comunhão parcial', 'em união estável', '']);
  assert.deepEqual(maritalOptions('F').slice(0, 5), ['solteira', 'casada', 'divorciada', 'viúva', 'separada judicialmente']);
});

test('o imóvel na lista usa o condomínio nos apartamentos e omite proprietário que falta', () => {
  const apartment = { code: 'AP123', propertyType: 'Apartamento', title: '249 - PORTO BELO - 2 DORM', neighborhood: 'Matão', ownerName: 'Pessoa de teste', price: 380000 };
  assert.match(contractPropertyLabel(apartment), /^AP123 - PORTO BELO - Pessoa de teste - R\$/);
  assert.match(contractPropertyLabel({ ...apartment, propertyType: 'Casa', ownerName: '' }), /^AP123 - Matão - R\$/);
});

test('o vínculo com o imóvel do mapa passa pelo servidor', () => {
  assert.equal(normalizeAndValidateContractData(edited(data => { data.imovel.propertyId = 123; })).imovel.propertyId, 123);
});

test('o rascunho volta inteiro, e guardado estragado é ignorado', () => {
  const draft = { version: 1, data: fixture(), clientId: 123, propertyId: '456' };
  assert.ok(isContractDraft(JSON.parse(JSON.stringify(draft))));
  assert.ok(isContractDraft({ ...draft, currentStep: 4, furthestStep: 5, contractMode: 'client' }), 'o da página anterior ainda serve');
  assert.equal(isContractDraft({ ...draft, version: 2 }), false);
  assert.equal(isContractDraft({ ...draft, data: { ...draft.data, vendedores: [] } }), false);
  assert.equal(isContractDraft({ ...draft, data: { ...draft.data, imovel: {} } }), false);
  assert.equal(isContractDraft(null), false);
});

// O texto que a página de Contratos mostra ao lado dos campos é o que sai no Word.
import test from 'node:test';
import assert from 'node:assert/strict';
import PizZip from 'pizzip';
import { generateContractDocx } from '../api/contractGenerator.js';
import { dateLine, paymentLines, reserveLine } from '../frontend/src/utils/contractForm.js';
import { currency, moneyToWords, partsText, personParts, propertyParts } from '../frontend/src/utils/contractText.js';

const person = (nome, genero) => ({ nome, cpf: '529.982.247-25', rg: '12.345.678-9', orgaoEmissor: 'SSP', ufRg: 'SP', estadoCivil: 'Casado', genero, endereco: 'Rua de Teste, 100 & 102' });
const contract = {
  vendedores: [person('Vendedora de Teste', 'F'), person('Vendedor de Teste', 'M')], compradores: [person('Comprador de Teste', 'M')],
  imovel: { categoria: 'Casa', matricula: '12.345', cartorio: 'Cartório de Teste', endereco: 'Rua do Imóvel, 300', descricao: '' },
  valores: { valorImovel: 380001.5, sinal: 5000, fgts: 10000, recursosProprios: 55001.5, financiamento: 310000, reservaDocumentacao: 5000, banco: 'Banco de Teste', prazoDias: 121 },
  contrato: { cidade: 'Sumaré', data: '2026-12-31' },
};
const documentXml = data => new PizZip(generateContractDocx(data)).file('word/document.xml').asText();
const paragraphs = data => documentXml(data).split('</w:p>')
  .map(xml => xml.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim());
const has = (list, text) => list.some(paragraph => paragraph.includes(text));

test('pessoas, imóvel, pagamento e data aparecem no documento com as mesmas palavras', () => {
  const list = paragraphs(contract);
  const [first, second] = contract.vendedores;
  assert.ok(list.some(paragraph => paragraph.endsWith(partsText(personParts(first, false)) + partsText(personParts(second)))));
  assert.ok(list.some(paragraph => paragraph.endsWith(partsText(personParts(contract.compradores[0])))));
  assert.ok(list.includes(partsText(propertyParts(contract.imovel))));
  assert.ok(list.includes(currency(contract.valores.valorImovel)));
  assert.ok(has(list, `(${moneyToWords(contract.valores.valorImovel)})`));
  assert.equal(paymentLines(contract.valores).length, 4);
  for (const line of paymentLines(contract.valores)) assert.ok(list.includes(partsText(line)), partsText(line));
  assert.ok(has(list, partsText(reserveLine(contract.valores))));
});

test('a data sai uma vez, com a cidade do contrato', () => {
  for (const cidade of ['Sumaré', 'Hortolândia']) {
    const contrato = { cidade, data: '2026-12-31' };
    const list = paragraphs({ ...contract, contrato });
    assert.equal(dateLine(contrato), `${cidade}, 31 de dezembro de 2026.`);
    assert.ok(list.includes(dateLine(contrato)));
  }
});

test('duas pessoas em uma frase só, mesmo com ponto no fim do endereço', () => {
  const list = paragraphs({ ...contract, vendedores: [{ ...contract.vendedores[0], endereco: 'Rua Um, 102.' }, contract.vendedores[1]] });
  assert.ok(has(list, 'à Rua Um, 102; e VENDEDOR DE TESTE, casado'));
  assert.ok(has(list, 'VENDEDOR(ES)'));
  assert.equal(has(list, 'VENDEDORE(S)'), false);
});

test('o que não tem valor não aparece no contrato', () => {
  const words = { sinal: 'pagos ao vendedor como sinal', fgts: 'pagos através do FGTS', recursosProprios: 'pagos através de recursos próprios', financiamento: 'pagos através de financiamento', reservaDocumentacao: 'será reservado o valor' };
  for (const used of [['financiamento'], ['recursosProprios'], ['sinal', 'financiamento'], ['fgts', 'recursosProprios', 'reservaDocumentacao'], Object.keys(words)]) {
    const valores = { ...contract.valores, sinal: 0, fgts: 0, recursosProprios: 0, financiamento: 0, reservaDocumentacao: 0 };
    for (const key of used) valores[key] = 10000;
    valores.valorImovel = 10000 * used.filter(key => key !== 'reservaDocumentacao').length;
    const list = paragraphs({ ...contract, valores });
    for (const [key, text] of Object.entries(words)) assert.equal(has(list, text), used.includes(key), `${key} em ${used}`);
    assert.equal(list.filter(text => /R\$ 0,00|zero reais/.test(text)).length, 0);
    assert.deepEqual(list.filter(text => /^R\$ .*, pagos /.test(text)), paymentLines(valores).map(partsText), 'a folha mostra os mesmos itens');
  }
});

test('compra à vista: nada sobre a aprovação do financiamento nem taxas do banco', () => {
  const clause = 'na hipótese de não aprovação do financiamento bancário';
  const cash = paragraphs({ ...contract, valores: { ...contract.valores, financiamento: 0, recursosProprios: 365001.5 } });
  assert.equal(has(cash, clause), false);
  assert.equal(has(cash, 'devolvido em favor dos COMPRADORES'), false);
  assert.ok(has(cash, 'emolumentos de cartório e imposto de transmissão'));
  const financed = paragraphs(contract);
  assert.ok(has(financed, clause));
  assert.ok(has(financed, 'emolumentos de cartório, taxas do banco e imposto de transmissão'));
  assert.equal(financed.length - cash.length, 3, 'saem o item do financiamento, a cláusula e o espaço dela');
});

test('o contrato não cita testemunhas', () => {
  const list = paragraphs(contract);
  assert.equal(list.some(text => /testemunha/i.test(text)), false);
  assert.ok(list.some(text => text.endsWith('em 03 (três) vias de igual teor e forma.')));
});

test('uma linha de assinatura para cada pessoa, mais a da imobiliária', () => {
  const lines = list => list.filter(text => text.includes('_____')).length;
  const [first, second] = contract.vendedores;
  for (const vendedores of [[first], [first, second]]) for (const compradores of [contract.compradores, [second, first]]) {
    const list = paragraphs({ ...contract, vendedores, compradores });
    assert.equal(lines(list), vendedores.length + compradores.length + 1);
    const broker = documentXml({ ...contract, vendedores, compradores }).split('</w:p>').filter(xml => xml.includes('INTERMEDIADOR DA VENDA:'));
    assert.deepEqual(broker.map(xml => xml.includes('<w:pageBreakBefore/>')), [vendedores.length + compradores.length > 2], 'o bloco da imobiliária não se divide entre duas páginas');
    assert.equal(list.filter(text => /COMPRADOR\(ES\):?$/.test(text)).length, 2, 'o mesmo título no começo e na assinatura');
  }
});

test('a descrição da matrícula entra no lugar do texto montado', () => {
  const imovel = { ...contract.imovel, descricao: 'Um terreno descrito na matrícula.' };
  const list = paragraphs({ ...contract, imovel });
  assert.equal(partsText(propertyParts(imovel)), imovel.descricao);
  assert.ok(list.includes(imovel.descricao));
  assert.equal(has(list, 'assim descrito e caracterizado'), false);
});

test('sem cidade ou data válida não há linha de data', () => {
  assert.equal(dateLine({ cidade: '', data: '2026-12-31' }), '');
  assert.equal(dateLine({ cidade: 'Sumaré', data: '2026-02-30' }), '');
});

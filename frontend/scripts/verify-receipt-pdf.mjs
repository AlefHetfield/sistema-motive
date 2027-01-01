// O PDF do recibo: o que é desenhado e onde. Posições do recibo que a empresa já usava; mudar aqui muda o papel.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jsPDF } from 'jspdf';
import { emptyReceipt } from '../src/utils/receipt.js';
import { drawReceipt } from '../src/utils/receiptPdf.js';

const receipt = { ...emptyReceipt('2026-12'), cnpj: '11.222.333/0001-81', empresa: 'EMPRESA DE TESTE LTDA', endereco: 'Rua Um, 10 - Centro', cidade: 'Sumaré / SP', cep: '13170-000', socio: 'Sócio de Teste', bruto: 8400 };

test('cada texto no lugar de sempre', () => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const texts = [];
  const write = doc.text.bind(doc);
  doc.text = (text, x, y, options) => { texts.push([text, x, y, options?.align || 'left']); return write(text, x, y, options); };
  drawReceipt(doc, receipt);
  assert.deepEqual(texts.slice(0, 7).map(([text, , y]) => [text, y]), [
    ['Recibo de Pagamento de Pró-Labore', 20], ['EMPRESA DE TESTE LTDA', 30], ['Rua Um, 10 - Centro', 34], ['13170-000   Sumaré / SP', 38], ['CNPJ: 11.222.333/0001-81', 42],
    ['Referente ao mês: Dezembro/2026', 30], ['Nome: Sócio de Teste', 54],
  ]);
  const at = text => texts.find(item => item[0] === text)?.slice(1).map(value => (typeof value === 'number' ? Math.round(value * 100) / 100 : value));
  assert.deepEqual(at('Função: Sócio Administrador'), [15, 59, 'left']);
  assert.deepEqual(['CÓDIGO', 'DESCRIÇÕES', 'REFERÊNCIAS', 'VENCIMENTOS', 'DESCONTOS'].map(at), [[15, 71, 'left'], [35, 71, 'left'], [110, 71, 'left'], [145, 71, 'left'], [195, 71, 'right']]);
  assert.deepEqual(['8.400,00', '924,00', '1.147,17', 'R$ 6.328,83'].map(at), [[160, 77, 'right'], [195, 82, 'right'], [195, 87, 'right'], [195, 107, 'right']]);
  assert.deepEqual(at('2.071,17'), [195, 101, 'right']);
  assert.equal(texts.at(-1)[0], 'Sócio de Teste');
  assert.equal(texts.at(-1)[3], 'center');
  assert.equal(doc.getNumberOfPages(), 1);
});

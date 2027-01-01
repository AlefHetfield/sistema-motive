// O recibo em PDF (A4, em milímetros). As palavras vêm de receipt.js, as mesmas da folha na tela.
import { jsPDF } from 'jspdf';
import { monthLabel, receiptAmounts, receiptFileName, receiptRows, receiptText } from './receipt.js';
import { formatarMoeda } from './taxCalculations.js';

const MARGIN = 15;
const DESCRIPTION = 35;
const REFERENCE = 110;
const EARNING = 145;
const EARNING_END = 160;
const TOTALS = 115;
const SIGNATURE = 70;

export function drawReceipt(doc, receipt) {
  const amounts = receiptAmounts(receipt);
  const [socio, empresa] = [receipt.socio.trim(), receipt.empresa.trim()];
  const width = doc.internal.pageSize.getWidth();
  const right = width - MARGIN;
  const write = (text, x, y, align) => doc.text(text, x, y, align && { align });
  const font = (style, size) => { doc.setFont('helvetica', style); if (size) doc.setFontSize(size); };

  font('bold', 14);
  write('Recibo de Pagamento de Pró-Labore', width / 2, 20, 'center');

  font('bold', 10);
  write(empresa, MARGIN, 30);
  font('normal', 9);
  write(receipt.endereco, MARGIN, 34);
  write(`${receipt.cep}   ${receipt.cidade}`, MARGIN, 38);
  write(`CNPJ: ${receipt.cnpj}`, MARGIN, 42);
  font('bold', 9);
  write(`Referente ao mês: ${monthLabel(receipt.mes)}`, right, 30, 'right');

  font('bold', 10);
  write(`Nome: ${socio}`, MARGIN, 54);
  font('normal', 9);
  write(`Função: ${receipt.funcao.trim()}`, MARGIN, 59);

  doc.setDrawColor(200).setLineWidth(0.2);
  doc.line(MARGIN, 66, right, 66);

  doc.setFillColor(240, 240, 240);
  doc.rect(MARGIN, 67, right - MARGIN, 7, 'F');
  font('bold');
  doc.setTextColor(50);
  write('CÓDIGO', MARGIN, 71);
  write('DESCRIÇÕES', DESCRIPTION, 71);
  write('REFERÊNCIAS', REFERENCE, 71);
  write('VENCIMENTOS', EARNING, 71);
  write('DESCONTOS', right, 71, 'right');

  font('normal');
  doc.setTextColor(0);
  receiptRows(amounts).forEach((row, index) => {
    const y = 77 + index * 5;
    write(row.code, MARGIN, y);
    write(row.label, DESCRIPTION, y);
    if (row.reference) write(row.reference, 128, y, 'right');
    if (row.earning) write(row.earning, EARNING_END, y, 'right');
    if (row.discount) write(row.discount, right, y, 'right');
  });

  doc.setDrawColor(200);
  doc.line(TOTALS, 97, right, 97);
  font('normal', 9);
  write('Total', TOTALS + 2, 101);
  write(formatarMoeda(amounts.bruto), EARNING_END, 101, 'right');
  write(formatarMoeda(amounts.descontos), right, 101, 'right');
  doc.line(TOTALS, 103, right, 103);
  font('bold');
  write('VALOR LÍQUIDO', TOTALS + 2, 107);
  write(`R$ ${formatarMoeda(amounts.liquido)}`, right, 107, 'right');
  doc.line(TOTALS, 109, right, 109);

  font('normal', 10);
  const text = doc.splitTextToSize(receiptText(receipt, amounts), right - MARGIN);
  write(text, MARGIN, 124);

  const signature = 124 + text.length * 4 + 20;
  const start = (width - SIGNATURE) / 2;
  doc.line(start, signature, start + SIGNATURE, signature);
  write(socio, width / 2, signature + 4, 'center');
}

/** Baixa o PDF e devolve o nome do arquivo. */
export function saveReceiptPdf(receipt) {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  drawReceipt(doc, receipt);
  const name = receiptFileName(receipt);
  doc.save(name);
  return name;
}

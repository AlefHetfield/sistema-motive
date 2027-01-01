import { monthLabel, receiptParts, receiptRows } from '../../utils/receipt';
import { formatarMoeda } from '../../utils/taxCalculations';
import Slot from '../contracts/Slot';

const LABELS = { empresa: 'nome da empresa', bruto: 'valor' };

/** O recibo como sai no PDF, com as mesmas palavras, ajustado à largura da tela. */
export default function ReceiptPaper({ receipt, amounts }) {
  const has = receipt.bruto > 0;
  return <>
    <h2 className="slip-title">Recibo de Pagamento de Pró-Labore</h2>
    <div className="slip-head">
      <div className="min-w-0">
        <p className="font-semibold"><Slot field="empresa" text={receipt.empresa} label={LABELS.empresa} /></p>
        <p><Slot field="endereco" text={receipt.endereco} label="endereço" optional /></p>
        <p className="slip-place"><Slot field="cep" text={receipt.cep} label="CEP" optional /> <Slot field="cidade" text={receipt.cidade} label="cidade" optional /></p>
        <p>CNPJ: <Slot field="cnpj" text={receipt.cnpj} label="CNPJ" /></p>
      </div>
      <p className="slip-month">Referente ao mês: {monthLabel(receipt.mes)}</p>
    </div>
    <div className="slip-person">
      <p className="font-semibold">Nome: <Slot field="socio" text={receipt.socio} label="nome do sócio" /></p>
      <p>Função: <Slot field="funcao" text={receipt.funcao} label="função" /></p>
    </div>
    <table className="slip-table">
      <thead><tr><th scope="col" className="slip-wide">CÓDIGO</th><th scope="col">DESCRIÇÕES</th><th scope="col" className="slip-wide slip-number">REFERÊNCIAS</th><th scope="col" className="slip-number">VENCIMENTOS</th><th scope="col" className="slip-number">DESCONTOS</th></tr></thead>
      <tbody>{receiptRows(amounts).map(row => <tr key={row.code}>
        <td className="slip-wide">{row.code}</td>
        <td>{row.label}{row.reference && <span className="slip-narrow">{row.reference}</span>}</td>
        <td className="slip-wide slip-number">{row.reference}</td>
        <td className="slip-number">{row.earning && <Slot field="bruto" text={has ? row.earning : ''} label="valor" />}</td>
        <td className="slip-number">{row.discount}</td>
      </tr>)}</tbody>
      <tfoot>
        <tr><td colSpan={2} className="slip-wide" /><th scope="row">Total</th><td className="slip-number">{formatarMoeda(amounts.bruto)}</td><td className="slip-number">{formatarMoeda(amounts.descontos)}</td></tr>
        <tr className="slip-net"><td colSpan={2} className="slip-wide" /><th scope="row">VALOR LÍQUIDO</th><td colSpan={2} className="slip-number">R$ {formatarMoeda(amounts.liquido)}</td></tr>
      </tfoot>
    </table>
    <p className="whitespace-pre-line">{receiptParts(receipt, amounts).map((part, index) => (typeof part === 'string' ? part : <Slot key={index} field={part.field} text={part.text} label={LABELS[part.field]} />))}</p>
    <p className="slip-signature"><Slot field="socio" text={receipt.socio} label="nome do sócio" /></p>
  </>;
}

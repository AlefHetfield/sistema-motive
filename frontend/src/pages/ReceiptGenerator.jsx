import { useMemo, useState } from 'react';
import { FilePlus2 } from 'lucide-react';
import { toast } from 'sonner';
import { ContractFormContext } from '../components/contracts/formState';
import focusField from '../components/contracts/focusField';
import MonthStrip, { YearStepper } from '../components/receipts/MonthStrip';
import ReceiptBar from '../components/receipts/ReceiptBar';
import ReceiptPaper from '../components/receipts/ReceiptPaper';
import { AmountPart, CompanyPart, PartnerPart } from '../components/receipts/Stub';
import Band, { BandTitle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import useReceipt from '../hooks/useReceipt';
import { hasReceiptContent, receiptAmounts, receiptProblems } from '../utils/receipt';
import '../components/contracts/contracts.css';
import '../components/receipts/receipts.css';

const COMPANY = ['empresa', 'endereco', 'cidade', 'cep'];

/** Um talão: no canhoto a pessoa preenche; ao lado, o recibo se escreve com as palavras do PDF. */
export default function ReceiptGenerator() {
  const { user } = useAuth();
  const book = useReceipt({ userId: user.id });
  const { receipt, companyOpen, done } = book;
  const [active, setActive] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [generating, setGenerating] = useState(false);

  const problems = useMemo(() => receiptProblems(receipt), [receipt]);
  const amounts = useMemo(() => receiptAmounts(receipt), [receipt]);
  const form = useMemo(() => ({ problems: new Map(problems.map(problem => [problem.field, problem])), revealed, active }), [problems, revealed, active]);

  const goTo = field => {
    if (!COMPANY.includes(field) || companyOpen) { focusField(field); return; }
    book.openCompany();
    setTimeout(() => focusField(field));
  };
  const generate = async () => {
    if (problems.length) { setRevealed(true); goTo(problems[0].field); return; }
    setGenerating(true);
    try {
      const { saveReceiptPdf } = await import('../utils/receiptPdf');
      saveReceiptPdf(receipt);
      book.finish();
      setRevealed(false);
    } catch (error) {
      console.error('Erro ao gerar o recibo:', error);
      toast.error('Não foi possível gerar o PDF. Tente de novo.');
    } finally { setGenerating(false); }
  };
  const startOver = () => { setRevealed(false); book.startOver(); };
  const track = event => setActive(event.type === 'blur' ? '' : event.target.closest('[data-field]')?.dataset.field || '');
  const pickSlot = event => { const slot = event.target.closest('[data-slot]'); if (slot) goTo(slot.dataset.slot); };

  return <ContractFormContext.Provider value={form}>
    <Band tabs={<BandTitle title="Recibos" description="Pró-labore em PDF, com INSS e imposto de renda calculados." />}
      actions={<>
        <YearStepper value={receipt.mes} onChange={book.setMonth} />
        {hasReceiptContent(receipt) && <Button variant="bandSoft" onClick={startOver} aria-label="Começar outro recibo" className="max-lg:ml-auto max-lg:h-11 max-lg:w-11 max-lg:px-0 lg:order-first"><FilePlus2 size={17} aria-hidden="true" /><span className="max-lg:hidden">Começar outro</span></Button>}
      </>}>
      <MonthStrip value={receipt.mes} onChange={book.setMonth} />
    </Band>
    <div className="receipt-book" data-torn={done || undefined}>
      <div className="receipt-stub" onFocus={track} onBlur={() => setActive('')}>
        <CompanyPart receipt={receipt} lookup={book.lookup} open={companyOpen} onOpen={() => goTo('empresa')} onChange={book.change} onCnpj={book.setCnpj} onFind={book.findCompany} />
        <PartnerPart receipt={receipt} onChange={book.change} />
        <AmountPart receipt={receipt} amounts={amounts} onChange={book.change} />
        {book.draftFailed && <p role="alert" className="mt-5 text-[13px] leading-5 text-amber-700">Este navegador não deixou guardar o recibo: gere o PDF antes de sair.</p>}
      </div>
      <section aria-label="Recibo" className="receipt-slip" onClick={pickSlot}><div className="slip-text"><ReceiptPaper receipt={receipt} amounts={amounts} /></div></section>
    </div>
    <ReceiptBar problems={problems} month={receipt.mes} done={done} generating={generating} onNext={() => goTo(problems[0].field)} onGenerate={generate} />
  </ContractFormContext.Provider>;
}

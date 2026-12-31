import { useMemo, useState } from 'react';
import { ChevronDown, CircleCheck, Copy, FileDown, OctagonAlert, Save, TriangleAlert } from 'lucide-react';
import { estimateLastInstallment } from '../../utils/housingSimulator';
import { productName } from '../../utils/housingProduct';
import { informedEntry, money, rate, share, wholeMoney, yearsText } from '../../utils/simulatorForm';
import { installmentSchedule, scheduleByYear, scheduleTotals } from '../../utils/simulatorSchedule';
import { diagnose } from '../../utils/simulatorSummary';
import Button from '../ui/Button';
import InstallmentChart from './InstallmentChart';
import PriceTower from './PriceTower';

const DISCLAIMER = 'Estimativa comercial, sujeita à análise de crédito, à avaliação do imóvel e às regras vigentes do banco.';
const dayFormat = new Intl.DateTimeFormat('pt-BR');

function SavedNote({ saved, onRefresh }) {
  if (!saved) return null;
  const day = saved.at ? ` em ${dayFormat.format(saved.at)}` : '';
  return <div role="note" className="saved-note">
    <p>{saved.bradesco
      ? 'Simulação salva no Bradesco, que não faz mais parte do simulador. Ao alterar qualquer dado, ela é refeita na CAIXA.'
      : saved.today
        ? `Valores gravados${day}. Hoje, com os mesmos dados, a 1ª parcela é de ${money(saved.today.installment.total)} e a entrada, de ${money(saved.today.requiredEntry)}.`
        : `Simulação salva${day}. Hoje os valores seriam os mesmos.`}</p>
    {saved.today && <Button variant="primarySoft" size="sm" className="max-lg:h-11" onClick={onRefresh}>Atualizar para hoje</Button>}
  </div>;
}

function wayText(way) {
  const entry = `a entrada cai para ${money(way.result.requiredEntry)}`;
  if (way.id === 'income') return <>Com renda familiar de <b>{wholeMoney(way.income)}</b>, {entry}.</>;
  if (way.id === 'term') return <>Em <b>{way.result.term} meses</b>, {entry}.</>;
  return <>No <b>{way.system}</b>, {entry} e a 1ª parcela fica em {money(way.result.installment.total)}.</>;
}

function Diagnosis({ diagnosis, ways, onApply }) {
  const { tone, reasons, notes } = diagnosis;
  const Icon = { ok: CircleCheck, adjusted: TriangleAlert, blocked: OctagonAlert }[tone];
  return <div className="diagnosis" data-tone={tone}>
    <div role="status" className="diagnosis-main">
      <Icon size={20} aria-hidden="true" />
      <div>
        <p className="font-semibold">{{ ok: 'Dentro dos parâmetros', adjusted: 'Simulação com ajustes', blocked: 'Fora dos parâmetros' }[tone]}</p>
        {reasons.length > 0 && <ul aria-label="Motivos">{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
        {notes.length > 0 && <ul aria-label="Observações" className="diagnosis-notes">{notes.map(note => <li key={note}>{note}</li>)}</ul>}
      </div>
    </div>
    {ways.length > 0 && <div className="ways">
      <h3>Para dar menos entrada</h3>
      <ul>{ways.map(way => <li key={way.id}><span>{wayText(way)}</span>{way.change && <Button variant="primarySoft" size="sm" className="max-lg:h-11" aria-label={way.id === 'term' ? 'Usar o prazo máximo' : `Usar o ${way.system}`} onClick={() => onApply(way.change)}>Usar</Button>}</li>)}</ul>
    </div>}
  </div>;
}

const Row = ({ label, layer, strong = false, note, children }) => <div className={strong ? 'detail-total' : ''}><dt>{layer && <i className={`key key-${layer}`} />}{label}</dt><dd>{children}{note && <small>{note}</small>}</dd></div>;

function YearTable({ schedule }) {
  return <div className="year-table"><table>
    <thead><tr><th scope="col">Ano</th><th scope="col">Parcela no começo</th><th scope="col">Amortização no ano</th><th scope="col">Juros no ano</th><th scope="col">Saldo no fim</th></tr></thead>
    <tbody>{scheduleByYear(schedule).map(year => <tr key={year.year}><th scope="row">{year.year}</th><td>{money(year.first)}</td><td>{money(year.amortization)}</td><td>{money(year.interest)}</td><td>{money(year.balance)}</td></tr>)}</tbody>
  </table></div>;
}

function Details({ result, schedule }) {
  const [yearly, setYearly] = useState(false);
  const { installment: first } = result;
  const totals = useMemo(() => scheduleTotals(schedule), [schedule]);
  const [month] = schedule;
  return <>
    <div className="details">
      <section><h3>1ª parcela por dentro</h3><dl>
        <Row layer="amortization" label="Amortização">{money(month.amortization)}</Row>
        <Row layer="interest" label="Juros">{money(first.base - month.amortization)}</Row>
        <Row layer="insurance" label="Seguro MIP">{money(first.mip)}</Row>
        <Row layer="insurance" label="Seguro DFI">{money(first.dfi)}</Row>
        <Row layer="insurance" label="Tarifa administrativa">{money(first.adminFee)}</Row>
        <Row strong label="Total">{money(first.total)}</Row>
      </dl></section>
      <section><h3>Condições</h3><dl>
        <Row label="Enquadramento">{productName(result, ', ')}</Row>
        <Row label="Taxa efetiva" note={result.bank === 'CAIXA' ? result.rate.label : ''}>{rate(result.rate.effective)} ao ano</Row>
        <Row label="Prazo" note={yearsText(result.term)}>{result.term} meses</Row>
        <Row label="Parte financiada" note={result.quotaLimit ? `máximo de ${share(result.quotaLimit)}` : ''}>{share(result.quota)} do imóvel</Row>
        <Row label="Parcela máxima" note={result.commitment ? `${Math.round(result.commitment * 100)}% da renda` : ''}>{money(result.maxPayment)}</Row>
      </dl></section>
      <section><h3>Até a quitação</h3><dl>
        <Row label="Valor financiado">{money(result.financed)}</Row>
        <Row label="Juros">{money(totals.interest)}</Row>
        <Row label="Seguros e tarifas">{money(totals.insurance)}</Row>
        <Row strong label="Soma das parcelas">{money(totals.total)}</Row>
      </dl>
      <p className="detail-note">Com a taxa, os seguros e a tarifa de hoje, sem contar a TR.</p>
      </section>
    </div>
    <div className="yearly">
      <Button variant="ghost" size="sm" className="-ml-3 max-lg:h-11" aria-expanded={yearly} onClick={() => setYearly(open => !open)}><ChevronDown size={16} aria-hidden="true" className={yearly ? 'rotate-180' : ''} />Ver ano a ano</Button>
      {yearly && <YearTable schedule={schedule} />}
      <p className="detail-note">{DISCLAIMER}</p>
    </div>
  </>;
}

/** A linha não atende o cliente: os motivos e, com os mesmos dados, as que atendem. */
function Blocked({ line, diagnosis, options, onSelect }) {
  return <div className="answer-blocked">
    <h2 data-answer>{line ? `${line.name} não atende este cliente` : 'Não há financiamento possível com estes dados'}</h2>
    <Diagnosis diagnosis={diagnosis} ways={[]} />
    {options.length > 0 && <div className="ways">
      <h3>Com os mesmos dados</h3>
      <ul>{options.map(option => <li key={option.id}><span><b>{option.name}</b>: entrada de {money(option.result.requiredEntry)} e 1ª parcela de {money(option.result.installment.total)}.</span><Button variant="primarySoft" size="sm" className="max-lg:h-11" onClick={() => onSelect(option)}>Simular no {option.name}</Button></li>)}</ul>
    </div>}
    <p className="detail-note">{DISCLAIMER}</p>
  </div>;
}

/** A resposta para o cliente: a entrada e a parcela, desenhadas, e tudo o que explica os dois números. */
export default function ResultSheet({ result, form, lines, selected, saved, tools, pending, onChange, onSelect, onRefresh, onCopy, onPdf, onSave }) {
  const informed = informedEntry(form);
  const diagnosis = useMemo(() => diagnose(result, informed != null), [result, informed]);
  const schedule = useMemo(() => installmentSchedule(result), [result]);
  const last = estimateLastInstallment(result);
  if (diagnosis.tone === 'blocked') return <Blocked line={lines.find(line => line.id === selected)} diagnosis={diagnosis} options={lines.filter(line => line.status === 'ok' && line.id !== selected)} onSelect={onSelect} />;

  return <div className="answer" data-pending={pending || undefined} aria-busy={pending}>
    <SavedNote saved={saved} onRefresh={onRefresh} />
    <div className="answer-top">
      <div className="answer-entry" data-answer><h2>Entrada necessária</h2><p>{money(result.requiredEntry)}</p><small>para um imóvel de {money(result.propertyValue)}</small></div>
      <div className="answer-installment"><h2>1ª parcela</h2><p>{money(result.installment.total)}</p>{last > 0 && <small>{result.system === 'SAC' ? `cai até ${money(last)} na última` : `fica em ${money(last)} na última`}</small>}</div>
      <div className="answer-actions">
        {onSave && <Button onClick={onSave}><Save size={16} aria-hidden="true" />Salvar no cliente</Button>}
        <Button variant={onSave ? 'secondary' : 'primary'} onClick={onPdf}><FileDown size={16} aria-hidden="true" />Gerar PDF</Button>
        <Button variant="secondary" onClick={onCopy}><Copy size={16} aria-hidden="true" />Copiar resumo</Button>
      </div>
      <PriceTower result={result} informed={informed} entryLabel={informed && !form.financedAmount ? 'Entrada informada' : 'Entrada'} lowest={Math.min(tools.entry || result.requiredEntry, result.requiredEntry)} onEntry={downPayment => onChange({ downPayment })} />
      {schedule.length
        ? <InstallmentChart result={result} schedule={schedule} birthDate={form.birthDate} start={saved?.at || new Date()} maxTerm={result.maxTerm} onTerm={term => onChange({ term })} />
        : <p className="slope-empty">{informed >= result.propertyValue ? 'A entrada paga o imóvel inteiro.' : 'Com estes dados não sobra nada para financiar.'}</p>}
    </div>
    <Diagnosis diagnosis={diagnosis} ways={saved ? [] : tools.ways} onApply={onChange} />
    {schedule.length > 0 && <Details result={result} schedule={schedule} />}
  </div>;
}

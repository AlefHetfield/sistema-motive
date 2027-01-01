import { ChevronLeft, ChevronRight } from 'lucide-react';
import { FIRST_MONTH, monthName } from '../../utils/receipt';
import Button from '../ui/Button';

const monthsOf = year => Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`);

/** O ano do recibo; trocar mantém o mês. */
export function YearStepper({ value, onChange }) {
  const year = Number(value.slice(0, 4));
  const go = amount => { const month = `${year + amount}${value.slice(4)}`; onChange(month < FIRST_MONTH ? FIRST_MONTH : month); };
  return <div role="group" aria-label="Ano do recibo" className="flex items-center">
    <Button variant="bandGhost" size="icon" aria-label="Ano anterior" disabled={year <= Number(FIRST_MONTH.slice(0, 4))} onClick={() => go(-1)} className="max-lg:h-11 max-lg:w-11"><ChevronLeft size={19} aria-hidden="true" /></Button>
    <span aria-live="polite" className="min-w-12 text-center text-lg font-semibold tabular-nums text-white">{year}</span>
    <Button variant="bandGhost" size="icon" aria-label="Próximo ano" disabled={year >= new Date().getFullYear()} onClick={() => go(1)} className="max-lg:h-11 max-lg:w-11"><ChevronRight size={19} aria-hidden="true" /></Button>
  </div>;
}

/** Os doze meses do ano, um toque em cada. */
export default function MonthStrip({ value, onChange }) {
  return <div role="group" aria-label="Mês do recibo" className="receipt-months">
    {monthsOf(value.slice(0, 4)).map(month => <button key={month} type="button" aria-label={monthName(month)} aria-pressed={month === value} disabled={month < FIRST_MONTH} onClick={() => onChange(month)}>{monthName(month).slice(0, 3)}</button>)}
  </div>;
}

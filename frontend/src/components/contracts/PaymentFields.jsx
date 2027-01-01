import { Check } from 'lucide-react';
import { SOURCES, paymentGap } from '../../utils/contractForm';
import { closeGap } from '../../utils/contractFill';
import { hasAmount } from '../../utils/contractText';
import { money } from '../../utils/clientFormat';
import Button from '../ui/Button';
import { MoneyField, MoneyInput, SuggestField, TextField } from './fields';

const BANKS = ['Caixa Econômica Federal', 'Banco do Brasil', 'Banco Bradesco', 'Banco Itaú', 'Banco Santander'];
const FIXES = [['recursosProprios', 'recursos próprios'], ['financiamento', 'financiamento']];

const percent = part => (part > 0 && part < 0.01 ? '<1%' : `${Math.round(part * 100)}%`);

/** O pagamento inteiro em uma barra: o que falta para o valor do imóvel aparece hachurado. */
function PaymentBar({ valores, gap }) {
  const whole = Math.max(valores.valorImovel, valores.valorImovel - gap);
  if (!whole) return null;
  const pieces = [...SOURCES.map(({ key, label }) => ({ key, label, value: valores[key] })), { key: 'falta', label: 'Falta', value: Math.max(0, gap) }].filter(piece => piece.value > 0);
  return <div role="img" aria-label={pieces.map(piece => `${piece.label} ${percent(piece.value / whole)}`).join(', ')} className="pay-bar">
    {pieces.map(piece => <i key={piece.key} data-source={piece.key} style={{ flexGrow: piece.value / whole }} />)}
  </div>;
}

function Gap({ valores, gap, onChange }) {
  if (!valores.valorImovel) return <p className="text-[13px] leading-5 text-slate-600">Comece pelo valor do imóvel: a soma dos quatro precisa dar o mesmo valor.</p>;
  if (Math.abs(gap) <= 0.01) return <p className="flex items-center gap-2 text-sm font-medium text-primary"><Check size={17} strokeWidth={2.5} aria-hidden="true" />A soma fecha com o valor do imóvel.</p>;
  const fixes = FIXES.map(([key, label]) => ({ key, label, next: closeGap(valores, key) })).filter(fix => fix.next);
  return <>
    <p className="text-sm font-semibold tabular-nums text-amber-700">{gap > 0 ? `Faltam ${money(gap)} para fechar.` : `A soma passa ${money(-gap)} do valor do imóvel.`}</p>
    <div className="mt-2 flex flex-wrap gap-2">{fixes.map(fix => <Button key={fix.key} size="sm" variant="secondary" onClick={() => onChange(fix.next)} className="max-lg:h-11">{gap > 0 ? (fix.key === 'financiamento' ? 'Pôr no financiamento' : 'Pôr em recursos próprios') : (fix.key === 'financiamento' ? 'Tirar do financiamento' : 'Tirar de recursos próprios')}</Button>)}</div>
  </>;
}

export default function PaymentFields({ valores, onChange }) {
  const gap = paymentGap(valores);
  const set = key => value => onChange({ [key]: value });
  return <div className="space-y-5">
    <MoneyField field="valores.valorImovel" label="Valor do imóvel" value={valores.valorImovel} onChange={set('valorImovel')} className="sm:max-w-[16rem]" />
    <div>
      <PaymentBar valores={valores} gap={gap} />
      <div className="mt-3 space-y-2">
        {SOURCES.map(({ key, label }) => <div key={key} data-field={`valores.${key}`} className="pay-row">
          <i aria-hidden="true" data-source={key} className="pay-swatch" />
          <label htmlFor={`contrato-${key}`} className="min-w-0 text-sm font-medium text-slate-800">{label}</label>
          <span className="text-right text-[13px] tabular-nums text-slate-600">{valores.valorImovel > 0 && valores[key] > 0 ? percent(valores[key] / valores.valorImovel) : ''}</span>
          <MoneyInput id={`contrato-${key}`} value={valores[key]} onChange={set(key)} />
        </div>)}
      </div>
      <div data-field="valores.soma" aria-live="polite" className="mt-3 min-h-9"><Gap valores={valores} gap={gap} onChange={onChange} /></div>
    </div>
    {hasAmount(valores.financiamento) && <div className="grid gap-x-3 gap-y-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
      <SuggestField field="valores.banco" label="Banco do financiamento" value={valores.banco} onChange={set('banco')} options={BANKS} maxLength={100} />
      <TextField field="valores.prazoDias" label="Prazo (dias)" inputMode="numeric" maxLength={3} value={valores.prazoDias ? String(valores.prazoDias) : ''} onChange={value => onChange({ prazoDias: Number(value.replace(/\D/g, '')) })} />
    </div>}
    <div className="sm:max-w-[16rem]">
      <MoneyField field="valores.reservaDocumentacao" label="Reserva para documentação" value={valores.reservaDocumentacao} onChange={set('reservaDocumentacao')} />
    </div>
    <p className="!mt-1.5 text-[13px] leading-5 text-slate-600">ITBI e registro. Fica fora da soma do pagamento. Sem valor, não aparece no contrato.</p>
  </div>;
}

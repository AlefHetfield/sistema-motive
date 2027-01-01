import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { COVER_INK, formatMoneyInput, moneyCaret, normalizeCoverPrice } from '../../utils/postCover';
import { COVER_TEXTS as LABELS } from '../../utils/postCoverDesign';
import { formLabelClass } from '../ui/styles';

/** Campo em reais que põe o ponto de milhar enquanto se digita, sem pular o cursor para o fim. */
export function MoneyInput({ value, onValueChange, ...props }) {
  const inputRef = useRef(null);
  const caretRef = useRef(null);
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (caretRef.current === null || !input || document.activeElement !== input) return;
    input.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  });
  return <input ref={inputRef} type="text" autoComplete="off" inputMode="decimal" value={value} onChange={event => {
    const { value: raw, selectionStart } = event.target;
    const formatted = formatMoneyInput(raw);
    caretRef.current = moneyCaret(raw, selectionStart ?? raw.length, formatted);
    onValueChange(formatted);
  }} {...props} />;
}

const isMoney = field => field === 'entrada' || field === 'parcelas';

export function CoverField({ field, value, onChange, disabled, placeholder }) {
  const id = useId();
  const common = { id, disabled, placeholder, className: 'h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-gray-800 outline-none placeholder:text-gray-400 disabled:text-slate-400' };
  return <div className="min-w-0">
    <label htmlFor={id} className={formLabelClass}>{LABELS[field]}</label>
    <div className={`app-control flex h-11 items-center overflow-hidden rounded-xl border border-slate-300 transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${disabled ? 'bg-slate-100' : 'bg-white hover:border-slate-400'}`}>
      {(isMoney(field) || field === 'preco') && <span className="pl-3.5 text-sm text-slate-500" aria-hidden="true">R$</span>}
      {isMoney(field) ? <MoneyInput {...common} value={value} onValueChange={onChange} />
        : <input {...common} type="text" autoComplete="off" maxLength={120} value={value} onChange={event => onChange(event.target.value)} onBlur={field === 'preco' ? event => onChange(normalizeCoverPrice(event.target.value)) : undefined} />}
    </div>
  </div>;
}

/** O campo que abre no lugar de um texto da arte, no mesmo tamanho (`cqw` acompanha a largura da arte na tela). */
export function ArtEditor({ field, box, style, unit, value, onChange, onFinish }) {
  const wrapRef = useRef(null);
  useEffect(() => { wrapRef.current.querySelector('input').select(); }, []);
  const common = {
    'aria-label': LABELS[field], value, className: 'art-input', 'data-upper': field === 'bairro' || field === 'botao' || undefined,
    style: { fontSize: `${box.size / unit * 100}cqw`, fontWeight: box.weight, color: box.tone === 'navy' ? COVER_INK.gold : COVER_INK.navy, background: box.tone === 'navy' ? COVER_INK.navy : COVER_INK.paper },
    onBlur: () => onFinish(),
    onKeyDown: event => {
      if (event.key !== 'Enter' && event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onFinish({ cancel: event.key === 'Escape', refocus: true });
    },
  };
  return <span ref={wrapRef} className="art-editor" style={style}>
    {isMoney(field) ? <MoneyInput {...common} onValueChange={onChange} /> : <input type="text" autoComplete="off" maxLength={120} {...common} onChange={event => onChange(event.target.value)} />}
  </span>;
}

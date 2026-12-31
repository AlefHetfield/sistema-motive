import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { missingText, money } from '../../utils/simulatorForm';

// Com a resposta à vista, repetir os números embaixo só ocupa espaço.
function useAnswerVisible(watch) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const answer = document.querySelector('[data-answer]');
    if (!answer || !window.IntersectionObserver) return undefined;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '0px 0px -72px 0px' });
    observer.observe(answer);
    return () => { observer.disconnect(); setVisible(false); };
  }, [watch]);
  return visible;
}

const Fact = ({ label, children }) => <span className="min-w-0 flex-1"><span className="block text-xs text-slate-500">{label}</span><span className="block truncate text-[15px] font-semibold tabular-nums text-slate-900">{children}</span></span>;

/** Celular: o resultado acompanha a pessoa enquanto ela preenche. Tocar leva à resposta ou ao dado que falta. */
export default function LiveBar({ result, blocked, readiness, pending, onOpen }) {
  const state = !readiness.ready ? 'missing' : !result ? 'waiting' : blocked ? 'blocked' : 'ok';
  const visible = useAnswerVisible(state);
  if (visible) return null;
  const text = readiness.missing.length ? `${missingText(readiness.missing)} para calcular` : 'Revise os dados';
  return <div className="mobile-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white px-4 pt-3">
    <button type="button" onClick={onOpen} data-result-bar className="flex min-h-11 w-full items-center gap-3 text-left">
      {state === 'missing' && <Fact label="Resultado">{text}</Fact>}
      {state === 'waiting' && <Fact label="Resultado">Calculando…</Fact>}
      {state === 'blocked' && <Fact label="Resultado">Esta linha não atende</Fact>}
      {state === 'ok' && <span className={`flex min-w-0 flex-1 gap-3 ${pending ? 'opacity-60' : ''}`}><Fact label="Entrada">{money(result.requiredEntry)}</Fact><Fact label="1ª parcela">{money(result.installment.total)}</Fact></span>}
      <span className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-white">{state === 'missing' ? <>Preencher<ArrowUp size={16} aria-hidden="true" /></> : <>Ver<ArrowDown size={16} aria-hidden="true" /></>}</span>
    </button>
  </div>;
}

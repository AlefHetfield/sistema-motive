import { useId } from 'react';
import { Camera, Check, ChevronDown, Copy, RotateCcw } from 'lucide-react';
import { ADJUSTMENTS, ENHANCE_STEPS, REDO_REASONS, changeAdjustment, hasFraming, isAutomatic, photoHealth, photoIssues, resetToAutomatic, stepAvailable, toggleStep } from '../../utils/photoEnhance';
import { IssueDots } from './PhotoStrip';

const capitalized = text => text.charAt(0).toUpperCase() + text.slice(1);
const autoItems = ADJUSTMENTS.filter(item => item.auto);
const AUTO_STEPS = ['bright', 'win', 'wb']; // os passos que a intensidade do realce gradua
const linkButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 disabled:cursor-default disabled:text-gray-400 disabled:no-underline';

function Slider({ item, id, settings, ready, onChange, hint = '' }) {
  const value = settings?.adjust[item.id] ?? 0;
  const hintId = hint ? `${id}-hint` : undefined;
  return <div className="grid grid-cols-[1fr_auto] items-center gap-x-3">
    <label htmlFor={id} className="text-sm font-medium text-gray-700">{item.label}</label>
    <output htmlFor={id} className="min-w-[4.5ch] text-right text-xs tabular-nums text-gray-500">{item.format(value)}</output>
    <input id={id} type="range" min={item.min} max={item.max} step={item.step} value={value} disabled={!ready} aria-describedby={hintId}
      onChange={event => onChange(changeAdjustment(settings, item.id, Number(event.target.value)), item.id)}
      className="col-span-2 h-7 w-full accent-primary disabled:cursor-not-allowed disabled:opacity-50" />
    {hint && <p id={hintId} className="col-span-2 text-xs leading-5 text-gray-500">{hint}</p>}
  </div>;
}

// Correção automática (cada passo liga e desliga) e, recolhido, o ajuste fino. Muda só a foto aberta; com ajuste
// feito à mão, dá para levar o ajuste às outras fotos (othersCount, onApplyToOthers).
// O que o realce não resolve (foto pequena, muito escura ou estourada) aparece como "melhor refazer", numa
// linha que abre o porquê. onChange(ajustes, controle): o controle junta os passos do desfazer. status: onde os ajustes ficam guardados (vem do editor).
export default function AdjustPanel({ photo, onChange, status = null, othersCount = 0, onApplyToOthers = null, busy = false }) {
  const baseId = useId();
  const analysis = photo?.analysis;
  const settings = photo?.settings;
  const ready = Boolean(analysis && settings);
  const autoOn = AUTO_STEPS.some(id => settings?.steps[id]);
  const issues = photoIssues(analysis);
  const redo = photoHealth(analysis)?.redo || [];
  const manual = ready && !isAutomatic(settings, analysis);

  const missing = { sky: 'Não há céu claro no alto desta foto.', persp: 'As paredes desta foto não fecham, ou não deu para medir. Dá para corrigir à mão no ajuste fino.' };
  const unavailableStep = step => ready && !settings.steps[step.id] && !stepAvailable(step.id, analysis);
  const stepHint = step => (unavailableStep(step) ? missing[step.id] : step.hint);
  const found = issues.length ? `Encontrado: ${issues.map(issue => issue.label).join(', ')}.` : 'A foto já estava boa: o realce dá mais vida às cores e aos detalhes.';

  return <div className={`space-y-5 ${ready ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!ready}>
    <section className="space-y-3">
      <h2 className="text-sm font-bold text-gray-900">Correção automática</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Passos da correção automática">
        {ENHANCE_STEPS.map(step => {
          const pressed = Boolean(settings?.steps[step.id]);
          const unavailable = unavailableStep(step);
          return <button key={step.id} type="button" aria-pressed={pressed} disabled={!ready || unavailable} title={stepHint(step)}
            onClick={() => onChange(toggleStep(settings, analysis, step.id))}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 ${pressed ? 'border-primary bg-primary/10 text-primary' : 'border-slate-200 bg-white text-gray-600 hover:border-slate-300'}`}>
            {pressed ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : <span aria-hidden="true" className="mx-[3px] h-2.5 w-2.5 rounded-full border-[1.5px] border-slate-400" />}
            {step.label}
          </button>;
        })}
      </div>
      {ready && <p className="flex items-start gap-2 text-xs leading-5 text-gray-500" aria-live="polite">
        <IssueDots issues={issues} className="mt-1.5 shrink-0" />{found}
      </p>}
      {autoItems.map(item => <Slider key={item.id} item={item} id={`${baseId}-${item.id}`} settings={settings} ready={ready && autoOn} onChange={onChange}
        hint={ready && !autoOn ? 'Ligue Clarear, Luz das janelas ou Balanço de branco para usar.' : ''} />)}
      {ready && redo.length > 0 && <details className="group rounded-lg bg-amber-50 text-xs leading-5 text-amber-900 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg px-2.5 font-semibold outline-none focus-visible:ring-4 focus-visible:ring-amber-300/50">
          <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">Melhor refazer: {redo.map(id => REDO_REASONS[id].label).join(', ')}</span>
          <span className="shrink-0 font-normal underline underline-offset-2 group-open:hidden">Por quê?</span>
          <ChevronDown className="hidden h-3.5 w-3.5 shrink-0 rotate-180 group-open:block" aria-hidden="true" />
        </summary>
        <div className="space-y-1 px-2.5 pb-2.5">
          {redo.map(id => <p key={id}><strong className="font-semibold">{capitalized(REDO_REASONS[id].label)}.</strong> {REDO_REASONS[id].hint}</p>)}
          <p>O realce melhora a luz e a cor, mas não resolve isso.</p>
        </div>
      </details>}
      {ready && !settings.steps.persp && Boolean(analysis.keystone) && <p className="text-xs leading-5 text-gray-500">As paredes parecem fechar para {analysis.keystone > 0 ? 'baixo' : 'cima'}: a Perspectiva deixa retas, e corta um pouco das bordas.</p>}
      {ready && settings.steps.sky && <p className="text-xs leading-5 text-gray-500">Céu azul é para fachadas e áreas externas: em foto interna, o teto claro fica azul.</p>}
    </section>

    <details className="group rounded-xl border border-slate-200 bg-slate-50 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3.5 text-sm font-bold text-gray-900 outline-none focus-visible:ring-4 focus-visible:ring-primary/20">
        Ajuste fino<ChevronDown className="h-4 w-4 text-gray-500 transition group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-3 border-t border-slate-200 px-3.5 pb-3.5 pt-3">
        {ADJUSTMENTS.filter(item => !item.auto && (!item.requires || settings?.steps[item.requires])).map(item =>
          <Slider key={item.id} item={item} id={`${baseId}-${item.id}`} settings={settings} ready={ready} onChange={onChange} />)}
      </div>
    </details>
    <div className="flex flex-wrap items-center justify-between gap-x-4">
      <button type="button" disabled={!manual} onClick={() => onChange(resetToAutomatic(settings, analysis))} className={linkButton}
        title={ready && hasFraming(settings) ? 'O corte e as áreas borradas continuam' : undefined}>
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />Voltar ao automático
      </button>
      {manual && othersCount > 0 && onApplyToOthers && <button type="button" disabled={busy} onClick={onApplyToOthers} className={linkButton}>
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />{othersCount === 1 ? 'Usar na outra foto' : `Usar nas outras ${othersCount} fotos`}
      </button>}
    </div>
    {status}
  </div>;
}

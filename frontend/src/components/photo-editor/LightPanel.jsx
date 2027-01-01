import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, ChevronDown, Copy, RotateCcw } from 'lucide-react';
import { ADJUSTMENTS, ENHANCE_STEPS, REDO_REASONS, changeAdjustment, hasFraming, isAutomatic, photoHealth, photoIssues, resetToAutomatic, stepAvailable, toggleStep } from '../../utils/photoEnhance';
import { PHOTO_STYLES, applyStyle, styleOf } from '../../utils/photoStyles';
import { chipClass, textButton } from './classes';
import { Block, Slider } from './parts';

const LIGHT_STEPS = ['bright', 'win', 'wb', 'sky'];
const GRADED_STEPS = ['bright', 'win', 'wb']; // os passos que a intensidade do realce gradua
const FRAMING = ['rot', 'persp']; // ficam em Enquadrar
const STYLE_SIZE = 240;
const capitalized = text => text.charAt(0).toUpperCase() + text.slice(1);

/** O nome do passo, ligado ou desligado. */
export function StepChip({ id, settings, analysis, missing, onChange }) {
  const step = ENHANCE_STEPS.find(item => item.id === id);
  const on = settings.steps[id];
  const unavailable = !on && !stepAvailable(id, analysis);
  return <button type="button" aria-pressed={on} disabled={unavailable} title={unavailable ? missing : step.hint} onClick={() => onChange(toggleStep(settings, analysis, id))} className={chipClass(on)}>
    {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}{step.label}
  </button>;
}

export function AdjustSlider({ id, settings, disabled = false, hint = '', onChange }) {
  const item = ADJUSTMENTS.find(option => option.id === id);
  const value = settings.adjust[id];
  return <Slider label={item.label} value={value} text={item.format(value)} min={item.min} max={item.max} step={item.step} disabled={disabled} hint={hint} onChange={next => onChange(changeAdjustment(settings, id, next), id)} />;
}

// A própria foto em cada estilo. Refaz quando muda algo que não é luz nem cor (corte, giro, retoques).
function useStylePictures(session, photo, ready) {
  const { workers } = session;
  const { key, analysis, settings } = photo;
  const frame = JSON.stringify(applyStyle(settings, analysis, 'natural'));
  const options = useMemo(() => PHOTO_STYLES.map(style => applyStyle(JSON.parse(frame), analysis, style.id)), [frame, analysis]);
  const [pictures, setPictures] = useState([]);
  const latest = useRef([]);
  useEffect(() => {
    if (!ready) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await workers().view.call('styles', { key, analysis, options, size: STYLE_SIZE });
        if (!active) { result.pictures.forEach(picture => picture.close()); return; }
        latest.current.forEach(picture => picture.close());
        latest.current = result.pictures;
        setPictures(result.pictures);
      } catch { /* sem miniatura, o estilo continua com o nome */ }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [ready, key, analysis, options, workers]);
  useEffect(() => () => { latest.current.forEach(picture => picture.close()); latest.current = []; }, []);
  return pictures;
}
function StylePicture({ picture }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!picture?.width) return;
    const side = Math.min(picture.width, picture.height);
    ref.current.getContext('2d').drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, ref.current.width, ref.current.height);
  }, [picture]);
  return <canvas ref={ref} width="160" height="160" aria-hidden="true" />;
}

// O que o realce não resolve: uma linha que abre o porquê.
function RedoNotice({ reasons }) {
  return <details className="group rounded-lg bg-amber-50 text-[13px] leading-5 text-amber-700 [&_summary::-webkit-details-marker]:hidden">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
      <Camera size={16} className="shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1">Melhor refazer: {reasons.map(id => REDO_REASONS[id].label).join(', ')}</span>
      <ChevronDown size={16} className="shrink-0 transition group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div className="space-y-1.5 px-3 pb-3">
      {reasons.map(id => <p key={id}><strong className="font-semibold">{capitalized(REDO_REASONS[id].label)}.</strong> {REDO_REASONS[id].hint}</p>)}
      <p>O realce melhora a luz e a cor, mas não resolve isso.</p>
    </div>
  </details>;
}

/** Luz e cor da foto aberta. onChange(ajustes, controle): o controle junta os passos do desfazer. */
export default function LightPanel({ session, photo, ready, othersCount, onApplyToOthers, onChange }) {
  const { analysis, settings } = photo;
  const pictures = useStylePictures(session, photo, ready);
  const style = styleOf(settings, analysis);
  const graded = GRADED_STEPS.some(id => settings.steps[id]);
  const redo = photoHealth(analysis)?.redo || [];
  const issues = photoIssues(analysis);
  const manual = !isAutomatic(settings, analysis);
  const pickers = useRef([]);
  const styleKey = event => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (Math.max(0, PHOTO_STYLES.findIndex(item => item.id === style)) + step + PHOTO_STYLES.length) % PHOTO_STYLES.length;
    onChange(applyStyle(settings, analysis, PHOTO_STYLES[next].id), 'style');
    pickers.current[next]?.focus();
  };
  return <div className="space-y-5">
    {redo.length > 0 && <RedoNotice reasons={redo} />}
    <Block title="Estilo">
      <div role="radiogroup" aria-label="Estilo" onKeyDown={styleKey} className="grid grid-cols-5 gap-2">
        {PHOTO_STYLES.map((item, index) => <button key={item.id} ref={element => { pickers.current[index] = element; }} type="button" role="radio" aria-checked={style === item.id} tabIndex={style === item.id || (!style && !index) ? 0 : -1} title={item.hint}
          onClick={() => onChange(applyStyle(settings, analysis, item.id))} className="style-pick">
          <StylePicture picture={pictures[index]} /><span className={`mt-1.5 block truncate text-xs ${style === item.id ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{item.label}</span>
        </button>)}
      </div>
      <p className="text-[13px] leading-5 text-slate-600">{style ? `${PHOTO_STYLES.find(item => item.id === style).hint}.` : 'Ajuste feito à mão. Escolher um estilo refaz a luz e a cor.'}</p>
    </Block>
    <Block title="Correções">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Correções de luz e cor">
        {LIGHT_STEPS.map(id => <StepChip key={id} id={id} settings={settings} analysis={analysis} missing="Não há céu claro no alto desta foto." onChange={onChange} />)}
      </div>
      <p className="text-[13px] leading-5 text-slate-600">{issues.length ? `Corrigido nesta foto: ${issues.map(issue => issue.label).join(', ')}.` : 'A foto já estava boa: o realce dá mais vida às cores e aos detalhes.'}{settings.steps.sky ? ' Céu azul é para fachadas e áreas externas: em foto interna, o teto claro fica azul.' : ''}</p>
      <AdjustSlider id="amt" settings={settings} disabled={!graded} hint={graded ? '' : 'Ligue Clarear, Luz das janelas ou Balanço de branco para usar.'} onChange={onChange} />
      <details className="group border-t border-slate-200 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-sm font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-primary/30">Ajuste fino<ChevronDown size={17} className="text-slate-500 transition group-open:rotate-180" aria-hidden="true" /></summary>
        <div className="space-y-2 pb-2 pt-1">
          {ADJUSTMENTS.filter(item => !item.auto && !FRAMING.includes(item.id) && (!item.requires || settings.steps[item.requires])).map(item => <AdjustSlider key={item.id} id={item.id} settings={settings} onChange={onChange} />)}
        </div>
      </details>
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-slate-200 pt-2">
        <button type="button" disabled={!manual} onClick={() => onChange(resetToAutomatic(settings, analysis))} title={hasFraming(settings) ? 'O corte e os retoques continuam' : undefined} className={textButton}><RotateCcw size={15} aria-hidden="true" />Voltar ao automático</button>
        {manual && othersCount > 0 && <button type="button" onClick={onApplyToOthers} className={textButton}><Copy size={15} aria-hidden="true" />{othersCount === 1 ? 'Usar na outra foto' : `Usar nas outras ${othersCount}`}</button>}
      </div>
    </Block>
  </div>;
}

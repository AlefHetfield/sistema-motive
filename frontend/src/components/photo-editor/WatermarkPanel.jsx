import { useId, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import { WATERMARK_DEFAULTS, WATERMARK_OPACITY, WATERMARK_POSITIONS, WATERMARK_SIZE, isDefaultWatermarkStyle } from '../../utils/watermark';

const percent = value => `${Math.round(value * 100)}%`;
const linkButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 disabled:cursor-default disabled:text-gray-400 disabled:no-underline';

function Slider({ id, label, value, limits, disabled, onChange }) {
  return <div className="grid grid-cols-[1fr_auto] items-center gap-x-3">
    <label htmlFor={id} className="text-sm font-medium text-gray-700">{label}</label>
    <output htmlFor={id} className="min-w-[4.5ch] text-right text-xs tabular-nums text-gray-500">{percent(value)}</output>
    <input id={id} type="range" min={limits.min} max={limits.max} step={limits.step} value={value} disabled={disabled} aria-valuetext={percent(value)}
      onChange={event => onChange(Number(event.target.value))}
      className="col-span-2 h-7 w-full accent-primary disabled:cursor-not-allowed disabled:opacity-50" />
  </div>;
}

// Onde o logo fica: 9 lugares numa moldura do formato da foto. As setas do teclado andam entre eles.
function PositionGrid({ value, disabled, onChange, labelledBy }) {
  const buttons = useRef([]);
  const handleKey = event => {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!moves[event.key]) return;
    event.preventDefault();
    const now = WATERMARK_POSITIONS.find(item => item.id === value);
    const [dx, dy] = moves[event.key];
    const next = WATERMARK_POSITIONS.find(item => item.column === Math.min(2, Math.max(0, now.column + dx)) && item.row === Math.min(2, Math.max(0, now.row + dy)));
    onChange(next.id);
    buttons.current[WATERMARK_POSITIONS.indexOf(next)]?.focus();
  };
  return <div role="radiogroup" aria-labelledby={labelledBy} onKeyDown={disabled ? undefined : handleKey}
    className="grid aspect-[4/3] w-[132px] shrink-0 grid-cols-3 grid-rows-3 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
    {WATERMARK_POSITIONS.map((item, index) => {
      const checked = item.id === value;
      return <button key={item.id} ref={element => { buttons.current[index] = element; }} type="button" role="radio" aria-checked={checked} aria-label={item.label} title={item.label}
        tabIndex={checked ? 0 : -1} disabled={disabled} onClick={() => onChange(item.id)}
        className="group grid place-items-center rounded-md transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed">
        <span aria-hidden="true" className={checked ? 'h-3 w-6 rounded-[3px] bg-primary' : 'h-1.5 w-1.5 rounded-full bg-slate-300 transition group-hover:bg-slate-500'} />
      </button>;
    })}
  </div>;
}

// Marca d'água das fotos baixadas no editor: ligar e escolher o jeito. Vale para a pessoa (fica guardado),
// não para a foto. settings e onChange vêm de useWatermarkSettings.
export default function WatermarkPanel({ settings, onChange, disabled = false }) {
  const baseId = useId();
  const on = settings.enabled;
  return <section className="space-y-3 border-t border-slate-100 pt-5" aria-labelledby={`${baseId}-title`}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id={`${baseId}-title`} className="text-sm font-bold text-gray-900">Marca d'água</h2>
        <p id={`${baseId}-status`} className="mt-0.5 text-xs leading-5 text-gray-500">{on ? 'As fotos baixadas saem com o logo da Motive.' : 'Coloca o logo da Motive nas fotos que você baixar.'}</p>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={`${baseId}-title`} aria-describedby={`${baseId}-status`} disabled={disabled}
        onClick={() => onChange({ enabled: !on })}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'bg-[#315B78]' : 'bg-slate-300'}`}>
        <span aria-hidden="true" className={`inline-block h-5 w-5 rounded-full bg-[#fff] shadow transition-transform ${on ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
      </button>
    </div>
    {on && <>
      <div className="flex items-start gap-4">
        <div className="space-y-1.5">
          <p id={`${baseId}-position`} className="text-sm font-medium text-gray-700">Posição</p>
          <PositionGrid value={settings.position} disabled={disabled} onChange={position => onChange({ position })} labelledBy={`${baseId}-position`} />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Slider id={`${baseId}-size`} label="Tamanho" value={settings.size} limits={WATERMARK_SIZE} disabled={disabled} onChange={size => onChange({ size })} />
          <Slider id={`${baseId}-opacity`} label="Opacidade" value={settings.opacity} limits={WATERMARK_OPACITY} disabled={disabled} onChange={opacity => onChange({ opacity })} />
        </div>
      </div>
      <button type="button" disabled={disabled || isDefaultWatermarkStyle(settings)} className={linkButton}
        onClick={() => onChange({ position: WATERMARK_DEFAULTS.position, size: WATERMARK_DEFAULTS.size, opacity: WATERMARK_DEFAULTS.opacity })}>
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />Voltar ao padrão
      </button>
      <p className="text-xs leading-5 text-gray-500">O seu jeito fica guardado para as próximas fotos. A capa de post sai sem marca d'água.</p>
    </>}
  </section>;
}

import { useId, useRef } from 'react';
import { Images, RotateCcw, WandSparkles } from 'lucide-react';
import { EXPORT_PRESETS } from '../../utils/photoEnhance';
import { WATERMARK_DEFAULTS, WATERMARK_OPACITY, WATERMARK_POSITIONS, WATERMARK_SIZE, isDefaultWatermarkStyle } from '../../utils/watermark';
import { optionClass } from '../ui/styles';
import { textButton } from './classes';
import { Block, Slider } from './parts';

const percent = value => `${Math.round(value * 100)}%`;
const OUTPUTS = [
  { id: 'enhanced', label: 'Realçadas', detail: 'Com tudo o que foi ajustado', icon: WandSparkles },
  { id: 'original', label: 'Originais', detail: 'Como vieram, só com o borrado', icon: Images },
];

// Onde o logo fica: 9 lugares numa moldura do formato da foto. As setas do teclado andam entre eles.
function PositionGrid({ value, disabled, onChange }) {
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
  return <div role="radiogroup" aria-label="Posição do logo" onKeyDown={disabled ? undefined : handleKey} className="grid aspect-[4/3] w-32 shrink-0 grid-cols-3 grid-rows-3 rounded-lg border border-slate-300 bg-white p-0.5">
    {WATERMARK_POSITIONS.map((item, index) => {
      const checked = item.id === value;
      return <button key={item.id} ref={element => { buttons.current[index] = element; }} type="button" role="radio" aria-checked={checked} aria-label={item.label} title={item.label} tabIndex={checked ? 0 : -1} disabled={disabled} onClick={() => onChange(item.id)}
        className="group grid place-items-center rounded-md hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed">
        <span aria-hidden="true" className={checked ? 'h-3 w-6 rounded-[3px] bg-primary' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
      </button>;
    })}
  </div>;
}

/** Como as fotos saem: com ou sem edição, o tamanho e a marca d'água. Vale para todas e fica guardado para a pessoa. */
export default function OutputPanel({ output, onOutput, presetId, onPreset, watermark, onWatermark, disabled, children }) {
  const id = useId();
  const on = watermark.enabled;
  return <div className="space-y-5">
    <Block title="Como as fotos saem">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Como as fotos saem">
        {OUTPUTS.map(({ id: option, label, detail, icon }) => { const Icon = icon; return <button key={option} type="button" role="radio" aria-checked={output === option} disabled={disabled} onClick={() => onOutput(option)} className={`min-h-14 px-3 py-2 ${optionClass(output === option)}`}>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><Icon size={16} className="shrink-0 text-primary" aria-hidden="true" />{label}</span><span className="block text-[13px] leading-5 text-slate-600">{detail}</span>
        </button>; })}
      </div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tamanho das fotos">
        {EXPORT_PRESETS.map(option => <button key={option.id} type="button" role="radio" aria-checked={presetId === option.id} disabled={disabled} onClick={() => onPreset(option.id)} className={`min-h-14 px-3 py-2 ${optionClass(presetId === option.id)}`}>
          <span className="block text-sm font-semibold text-slate-900">{option.label}</span><span className="block text-[13px] leading-5 text-slate-600">{option.detail}</span>
        </button>)}
      </div>
    </Block>
    <Block title={<span id={`${id}-mark`}>Marca d&apos;água</span>} action={<button type="button" role="switch" aria-checked={on} aria-labelledby={`${id}-mark`} disabled={disabled} onClick={() => onWatermark({ enabled: !on })}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'bg-primary' : 'bg-slate-400'}`}>
      <span aria-hidden="true" className={`inline-block h-5 w-5 rounded-full bg-[#fff] transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>}>
      {on ? <>
        <div className="flex items-start gap-4">
          <PositionGrid value={watermark.position} disabled={disabled} onChange={position => onWatermark({ position })} />
          <div className="min-w-0 flex-1 space-y-1">
            <Slider label="Tamanho" value={watermark.size} text={percent(watermark.size)} {...WATERMARK_SIZE} disabled={disabled} onChange={size => onWatermark({ size })} />
            <Slider label="Opacidade" value={watermark.opacity} text={percent(watermark.opacity)} {...WATERMARK_OPACITY} disabled={disabled} onChange={opacity => onWatermark({ opacity })} />
          </div>
        </div>
        {!isDefaultWatermarkStyle(watermark) && <button type="button" disabled={disabled} className={textButton} onClick={() => onWatermark({ position: WATERMARK_DEFAULTS.position, size: WATERMARK_DEFAULTS.size, opacity: WATERMARK_DEFAULTS.opacity })}><RotateCcw size={15} aria-hidden="true" />Voltar ao padrão</button>}
      </> : <p className="text-[13px] leading-5 text-slate-600">O logo da Motive por cima das fotos baixadas. A capa de post sai sem ele.</p>}
    </Block>
    {children}
  </div>;
}

import { useId, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import Popover from '../ui/Popover';
import { ROOMS } from '../../utils/photoDesk';
import { chipClass, textButton } from './classes';

/** Controle deslizante com o nome e o valor. `hint` explica por que está desligado ou o que ele faz. */
export function Slider({ label, value, text, min, max, step, disabled = false, hint = '', onChange }) {
  const id = useId();
  return <div className="grid grid-cols-[1fr_auto] items-center gap-x-3">
    <label htmlFor={id} className="text-sm font-medium text-slate-700">{label}</label>
    <output htmlFor={id} className="min-w-[4.5ch] text-right text-[13px] tabular-nums text-slate-500">{text}</output>
    <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-valuetext={text} aria-describedby={hint ? `${id}-hint` : undefined} onChange={event => onChange(Number(event.target.value))}
      className="col-span-2 h-8 w-full accent-primary disabled:cursor-not-allowed disabled:opacity-50" />
    {hint && <p id={`${id}-hint`} className="col-span-2 text-[13px] leading-5 text-slate-500">{hint}</p>}
  </div>;
}

export function Block({ title, action, children }) {
  return <section className="space-y-3 border-t border-slate-200 pt-5 first:border-t-0 first:pt-0">
    {(title || action) && <div className="flex min-h-8 items-center justify-between gap-3"><h3 className="text-base font-semibold text-slate-900 font-wide">{title}</h3>{action}</div>}
    {children}
  </section>;
}

/** Escolha do cômodo em um botão. `suggestion`: o que o nome do arquivo diz. `onPick('')` tira o nome. */
export function RoomPicker({ value, suggestion = '', onPick, label, className, icon = true, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const pick = room => { setOpen(false); onPick(room); };
  return <>
    <button ref={ref} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(now => !now)} className={className}>
      {icon && <MapPin size={16} aria-hidden="true" className="shrink-0" />}<span className="truncate">{label}</span><ChevronDown size={15} aria-hidden="true" className="shrink-0" />
    </button>
    {open && <Popover anchorRef={ref} label="Escolher o cômodo" align={align} className="w-[21rem]" onClose={() => setOpen(false)}>
      <div className="p-3">
        {suggestion && suggestion !== value && <button type="button" data-autofocus onClick={() => pick(suggestion)} className={`${chipClass(false)} mb-3 w-full`}>Pelo nome do arquivo: <b className="font-semibold">{suggestion}</b></button>}
        <div className="flex flex-wrap gap-1.5">
          {[...ROOMS, ...(value && !ROOMS.includes(value) ? [value] : [])].map(room => <button key={room} type="button" aria-pressed={room === value} onClick={() => pick(room)} className={chipClass(room === value)}>{room === value && <Check size={14} strokeWidth={3} aria-hidden="true" />}{room}</button>)}
        </div>
        {value !== '' && <button type="button" onClick={() => pick('')} className={`${textButton} mt-2`}>Tirar o nome</button>}
      </div>
    </Popover>}
  </>;
}

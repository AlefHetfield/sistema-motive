import { Plus, Trash2 } from 'lucide-react';
import { optionClass } from '../ui/styles';
import { textButton } from './classes';
import { Block, Slider } from './parts';
import { RETOUCH_TOOLS } from './retouchTools';

const strength = value => (Math.abs(value) < 0.005 ? 'sem efeito' : `${value > 0 ? 'clareia' : 'escurece'} ${Math.round(Math.abs(value) * 100)}%`);

/** As três ferramentas de retoque e o controle da área escolhida. `original`: as fotos saem sem edição, só com o borrado. */
export default function RetouchPanel({ tool, onTool, areas, selected, original, waiting, onAdd, onClear, onStrength }) {
  const area = areas[selected];
  return <div className="space-y-5">
    <Block title="Retocar">
      <div role="radiogroup" aria-label="Ferramenta de retoque" className="grid gap-2">
        {RETOUCH_TOOLS.map(({ id, label, detail, icon }) => { const Icon = icon; const off = original && id !== 'blur'; return <button key={id} type="button" role="radio" aria-checked={tool.id === id} disabled={off} onClick={() => onTool(id)} className={`flex min-h-14 items-start gap-3 px-3 py-2.5 ${optionClass(tool.id === id)}`}>
          <Icon size={19} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" /><span><span className="block text-sm font-semibold text-slate-900">{label}</span><span className="block text-[13px] leading-5 text-slate-600">{off ? 'Só nas fotos realçadas.' : detail}</span></span>
        </button>; })}
      </div>
    </Block>
    <Block title={areas.length ? `${areas.length} ${areas.length === 1 ? 'área marcada' : 'áreas marcadas'}` : 'Nenhuma área marcada'}>
      <p className="text-[13px] leading-5 text-slate-600">{tool.how}</p>
      {tool.id === 'light' && area && <Slider label="Luz da área" value={area.a} text={strength(area.a)} min={-1} max={1} step={0.05} onChange={onStrength} />}
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <button type="button" disabled={waiting || areas.length >= tool.max} onClick={onAdd} className={textButton}><Plus size={16} aria-hidden="true" />Marcar no meio da foto</button>
        {areas.length > 0 && <button type="button" disabled={waiting} onClick={onClear} className={textButton}><Trash2 size={15} aria-hidden="true" />Tirar todas</button>}
      </div>
      {areas.length >= tool.max && <p className="text-[13px] leading-5 text-amber-700">Esta foto já tem o máximo de {tool.max} áreas.</p>}
    </Block>
  </div>;
}

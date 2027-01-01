import { Ruler, Scan } from 'lucide-react';
import { CROP_RATIOS } from '../../utils/photoGeometry';
import { optionClass } from '../ui/styles';
import { AdjustSlider, StepChip } from './LightPanel';
import { chipClass, textButton } from './classes';
import { Block } from './parts';

// O formato desenhado, para reconhecer sem ler os números.
function Shape({ value }) {
  const ratio = value || 1.25;
  const width = ratio >= 1 ? 22 : 22 * ratio, height = ratio >= 1 ? 22 / ratio : 22;
  return <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" className="shrink-0 text-primary"><rect x={13 - width / 2} y={13 - height / 2} width={width} height={height} rx="2" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={value ? undefined : '4 3'} /></svg>;
}

/** Corte, prumo, giro e perspectiva. `plumb`: a pessoa está riscando a parede. onTurning: mostra a grade enquanto gira. */
export default function FramePanel({ photo, ratio, onRatio, onWhole, plumb, onPlumb, onTurning, onChange }) {
  const { analysis, settings } = photo;
  return <div className="space-y-5">
    <Block title="Corte" action={settings.crop && <button type="button" onClick={onWhole} className={textButton}><Scan size={15} aria-hidden="true" />Foto inteira</button>}>
      <div role="radiogroup" aria-label="Formato do corte" className="grid grid-cols-2 gap-2">
        {CROP_RATIOS.map(item => <button key={item.id} type="button" role="radio" aria-checked={ratio === item.id} onClick={() => onRatio(item.id)} className={`flex min-h-14 items-center gap-2.5 px-3 py-1.5 ${optionClass(ratio === item.id)}`}>
          <Shape value={item.value} /><span className="min-w-0"><span className="block text-sm font-semibold text-slate-900">{item.label}</span><span className="block truncate text-[13px] leading-5 text-slate-600">{item.hint}</span></span>
        </button>)}
      </div>
      <p className="text-[13px] leading-5 text-slate-600">Arraste as bordas na foto. O que fica escuro sai do anúncio, e dá para voltar atrás quando quiser.</p>
    </Block>
    <Block title="Endireitar">
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={plumb} onClick={onPlumb} title="Risque uma parede ou o piso, e a foto gira até ele ficar reto" className={chipClass(plumb)}><Ruler size={15} aria-hidden="true" />Prumo</button>
        <StepChip id="straight" settings={settings} analysis={analysis} onChange={onChange} />
        <StepChip id="persp" settings={settings} analysis={analysis} missing="As paredes desta foto não fecham, ou não deu para medir. Corrija no controle abaixo." onChange={onChange} />
      </div>
      <p className="text-[13px] leading-5 text-slate-600">{plumb ? 'Risque na foto por cima de uma parede, de um batente ou do piso: a foto gira até ele ficar reto.'
        : !settings.steps.persp && analysis.keystone ? `As paredes parecem fechar para ${analysis.keystone > 0 ? 'baixo' : 'cima'}: a Perspectiva deixa retas, e corta um pouco das bordas.` : 'O prumo usa um risco seu para achar o ângulo certo.'}</p>
      <div onPointerDown={() => onTurning(true)} className="space-y-2">
        <AdjustSlider id="rot" settings={settings} onChange={onChange} />
        <AdjustSlider id="persp" settings={settings} onChange={onChange} />
      </div>
    </Block>
  </div>;
}

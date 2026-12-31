import { useEffect, useRef } from 'react';
import { Check, Crop, Droplet, Plus, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { CROP_RATIOS, MAX_BLURS } from '../../utils/photoGeometry';
import { MAX_ZOOM } from '../../utils/stageZoom';

const toolButton = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm sm:px-3 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-default disabled:opacity-40';
const plain = `${toolButton} text-gray-600 hover:bg-slate-100 hover:text-gray-900 disabled:hover:bg-transparent`;
const solid = `${toolButton} bg-primary text-white hover:bg-primary-hover`;
const icon = 'h-10 w-9 place-items-center sm:w-10 rounded-lg text-gray-600 transition hover:bg-slate-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent';
const bar = 'flex min-h-14 flex-wrap items-center gap-x-1 gap-y-1 sm:gap-x-2 border-t border-slate-200 bg-white px-2 py-2 sm:px-3';

// Barra embaixo da foto: ferramentas (cortar e borrar), desfazer e zoom. Com uma ferramenta aberta, vira a barra dela.
// crop: { value, onRatio, onApply, onCancel, onClear }; blur: { count, onAdd, onDone }; history: { undo, redo } (null:
// nada a fazer). original: as fotos saem sem realce, e aí não há corte.
export default function StageToolbar({ tool, onTool, disabled, original, crop, blur, blurCount, cropped, history, zoom }) {
  const buttons = useRef({});
  const lastTool = useRef('');
  // Fechou a ferramenta: o foco volta para o botão que a abriu (o que tinha o foco sumiu).
  useEffect(() => {
    if (!tool && lastTool.current && (!document.activeElement || document.activeElement === document.body)) buttons.current[lastTool.current]?.focus({ preventScroll: true });
    lastTool.current = tool;
  }, [tool]);
  if (tool === 'crop') {
    const whole = crop.value.w > 0.999 && crop.value.h > 0.999;
    return <div className={bar} role="toolbar" aria-label="Cortar a foto">
      <div role="radiogroup" aria-label="Formato do corte" className="flex flex-wrap gap-1">
        {CROP_RATIOS.map(ratio => <button key={ratio.id} type="button" role="radio" aria-checked={crop.value.ratio === ratio.id} title={ratio.hint} onClick={() => crop.onRatio(ratio.id)}
          className={`min-h-10 rounded-lg border px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${crop.value.ratio === ratio.id ? 'border-primary bg-primary/10 text-primary' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
          {ratio.label}<span className="sr-only">: {ratio.hint}</span>
        </button>)}
      </div>
      <div className="ml-auto flex items-center gap-1">
        {!whole && <button type="button" onClick={crop.onClear} className={plain}>Foto inteira</button>}
        <button type="button" onClick={crop.onCancel} className={plain}>Cancelar</button>
        <button type="button" onClick={crop.onApply} className={solid}><Check className="h-4 w-4" aria-hidden="true" />Aplicar</button>
      </div>
    </div>;
  }
  if (tool === 'blur') {
    return <div className={bar} role="toolbar" aria-label="Borrar uma área da foto">
      <p className="min-w-0 flex-1 basis-52 px-1 text-xs leading-5 text-gray-600">Arraste sobre a placa, o rosto ou o que quiser esconder.{blur.count ? ` ${blur.count === 1 ? '1 área borrada' : `${blur.count} áreas borradas`}.` : ''}</p>
      <div className="ml-auto flex items-center gap-1">
        <ZoomButtons zoom={zoom} disabled={disabled} />
        <button type="button" onClick={blur.onAdd} disabled={blur.count >= MAX_BLURS} className={plain} title="Põe uma área no meio da foto, para mover com as setas"><Plus className="h-4 w-4" aria-hidden="true" />Área</button>
        <button type="button" onClick={blur.onDone} className={solid}><Check className="h-4 w-4" aria-hidden="true" />Concluir</button>
      </div>
    </div>;
  }
  return <div className={bar} role="toolbar" aria-label="Ferramentas da foto">
    <button ref={element => { buttons.current.crop = element; }} type="button" disabled={disabled || original} onClick={() => onTool('crop')} className={cropped && !original ? `${plain} text-primary` : plain}
      title={original ? 'As fotos originais saem sem corte' : cropped ? 'Foto cortada: abrir para mudar' : 'Cortar a foto'}>
      <Crop className="h-4 w-4" aria-hidden="true" />{cropped && !original ? 'Cortada' : 'Cortar'}
    </button>
    <button ref={element => { buttons.current.blur = element; }} type="button" disabled={disabled} onClick={() => onTool('blur')} className={blurCount ? `${plain} text-primary` : plain} title="Esconder placa de carro, rosto ou porta-retrato">
      <Droplet className="h-4 w-4" aria-hidden="true" />Borrar{blurCount ? ` (${blurCount})` : ''}
    </button>
    <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
    <button type="button" disabled={disabled || !history.undo} onClick={history.undo} className={`grid ${icon}`} aria-label="Desfazer" aria-keyshortcuts="Control+Z" title="Desfazer (Ctrl+Z)"><Undo2 className="h-4 w-4" aria-hidden="true" /></button>
    <button type="button" disabled={disabled || !history.redo} onClick={history.redo} className={`grid ${icon}`} aria-label="Refazer" aria-keyshortcuts="Control+Shift+Z" title="Refazer (Ctrl+Shift+Z)"><Redo2 className="h-4 w-4" aria-hidden="true" /></button>
    <div className="ml-auto flex items-center"><ZoomButtons zoom={zoom} disabled={disabled} /></div>
  </div>;
}

// No celular há a pinça: a porcentagem só aparece com a foto aproximada, para a barra caber numa linha.
function ZoomButtons({ zoom, disabled }) {
  const scale = zoom.view.zoom;
  return <div role="group" aria-label="Zoom" className="flex items-center">
    <button type="button" disabled={disabled || scale <= 1} onClick={() => zoom.zoomBy(1 / 1.5)} className={`hidden sm:grid ${icon}`} aria-label="Afastar" title="Afastar (Ctrl + roda do mouse)"><ZoomOut className="h-4 w-4" aria-hidden="true" /></button>
    <button type="button" disabled={disabled || scale <= 1} onClick={zoom.reset} title="Voltar a ver a foto inteira" aria-label={`Zoom de ${Math.round(scale * 100)}%. Ver a foto inteira`}
      className={`min-h-10 min-w-12 rounded-lg px-1 text-xs font-semibold tabular-nums text-gray-600 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-default disabled:hover:bg-transparent ${scale <= 1 ? 'hidden sm:block' : ''}`}>{Math.round(scale * 100)}%</button>
    <button type="button" disabled={disabled || scale >= MAX_ZOOM} onClick={() => zoom.zoomBy(1.5)} className={`grid ${icon}`} aria-label="Aproximar" title="Aproximar (Ctrl + roda do mouse, ou duplo clique na foto)"><ZoomIn className="h-4 w-4" aria-hidden="true" /></button>
  </div>;
}

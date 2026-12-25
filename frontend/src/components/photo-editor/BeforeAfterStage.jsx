import { useRef, useState } from 'react';
import { ArrowLeftRight, LoaderCircle } from 'lucide-react';
import { watermarkRect } from '../../utils/watermark';

const MODES = [
  { id: 'compare', label: 'Comparar' },
  { id: 'result', label: 'Resultado' },
];
const tagClass = 'pointer-events-none absolute rounded-md bg-slate-950/65 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm';

export function StageModeSwitch({ mode, onModeChange }) {
  return <div role="group" aria-label="Como ver a foto" className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
    {MODES.map(option => <button key={option.id} type="button" aria-pressed={mode === option.id} onClick={() => onModeChange(option.id)}
      className={`min-h-9 rounded-[10px] px-3 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${mode === option.id ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
      {option.label}
    </button>)}
  </div>;
}

// O logo da marca d'água por cima da foto, no lugar e na opacidade em que sai no arquivo.
function WatermarkOverlay({ watermark, size, style }) {
  const [logo, setLogo] = useState(null);
  const rect = logo && size ? watermarkRect(size.width, size.height, logo.width, logo.height, watermark) : null;
  const share = (value, total) => `${(value / total) * 100}%`;
  return <div aria-hidden="true" data-watermark-preview="" style={style} className="pointer-events-none absolute inset-0">
    <img src={watermark.url} alt="" draggable={false} onLoad={event => setLogo({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
      style={rect ? { left: share(rect.x, size.width), top: share(rect.y, size.height), width: share(rect.width, size.width), height: share(rect.height, size.height), opacity: watermark.opacity } : { opacity: 0 }}
      className="absolute max-w-none select-none" />
  </div>;
}

/**
 * A foto grande: em "Comparar", a cortina divide o antes (esquerda) e o depois (direita); em "Resultado", só o
 * depois, e segurar o clique, o dedo ou a barra de espaço mostra o original. Em "original" (fotos que saem sem
 * realce), só a foto como sai. Os canvases são desenhados pela página. Com zoom (useStageZoom), arrastar anda pela foto.
 * watermark: { url, position, size, opacity } para mostrar a marca d'água no depois (ou na original).
 * children: a ferramenta aberta (corte ou borrado), por cima da foto; com ela, só o depois aparece.
 */
export default function BeforeAfterStage({ size, ready, busy, mode, beforeRef, afterRef, photoName, watermark = null, zoom, boxRef, pinchRef, children = null }) {
  const [split, setSplit] = useState(0.5);
  const [action, setAction] = useState(''); // '' | 'split' | 'hold' | 'pan'
  const lastPoint = useRef(null);
  const frameRef = useRef(null);
  const ratio = size ? size.width / size.height : 4 / 3;
  const tool = Boolean(children);
  const compare = mode === 'compare' && !tool;
  const original = mode === 'original';
  const zoomed = zoom.view.zoom > 1;

  const moveSplit = event => {
    const box = frameRef.current.getBoundingClientRect();
    setSplit(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)));
  };
  const start = (event, next) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    lastPoint.current = { x: event.clientX, y: event.clientY };
    setAction(next);
    if (next === 'split') moveSplit(event);
  };
  const handlePointerDown = event => {
    if (!ready || tool || event.button > 0 || pinchRef.current) return;
    if (compare && !zoomed) start(event, 'split');
    else if (compare || original) { if (zoomed) start(event, 'pan'); } else start(event, 'hold');
  };
  const handlePointerMove = event => {
    if (!action) return;
    if (pinchRef.current) { setAction(''); return; }
    if (action === 'split') { moveSplit(event); return; }
    const dx = event.clientX - lastPoint.current.x, dy = event.clientY - lastPoint.current.y;
    if (action === 'hold') {
      if (!zoomed || Math.hypot(dx, dy) < 5) return; // segurar parado mostra o original; arrastar anda pela foto
      setAction('pan');
    }
    lastPoint.current = { x: event.clientX, y: event.clientY };
    zoom.panBy(dx, dy);
  };
  const endPointer = () => setAction('');
  const handleSliderKey = event => {
    const steps = { ArrowLeft: -0.05, ArrowRight: 0.05, PageDown: -0.25, PageUp: 0.25 };
    if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); setSplit(event.key === 'Home' ? 0 : 1); return; }
    if (!(event.key in steps) || event.shiftKey) return;
    event.preventDefault();
    setSplit(current => Math.min(1, Math.max(0, current + steps[event.key])));
  };
  const handleHoldKey = down => event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    setAction(down ? 'hold' : '');
  };
  const showOriginal = !compare && !original && !tool && action === 'hold';
  const afterStyle = compare ? { clipPath: `inset(0 0 0 ${split * 100}%)` } : { opacity: showOriginal ? 0 : 1 };
  const cursor = tool ? '' : zoomed ? (action === 'pan' ? 'cursor-grabbing' : 'cursor-grab') : compare ? 'cursor-ew-resize' : original ? '' : 'cursor-pointer';
  const { zoom: scale, x, y } = zoom.view;

  return <div className="relative h-full w-full overflow-hidden p-3 sm:p-4">
    <div ref={boxRef} {...zoom.touch} className="relative h-full w-full [container-type:size]">
      <div ref={frameRef} style={{ width: `calc(min(100cqw, 100cqh * ${ratio}) * ${scale})`, aspectRatio: size ? `${size.width} / ${size.height}` : '4 / 3', transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))` }}
        onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={endPointer} onPointerCancel={endPointer} onLostPointerCapture={endPointer}
        onDoubleClick={event => { if (ready && !tool) zoom.toggleAt({ x: event.clientX, y: event.clientY }); }}
        className={`absolute left-1/2 top-1/2 max-w-none touch-none select-none overflow-hidden rounded-lg shadow-[0_12px_40px_rgba(0,0,0,.45)] transition-opacity ${ready ? 'opacity-100' : 'opacity-0'} ${cursor}`}>
        <canvas ref={beforeRef} className="block h-full w-full" aria-hidden="true" />
        <canvas ref={afterRef} style={afterStyle} className="absolute inset-0 h-full w-full" role="img"
          aria-label={`${photoName || 'Foto'} ${original ? 'sem realce' : 'depois da correção'}${watermark && !tool ? `, com a marca d'água` : ''}`} />
        {watermark && !tool && <WatermarkOverlay watermark={watermark} size={size} style={afterStyle} />}
        {tool ? children : original ? <span className={`${tagClass} left-3 top-3`}>Original</span> : compare ? <>
          <span className={`${tagClass} left-3 top-3`}>Antes</span>
          <span className={`${tagClass} right-3 top-3`}>Depois</span>
          <div role="slider" tabIndex={ready ? 0 : -1} aria-label="Comparar antes e depois" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)}
            aria-valuetext={`${Math.round(split * 100)}% da foto mostrando o antes`} onKeyDown={handleSliderKey}
            onPointerDown={event => { if (ready && !event.button && !pinchRef.current) { event.stopPropagation(); start(event, 'split'); } }}
            style={{ left: `${split * 100}%` }} className="group absolute inset-y-0 w-11 -translate-x-1/2 cursor-ew-resize outline-none">
            <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white" />
            <span className="absolute left-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg ring-primary/40 group-focus-visible:ring-4">
              <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
        </> : <>
          <span className={`${tagClass} left-3 top-3`}>{showOriginal ? 'Original' : 'Depois'}</span>
          <button type="button" tabIndex={ready ? 0 : -1} onKeyDown={handleHoldKey(true)} onKeyUp={handleHoldKey(false)} onBlur={() => setAction('')}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-950/65 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80">
            Segure na foto para ver o original
          </button>
        </>}
      </div>
    </div>
    {busy && <span role="status" className="absolute bottom-6 right-6 inline-flex items-center gap-1.5 rounded-md bg-slate-950/70 px-2.5 py-1 text-xs font-semibold text-white">
      <LoaderCircle className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />Processando…
    </span>}
  </div>;
}

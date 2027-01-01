import { useRef, useState } from 'react';
import { ArrowLeftRight, LoaderCircle } from 'lucide-react';
import { watermarkRect } from '../../utils/watermark';
import Button from '../ui/Button';

// O logo da marca d'água por cima da foto, no lugar e na opacidade em que sai no arquivo.
function Watermark({ watermark, size, style }) {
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
 * A foto aberta. mode: 'compare' (a cortina divide o antes e o depois), 'result' (só o depois; segurar mostra como veio) ou
 * 'original' (a foto sem edição, como ela sai). Com uma ferramenta por cima (`children`), só o depois. Com zoom, arrastar
 * anda pela foto. stage: usePhotoStage. watermark: { url, position, size, opacity } para mostrar a marca d'água. placeholder: a miniatura, enquanto a foto abre.
 */
export default function PhotoStage({ stage, mode, photoName, watermark, placeholder = '', children }) {
  const { beforeRef, afterRef, boxRef, pinchRef, zoom, ready, failed, error, shownSize: size, busy, retry } = stage;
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
      if (!zoomed || Math.hypot(dx, dy) < 5) return; // segurar parado mostra como veio; arrastar anda pela foto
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
  const asCame = !compare && !original && !tool && action === 'hold';
  const afterStyle = compare ? { clipPath: `inset(0 0 0 ${split * 100}%)` } : { opacity: asCame ? 0 : 1 };
  const cursor = tool ? '' : zoomed ? (action === 'pan' ? 'cursor-grabbing' : 'cursor-grab') : compare ? 'cursor-ew-resize' : original ? '' : 'cursor-pointer';
  const { zoom: scale, x, y } = zoom.view;

  return <div className="photo-stage" style={{ '--ratio': ratio }} data-tool={tool || undefined}>
    <div className="h-full w-full overflow-hidden p-2.5 lg:p-4">
      <div ref={boxRef} {...zoom.touch} className="photo-frame relative h-full w-full">
        <div ref={frameRef} style={{ width: `calc(min(100cqw, 100cqh * ${ratio}) * ${scale})`, aspectRatio: size ? `${size.width} / ${size.height}` : '4 / 3', transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))` }}
          onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={endPointer} onPointerCancel={endPointer} onLostPointerCapture={endPointer}
          onDoubleClick={event => { if (ready && !tool) zoom.toggleAt({ x: event.clientX, y: event.clientY }); }}
          className={`photo-print absolute left-1/2 top-1/2 max-w-none touch-none select-none overflow-hidden ${ready ? 'opacity-100' : 'opacity-0'} ${cursor}`}>
          <canvas ref={beforeRef} className="block h-full w-full" aria-hidden="true" />
          <canvas ref={afterRef} style={afterStyle} className="absolute inset-0 h-full w-full" role="img"
            aria-label={`${photoName || 'Foto'} ${original ? 'sem realce' : 'depois da correção'}${watermark && !tool ? `, com a marca d'água` : ''}`} />
          {watermark && !tool && <Watermark watermark={watermark} size={size} style={afterStyle} />}
          {tool ? children : original ? <span className="photo-word left-3 top-3">Como veio</span> : compare ? <>
            {split > .12 && <span className="photo-word left-3 top-3">Antes</span>}
            {split < .88 && <span className="photo-word right-3 top-3">Depois</span>}
            <div role="slider" tabIndex={ready ? 0 : -1} aria-label="Comparar antes e depois" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)}
              aria-valuetext={`${Math.round(split * 100)}% da foto mostrando o antes`} onKeyDown={handleSliderKey}
              onPointerDown={event => { if (ready && !event.button && !pinchRef.current) { event.stopPropagation(); start(event, 'split'); } }}
              style={{ left: `${split * 100}%` }} className="group absolute inset-y-0 w-11 -translate-x-1/2 cursor-ew-resize outline-none">
              <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-[#fff]" />
              <span className="photo-knob group-focus-visible:ring-2 group-focus-visible:ring-marca-200"><ArrowLeftRight size={19} aria-hidden="true" /></span>
            </div>
          </> : <button type="button" tabIndex={ready ? 0 : -1} onKeyDown={handleHoldKey(true)} onKeyUp={handleHoldKey(false)} onBlur={() => setAction('')}
            className="photo-word bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{asCame ? 'Como veio' : 'Segure para ver como veio'}</button>}
        </div>
      </div>
    </div>
    {!ready && !failed && placeholder && <img src={placeholder} alt="" className="photo-placeholder" />}
    {!ready && !failed && <p role="status" className="photo-word"><LoaderCircle size={15} className="motion-safe:animate-spin" aria-hidden="true" />Abrindo a foto…</p>}
    {failed && <div role="alert" className="absolute max-w-sm px-6 text-center text-sm leading-6 text-slate-800"><p>{error}</p><Button variant="secondary" size="sm" className="mt-3 max-lg:h-11" onClick={retry}>Tentar de novo</Button></div>}
    {busy && <span role="status" className="photo-word bottom-5 right-5"><LoaderCircle size={14} className="motion-safe:animate-spin" aria-hidden="true" />Refazendo…</span>}
  </div>;
}

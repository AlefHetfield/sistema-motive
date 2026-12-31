import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, X } from 'lucide-react';
import { previewContract } from '../../services/api';
import Button from '../ui/Button';
import useDialog from '../ui/useDialog';

const PAGE_WIDTH = 860;
const iconButton = 'flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-30 max-lg:h-11 max-lg:w-11';

// Reabrir sem ter mudado nada não converte de novo.
const last = { data: null, blob: null };

// O servidor converte um contrato por vez: com outro na frente, a página espera a vez dela.
const TURNS = 15;
async function convert(data, signal, turn = 1) {
  if (last.data === data) return last.blob;
  try {
    last.blob = await previewContract(data, signal);
    last.data = data;
    return last.blob;
  } catch (error) {
    if (error.status !== 429 || turn >= TURNS || signal.aborted) throw error;
    await new Promise(resolve => { setTimeout(resolve, 1500); });
    signal.throwIfAborted();
    return convert(data, signal, turn + 1);
  }
}

function Page({ pdf, number, width, onError }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    let active = true;
    let task;
    (async () => {
      const page = await pdf.getPage(number);
      if (!active) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: width * ratio / page.getViewport({ scale: 1 }).width });
      const canvas = canvasRef.current;
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      task = page.render({ canvasContext: canvas.getContext('2d'), viewport });
      await task.promise;
    })().catch(failure => { if (active && failure.name !== 'RenderingCancelledException') onError(); });
    return () => { active = false; task?.cancel(); };
  }, [pdf, number, width, onError]);
  return <canvas ref={canvasRef} role="img" aria-label={`Página ${number} de ${pdf.numPages}`} data-theme-surface="paper" style={{ width, aspectRatio: '210 / 297', colorScheme: 'light' }} className="mx-auto block bg-white" />;
}

/** As páginas do contrato como saem do Word. Convertidas só quando alguém pede para ver. */
export default function ContractPages({ data, onClose }) {
  const dialogRef = useRef(null);
  const deskRef = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState(0);
  const failed = useCallback(() => setError('Não foi possível desenhar as páginas.'), []);
  useDialog(dialogRef, { onClose });

  useEffect(() => {
    const measure = () => setRoom(deskRef.current.clientWidth);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  useEffect(() => {
    const request = new AbortController();
    let task;
    (async () => {
      // Fechar logo em seguida não chega a pedir a conversão.
      await new Promise(resolve => { setTimeout(resolve, 60); });
      request.signal.throwIfAborted();
      const [blob, pdfjs, worker] = await Promise.all([convert(data, request.signal), import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (request.signal.aborted) return;
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
      const document = await task.promise;
      if (!request.signal.aborted) setPdf(document);
    })().catch(failure => { if (!request.signal.aborted) setError(failure.message || 'Não foi possível montar as páginas.'); });
    return () => { request.abort(); task?.destroy(); };
  }, [data, attempt]);

  const width = Math.round(Math.min(PAGE_WIDTH, Math.max(240, room - 24)) * zoom);
  return createPortal(<div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="contract-pages-title" className="fixed inset-0 z-[80] flex flex-col bg-slate-200">
    <header className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-white py-2 pl-4 pr-2 lg:pl-7 lg:pr-5">
      <h2 id="contract-pages-title" className="font-wide mr-auto min-w-0 truncate text-base font-semibold text-slate-900">Páginas do contrato</h2>
      <button type="button" aria-label="Diminuir" disabled={!pdf || zoom <= 0.75} onClick={() => setZoom(value => value - 0.25)} className={iconButton}><Minus size={18} aria-hidden="true" /></button>
      <span aria-live="polite" className="w-11 text-center text-sm tabular-nums text-slate-700">{Math.round(zoom * 100)}%</span>
      <button type="button" aria-label="Aumentar" disabled={!pdf || zoom >= 2} onClick={() => setZoom(value => value + 0.25)} className={iconButton}><Plus size={18} aria-hidden="true" /></button>
      <button type="button" aria-label="Fechar" onClick={onClose} className={iconButton}><X size={20} aria-hidden="true" /></button>
    </header>
    <div ref={deskRef} className="min-h-0 flex-1 overflow-auto p-3 lg:py-6">
      {error ? <div role="alert" className="mx-auto mt-[12vh] max-w-sm text-center"><p className="text-sm leading-6 text-slate-900">{error}</p><Button className="mt-4 max-lg:h-11" onClick={() => { setError(''); setPdf(null); setAttempt(value => value + 1); }}>Tentar de novo</Button></div>
        : pdf ? <div className="space-y-4">{Array.from({ length: pdf.numPages }, (_, index) => <Page key={index} pdf={pdf} number={index + 1} width={width} onError={failed} />)}</div>
          : <div role="status" className="deed-wait"><i aria-hidden="true" /><p>Montando as páginas como saem do Word. Leva alguns segundos.</p></div>}
    </div>
  </div>, document.body);
}

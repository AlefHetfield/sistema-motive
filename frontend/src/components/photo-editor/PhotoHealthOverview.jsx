import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ChevronRight, LoaderCircle, RefreshCw, ScanSearch } from 'lucide-react';
import Button from '../ui/Button';
import { fetchPhotoHealth, fetchPropertyDrivePhotos } from '../../services/api';
import { MIN_LISTING_PHOTOS, redoReasonsText } from '../../utils/photoEnhance';
import { checkPropertyPhotos } from '../../utils/propertyPhotoTools';

const SHOW_FIRST = 5;
const plural = (count, singular, pluralForm) => `${count} ${count === 1 ? singular : pluralForm}`;

// O que pesa em cada anúncio: fotos para refazer (e por quê) e anúncio com poucas fotos.
const rowNotes = row => [
  row.redo ? `${row.redo} de ${row.checked} para refazer${redoReasonsText(row.reasons) ? ` (${redoReasonsText(row.reasons)})` : ''}` : '',
  row.checked < MIN_LISTING_PHOTOS ? `só ${plural(row.checked, 'foto', 'fotos')}` : '',
].filter(Boolean).join(' · ');

// Saúde das fotos dos anúncios, no editor sem imóvel escolhido: os anúncios com fotos para refazer (os piores
// primeiro) e a verificação dos que ainda não foram vistos. A verificação roda neste navegador, um anúncio por vez.
export default function PhotoHealthOverview({ onOpen }) {
  const [state, setState] = useState({ status: 'loading', data: null });
  const [expanded, setExpanded] = useState(false);
  const [run, setRun] = useState(null); // { done, total, label } enquanto verifica
  const [skipped, setSkipped] = useState(() => new Set()); // pastas vazias ou fora do alcance, vistas nesta tela
  const runRef = useRef(null);

  const load = useCallback(async () => {
    setState(current => ({ status: current.data ? 'refreshing' : 'loading', data: current.data }));
    try {
      setState({ status: 'ready', data: await fetchPhotoHealth() });
    } catch {
      setState(current => ({ status: 'error', data: current.data }));
    }
  }, []);
  useEffect(() => {
    // Primeira carga da lista; as próximas vêm depois de cada verificação.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    return () => runRef.current?.abort();
  }, [load]);

  const data = state.data;
  const rows = (data?.properties || []).filter(row => row.redo || row.checked < MIN_LISTING_PHOTOS);
  const unchecked = (data?.unchecked || []).filter(item => !skipped.has(item.id));
  const shown = expanded ? rows : rows.slice(0, SHOW_FIRST);

  const checkAll = async () => {
    if (runRef.current) return;
    const controller = new AbortController();
    runRef.current = controller;
    const list = unchecked;
    const empty = new Set();
    for (const [index, item] of list.entries()) {
      if (controller.signal.aborted) break;
      setRun({ done: index, total: list.length, label: item.code || item.title });
      try {
        const { files = [] } = await fetchPropertyDrivePhotos(item.id);
        if (files.length) await checkPropertyPhotos({ propertyId: item.id, files, known: new Map(), signal: controller.signal, atOnce: 3 });
        else empty.add(item.id);
      } catch {
        empty.add(item.id);
      }
      // A lista vai se atualizando enquanto verifica.
      if (index % 5 === 4) load();
    }
    runRef.current = null;
    setRun(null);
    setSkipped(current => new Set([...current, ...empty]));
    load();
  };

  return <section className="space-y-3" aria-labelledby="photo-health-title">
    <div className="flex items-center justify-between gap-3">
      <h2 id="photo-health-title" className="text-sm font-bold text-gray-900">Fotos dos anúncios</h2>
      {data && !run && <button type="button" onClick={load} disabled={state.status === 'refreshing'} aria-label="Atualizar a lista" title="Atualizar a lista"
        className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-slate-100 hover:text-gray-700 disabled:opacity-50">
        <RefreshCw className={`h-4 w-4 ${state.status === 'refreshing' ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
      </button>}
    </div>
    {state.status === 'loading' && <p className="flex items-center gap-2 text-xs text-gray-500"><LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />Carregando a saúde das fotos…</p>}
    {state.status === 'error' && !data && <p className="text-xs text-gray-500">Não foi possível carregar agora. <button type="button" onClick={load} className="font-bold text-primary hover:underline">Tentar de novo</button></p>}
    {data && <>
      {rows.length > 0 ? <>
        <p className="text-xs leading-5 text-gray-500">{plural(rows.length, 'anúncio pede', 'anúncios pedem')} fotos novas. Os piores primeiro:</p>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {shown.map(row => <li key={row.id}>
            <button type="button" onClick={() => onOpen(row)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${row.redo ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}><Camera className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-gray-900">{[row.code, row.title].filter(Boolean).join(' · ')}</span>
                <span className="block text-xs leading-5 text-gray-500">{rowNotes(row)}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
            </button>
          </li>)}
        </ul>
        {rows.length > SHOW_FIRST && <button type="button" onClick={() => setExpanded(open => !open)} aria-expanded={expanded} className="text-xs font-bold text-primary hover:underline">
          {expanded ? 'Mostrar menos' : `Ver todos (${rows.length})`}
        </button>}
      </> : data.properties.length > 0 && <p className="text-xs leading-5 text-gray-500">Nenhum anúncio verificado pede fotos novas.</p>}

      {(unchecked.length > 0 || run) && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        {run ? <div aria-live="polite">
          <p className="flex items-center gap-2 text-sm font-semibold text-gray-700"><LoaderCircle className="h-4 w-4 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />Verificando {run.done + 1} de {run.total}<span className="truncate font-normal text-gray-500">· {run.label}</span></p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Verificação das fotos" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done}>
            <div className="h-full rounded-full bg-[#315B78] transition-[width]" style={{ width: `${(run.done / run.total) * 100}%` }} />
          </div>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => runRef.current?.abort()}>Parar</Button>
        </div> : <>
          <p className="text-xs leading-5 text-gray-600"><strong className="font-semibold text-gray-900">{plural(unchecked.length, 'anúncio ainda não verificado', 'anúncios ainda não verificados')}.</strong> A verificação olha as miniaturas das fotos do Drive, alguns segundos por anúncio, e pode ser parada quando quiser.</p>
          <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={checkAll}><ScanSearch className="h-4 w-4" aria-hidden="true" />Verificar agora</Button>
        </>}
      </div>}
      {skipped.size > 0 && !run && <p className="text-xs leading-5 text-gray-500">{plural(skipped.size, 'anúncio ficou', 'anúncios ficaram')} de fora: pasta do Drive vazia ou que o sistema não consegue abrir.</p>}
    </>}
  </section>;
}

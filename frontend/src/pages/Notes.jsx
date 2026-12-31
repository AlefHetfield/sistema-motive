import FancySelect from '../components/FancySelect';
import SearchInput from '../components/SearchInput';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckSquare, FileClock, LayoutGrid, LayoutList, LoaderCircle, Plus, SlidersHorizontal, StickyNote, Tag, Trash2, Pin, RotateCcw } from 'lucide-react';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../context/AuthContext';
import { notesApi, noteLabelsApi } from '../services/api';
import Band, { BandTabs, BandToggle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import useMobileLayout from '../hooks/useMobileLayout';
import NoteCard from '../components/notes/NoteCard';
import NoteEditor from '../components/notes/NoteEditor';
import NoteDialog from '../components/notes/NoteDialog';
import NoteLabelsDialog from '../components/notes/NoteLabelsDialog';
import NoteDraftsDialog from '../components/notes/NoteDraftsDialog';
import { noteColors } from '../components/notes/noteColors';
import { listNoteDrafts } from '../utils/noteDrafts';
import { mergeNoteSnapshot, reconcileNotePage } from '../utils/noteSnapshots';
import { useNoteSync } from '../context/NoteSyncContext';
import { projectNoteQueue } from '../utils/noteQueueProjection';
import '../components/notes/noteStyles.css';

const views = [
  { value: 'active', label: 'Notas' },
  { value: 'archived', label: 'Arquivadas' },
  { value: 'hidden', label: 'Ocultas' },
  { value: 'trash', label: 'Lixeira' },
];
const layouts = [{ value: 'grid', label: 'Grade', icon: LayoutGrid }, { value: 'list', label: 'Lista', icon: LayoutList }];

const colorOptions = [{ value: '', label: 'Todas as cores' }, ...noteColors.map(item => ({ value: item.id, label: item.label, icon: <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border border-slate-300" style={{ backgroundColor: item.value }} /> }))];

export default function Notes() {
  const { user } = useAuth();
  const mobile = useMobileLayout();
  const sync = useNoteSync();
  const syncEntries = sync?.entries;
  const notify = useToast();
  const [view, setView] = useState('active');
  const [scope, setScope] = useState('all');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [color, setColor] = useState('');
  const [labelId, setLabelId] = useState('');
  const [page, setPage] = useState(1);
  const [layout, setLayout] = useState(() => { try { return localStorage.getItem('motive-notes-layout') === 'list' ? 'list' : 'grid'; } catch { return 'grid'; } });
  const [data, setData] = useState(null);
  const [labels, setLabels] = useState([]);
  const [labelsError, setLabelsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState(null);
  const [labelsDialog, setLabelsDialog] = useState(false);
  const [draftsDialog, setDraftsDialog] = useState(false);
  const [drafts, setDrafts] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [pending, setPending] = useState(new Set());
  const [optimistic, setOptimistic] = useState(new Map());
  const [confirmation, setConfirmation] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const fetchSequence = useRef(0);
  const listRequest = useRef(null);
  const noteCache = useRef(new Map());
  const lastRefresh = useRef(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  const refreshDrafts = useCallback(() => setDrafts(user?.id ? listNoteDrafts(user.id) : []), [user?.id]);
  const loadLabels = useCallback(async () => { try { const result = await noteLabelsApi('', { expectedUserId: user?.id }); setLabels(result); setLabelsError(''); return result; } catch (err) { setLabelsError(err.message); return []; } }, [user?.id]);
  useEffect(() => { loadLabels(); }, [loadLabels]);
  useEffect(() => {
    refreshDrafts();
    const update = () => { if (!document.hidden) refreshDrafts(); };
    window.addEventListener('focus', update); document.addEventListener('visibilitychange', update);
    return () => { window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); };
  }, [refreshDrafts]);
  useEffect(() => { const term = query.trim(); if (term === search) return undefined; const timer = setTimeout(() => { setSearch(term); setPage(1); }, 250); return () => clearTimeout(timer); }, [query, search]);
  useEffect(() => {
    const controller = new AbortController();
    listRequest.current = controller;
    const sequence = ++fetchSequence.current;
    setLoading(true); setError('');
    const params = new URLSearchParams(Object.entries({ scope: view === 'trash' ? 'mine' : scope, view, q: search, color, labelId, page: String(page), pageSize: '40' }).filter(([, value]) => value !== ''));
    notesApi(`?${params}`, { signal: controller.signal, expectedUserId: user?.id }).then(result => {
      if (controller.signal.aborted || sequence !== fetchSequence.current) return;
      if (!result.notes.length && result.total > 0 && page > 1) { setPage(value => value - 1); return; }
      for (const note of result.notes) noteCache.current.set(note.id, mergeNoteSnapshot(noteCache.current.get(note.id), note));
      setData({ ...result, criteria: { scope, view, search, color, labelId } });
    }).catch(err => { if (!controller.signal.aborted && sequence === fetchSequence.current) setError(err.message); }).finally(() => {
      if (listRequest.current === controller) listRequest.current = null;
      if (!controller.signal.aborted && sequence === fetchSequence.current) setLoading(false);
    });
    return () => { controller.abort(); if (listRequest.current === controller) listRequest.current = null; };
  }, [scope, view, search, color, labelId, page, revision, user?.id]);
  useEffect(() => {
    const update = () => {
      if (document.hidden || editor || listRequest.current || Date.now() - lastRefresh.current < 1000) return;
      lastRefresh.current = Date.now(); refresh();
    };
    const timer = setInterval(update, 30000);
    window.addEventListener('focus', update); document.addEventListener('visibilitychange', update);
    return () => { clearInterval(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); };
  }, [refresh, editor]);
  const applyChange = useCallback((note, removed = false) => {
    const previous = noteCache.current.get(note.id);
    const next = removed ? null : mergeNoteSnapshot(previous, note);
    if (!removed && previous && JSON.stringify(previous) === JSON.stringify(next)) return;
    if (removed) noteCache.current.delete(note.id); else noteCache.current.set(note.id, next);
    // A list request started before this confirmed mutation must not resurrect
    // a removed card or replace its newer version. Reconcile that race once.
    if (listRequest.current) {
      listRequest.current.abort(); listRequest.current = null;
      fetchSequence.current++; setLoading(false); refresh();
    }
    setData(current => current ? reconcileNotePage(current, previous, next, current.criteria, user?.id) : current);
  }, [refresh, user?.id]);
  const saved = useCallback(note => applyChange(note), [applyChange]);
  useEffect(() => { for (const entry of syncEntries || []) if (entry.status === 'synced' && entry.remoteNote) saved(entry.remoteNote); }, [syncEntries, saved]);
  useEffect(() => {
    if (!data || loading || error || listRequest.current) return;
    const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
    if (page > lastPage) { setPage(lastPage); return; }
    const expected = Math.min(data.pageSize, Math.max(0, data.total - (data.page - 1) * data.pageSize));
    if (data.needsRefresh || data.notes.length < expected) refresh();
  }, [data, loading, error, page, refresh]);
  const chooseView = id => { setView(id); setPage(1); setLabelId(''); };
  const open = note => { setEditor({ note, key: note.id, kind: note.kind }); };
  const create = kind => { setPage(1); setEditor({ note: null, kind, key: crypto.randomUUID() }); };
  const closeEditor = (options = {}) => { setEditor(null); if (options.refresh) refresh(); refreshDrafts(); };
  const changeLayout = value => { setLayout(value); try { localStorage.setItem('motive-notes-layout', value); } catch { /* Preference can remain in memory. */ } };
  const markPending = (id, value) => setPending(current => { const next = new Set(current); if (value) next.add(id); else next.delete(id); return next; });
  const showOptimistic = (note, changes) => setOptimistic(current => new Map(current).set(note.id, { note, changes }));
  const clearOptimistic = id => setOptimistic(current => { const next = new Map(current); next.delete(id); return next; });
  const changeState = async (note, changes) => {
    markPending(note.id, true);
    showOptimistic(note, changes);
    try { saved(await notesApi(`/${note.id}/state`, { method: 'PATCH', expectedUserId: user?.id, body: { version: note.state.version, ...changes } })); }
    catch (err) { notify.error(err.status === 409 ? 'Esta nota mudou em outra aba. Atualizamos a lista; tente novamente.' : err.message); refresh(); }
    finally { clearOptimistic(note.id); markPending(note.id, false); }
  };
  const restore = async note => {
    markPending(note.id, true);
    try { saved(await notesApi(`/${note.id}/restore`, { method: 'POST', expectedUserId: user?.id, body: { version: note.version } })); notify.success('Nota restaurada.'); return true; }
    catch (err) { notify.error(err.message); refresh(); return false; }
    finally { markPending(note.id, false); }
  };
  const requestConfirmation = (note, permanent) => new Promise(resolve => { setConfirmError(''); setConfirmation({ note, permanent, resolve }); });
  const cancelConfirmation = () => { if (confirmBusy) return; confirmation?.resolve(false); setConfirmation(null); };
  const confirmAction = async () => {
    const { note, permanent, resolve } = confirmation;
    setConfirmBusy(permanent); setConfirmError(''); markPending(note.id, true);
    if (!permanent) {
      showOptimistic(note, { trash: true }); setConfirmation(null); resolve(true);
    }
    try {
      const moved = await notesApi(`/${note.id}${permanent ? '' : '/trash'}`, { method: permanent ? 'DELETE' : 'POST', expectedUserId: user?.id, body: { version: note.version } });
      applyChange(permanent ? note : moved, permanent);
      if (permanent) { setConfirmation(null); resolve(true); }
      if (permanent) notify.success('Nota excluída definitivamente.');
      else notify.info('Nota movida para a lixeira.', { action: { label: 'Desfazer', onClick: () => restore(moved) }, duration: 8000 });
    } catch (err) {
      if (permanent) setConfirmError(err.status === 409 ? 'A nota foi alterada. Cancele e abra a versão atual antes de tentar novamente.' : err.message);
      else notify.error(`Não foi possível confirmar a exclusão. Estamos atualizando a lista. ${err.message}`);
      refresh();
    }
    finally { clearOptimistic(note.id); if (permanent) setConfirmBusy(false); markPending(note.id, false); }
  };
  const localPending = (syncEntries || []).filter(entry => entry.status !== 'synced');
  const displayed = projectNoteQueue(data, syncEntries || [], optimistic, { scope, view, search, color, labelId }, user);
  const pageSize = displayed.pageSize || 40;
  const pages = Math.max(1, Math.ceil(displayed.total / pageSize));
  const notes = displayed.notes;
  const pinned = view === 'active' ? notes.filter(note => note.state?.isPinned) : [];
  const other = view === 'active' ? notes.filter(note => !note.state?.isPinned) : notes;
  const filterActive = Boolean(query || color || labelId || scope !== 'all');
  const viewName = views.find(item => item.value === view)?.label;
  const renderCards = items => <div className={layout === 'grid' ? 'note-grid' : 'note-list'}>{items.map(note => <NoteCard key={note.id} note={note} layout={layout} onOpen={open} onState={changeState} onTrash={item => requestConfirmation(item, false)} onRestore={restore} onDelete={item => requestConfirmation(item, true)} busy={pending.has(note.id) || Boolean(note._queueId)} />)}</div>;
  const chosenScope = view === 'trash' ? 'mine' : scope;
  return <div className="min-w-0">
    <Band
      tabs={<BandTabs label="Visualizações de notas" tabs={views} value={view} onChange={chooseView} />}
      actions={<>
        {!mobile && <BandToggle label="Layout das notas" options={layouts} value={layout} onChange={changeLayout} />}
        <Button variant="band" className="h-11 w-11 !px-0 lg:h-10 lg:w-auto lg:!px-4" onClick={() => create('TEXT')}><Plus className="h-5 w-5 lg:h-4 lg:w-4" /><span className="sr-only lg:not-sr-only">Nova nota</span></Button>
      </>}
    />
    <div className="notes-workspace mx-auto max-w-[1600px] space-y-4 px-3 pb-6 pt-3 lg:px-7 lg:pb-7 lg:pt-4 compact:px-4 compact:pt-3">
        {drafts.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 p-3"><FileClock size={18} className="shrink-0 text-amber-700" /><p className="min-w-40 flex-1 text-sm text-amber-800">{drafts.length === 1 ? 'Há um rascunho local pendente.' : `Há ${drafts.length} rascunhos locais pendentes.`}</p><button className="note-button" onClick={() => { refreshDrafts(); setDraftsDialog(true); }}>Recuperar rascunhos</button></div>}
        <div className="flex items-center gap-2"><SearchInput className="flex-1" label="Buscar em títulos, texto e itens" placeholder="Buscar notas…" value={query} onChange={setQuery} onClear={() => { setQuery(''); setSearch(''); setPage(1); }} onSubmit={() => { setSearch(query.trim()); setPage(1); }} /><button className="note-icon note-filter-control" onClick={() => setShowFilters(!showFilters)} aria-label="Mostrar filtros de notas" title="Filtros" aria-expanded={showFilters} aria-pressed={showFilters}><SlidersHorizontal size={18} /></button>{mobile && layouts.filter(item => item.value !== layout).map(item => { const Icon = item.icon; return <button key={item.value} className="note-icon note-filter-control" onClick={() => changeLayout(item.value)} aria-label={`Ver em ${item.label.toLocaleLowerCase('pt-BR')}`} title={item.label}><Icon size={18} /></button>; })}</div>
        {showFilters && <div className="flex flex-wrap items-end gap-4 rounded-xl bg-white p-4"><div className="min-w-44 flex-1 text-[13px] font-medium text-slate-600"><label htmlFor="note-filter-color" className="mb-1.5 block">Cor</label><FancySelect id="note-filter-color" ariaLabel="Cor" value={color} onChange={value => { setColor(value); setPage(1); }} options={colorOptions} /></div><div className="min-w-44 flex-1 text-[13px] font-medium text-slate-600"><label htmlFor="note-filter-label" className="mb-1.5 block">Marcador</label><FancySelect id="note-filter-label" ariaLabel="Marcador" value={String(labelId)} onChange={value => { setLabelId(value); setPage(1); }} options={[{ value: '', label: 'Todos os marcadores' }, ...labels.map(label => ({ value: String(label.id), label: label.name }))]} /></div><button className="note-button !min-h-11" onClick={() => { setColor(''); setLabelId(''); setQuery(''); setSearch(''); setScope('all'); setPage(1); }}>Limpar filtros</button></div>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex gap-1" role="group" aria-label="Origem das notas">{[['all', 'Todas'], ['mine', 'Minhas'], ['shared', 'Compartilhadas']].map(([id, name]) => <button key={id} disabled={view === 'trash' && id !== 'mine'} className={`rounded-lg px-3 text-sm transition-colors ${chosenScope === id ? 'bg-primary/10 font-semibold text-primary' : 'font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40'}`} aria-pressed={chosenScope === id} onClick={() => { setScope(id); setPage(1); }}>{name}</button>)}</div>
          <div role="group" aria-label="Seus marcadores" className="no-scrollbar order-last flex w-full min-w-0 items-center gap-1.5 overflow-x-auto lg:order-none lg:w-auto lg:flex-1 lg:flex-wrap">
            {labels.map(label => { const selected = String(labelId) === String(label.id); return <button key={label.id} className={`inline-flex max-w-56 shrink-0 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors ${selected ? 'border-primary bg-primary/10 text-primary' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`} onClick={() => { setLabelId(selected ? '' : String(label.id)); setPage(1); }} aria-pressed={selected}><Tag size={14} className="shrink-0" /><span className="truncate">{label.name}</span></button>; })}
            <button className="inline-flex shrink-0 items-center gap-2 rounded-lg px-2 text-[13px] font-semibold text-primary hover:underline" onClick={() => setLabelsDialog(true)}>{!labels.length && <Tag size={14} />}Gerenciar marcadores</button>
            {labelsError && <button className="shrink-0 px-2 text-left text-[13px] text-red-600 underline" onClick={loadLabels}>Falha ao carregar marcadores. Tentar novamente.</button>}
          </div>
          <p className="ml-auto flex items-center gap-2 text-sm text-slate-600">{loading && <LoaderCircle size={14} className="animate-spin" />}{(data || localPending.length) ? `${displayed.total} ${displayed.total === 1 ? 'nota' : 'notas'}` : 'Carregando…'}</p>
        </div>
        {view === 'active' && !search && <div className="flex items-center gap-2 rounded-xl bg-white p-2"><button className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 text-left text-sm text-slate-600 hover:text-slate-900" onClick={() => create('TEXT')}><Plus size={20} className="shrink-0 text-primary" /><span className="truncate">Criar uma nota…</span></button><button className="note-button note-create-list shrink-0" onClick={() => create('CHECKLIST')}><CheckSquare size={17} /><span className="hidden sm:inline">Nova lista</span><span className="sm:hidden">Lista</span></button></div>}
        {view === 'trash' && <p className="max-w-[80ch] text-sm leading-6 text-slate-600">A lixeira contém apenas notas criadas por você. Restaurar recupera o acesso dos participantes; a exclusão definitiva é manual.</p>}
        {view === 'hidden' && <p className="max-w-[80ch] text-sm leading-6 text-slate-600">Notas compartilhadas que você ocultou. Mostre novamente quando precisar delas.</p>}
        {view === 'archived' && <p className="max-w-[80ch] text-sm leading-6 text-slate-600">Suas notas arquivadas continuam disponíveis para os outros participantes.</p>}
        {error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-red-50 p-4 text-red-700"><p className="text-sm flex-1">{error}</p><button className="note-button" onClick={refresh}><RotateCcw size={15} />Tentar novamente</button></div>}
        {loading && !data && !localPending.length ? <div className="note-grid" aria-label="Carregando notas">{[1, 2, 3].map(id => <div key={id} className="h-48 animate-pulse rounded-xl bg-white p-5"><div className="bg-slate-100 rounded h-4 w-2/3" /><div className="bg-slate-100 rounded h-3 mt-5" /><div className="bg-slate-100 rounded h-3 mt-3 w-4/5" /></div>)}</div> : (!error || data || localPending.length > 0) && <>
          {pinned.length > 0 && <section aria-labelledby="notes-pinned-title" className="pb-3"><h2 id="notes-pinned-title" className="mb-3 flex items-center gap-2 font-wide text-base font-semibold text-slate-900"><Pin size={16} className="text-primary" />Fixadas</h2>{renderCards(pinned)}</section>}
          {other.length > 0 && <section aria-label={pinned.length ? 'Outras notas' : viewName}>{pinned.length > 0 && <h2 className="mb-3 font-wide text-base font-semibold text-slate-900">Outras notas</h2>}{renderCards(other)}</section>}
          {!notes.length && <div className="rounded-xl bg-white px-5 py-14 text-center"><StickyNote size={30} strokeWidth={1.6} className="mx-auto text-primary" aria-hidden="true" /><h2 className="mt-4 text-base font-semibold text-slate-900">{filterActive ? 'Nenhuma nota por aqui' : view === 'active' ? 'Dê espaço à sua primeira ideia' : view === 'trash' ? 'Sua lixeira está vazia' : view === 'hidden' ? 'Nenhuma nota oculta' : 'Nenhuma nota arquivada'}</h2><p className="mt-2 text-sm text-slate-600">{filterActive ? 'Experimente outra busca ou ajuste os filtros.' : view === 'active' ? 'Uma inspiração, um lembrete ou uma lista. Comece por aqui.' : 'As notas desta visualização aparecerão aqui.'}</p>{view === 'active' && !filterActive && <button className="note-button note-button-primary mt-5" onClick={() => create('TEXT')}><Plus size={16} />Criar minha primeira nota</button>}</div>}
        </>}
        {pages > 1 && <nav aria-label="Páginas de notas" className="flex items-center justify-center gap-4 pt-3"><button className="note-icon note-filter-control" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)} aria-label="Página anterior"><ArrowLeft size={18} /></button><span className="text-sm text-slate-600">{page} de {pages}</span><button className="note-icon note-filter-control" disabled={loading || page >= pages} onClick={() => setPage(value => value + 1)} aria-label="Próxima página"><ArrowRight size={18} /></button></nav>}
    </div>
    {editor && <NoteEditor key={editor.key} initialNote={editor.note} kind={editor.kind} userId={user?.id} labels={labels} onSaved={saved} onClose={closeEditor} onTrash={note => requestConfirmation(note, false)} onRestore={restore} onDelete={note => requestConfirmation(note, true)} />}
    {draftsDialog && <NoteDraftsDialog drafts={drafts} onChanged={refreshDrafts} onClose={() => setDraftsDialog(false)} />}
    {labelsDialog && <NoteLabelsDialog labels={labels} onChanged={async () => { const current = await loadLabels(); if (labelId && !current.some(label => String(label.id) === String(labelId))) setLabelId(''); refresh(); }} onClose={() => setLabelsDialog(false)} />}
    {confirmation && <NoteDialog compact titleId="note-delete-title" onClose={cancelConfirmation}><div className="p-6"><h2 id="note-delete-title" className="flex items-start gap-2.5 font-wide text-lg font-semibold leading-snug"><Trash2 size={20} className="mt-0.5 shrink-0 text-red-600" />{confirmation.permanent ? 'Excluir esta nota definitivamente?' : 'Mover esta nota para a lixeira?'}</h2><p className="mt-2 text-sm leading-6 text-slate-500">{confirmation.permanent ? 'A nota será excluída para todos os participantes. Esta ação não pode ser desfeita.' : 'Todos os participantes perderão o acesso enquanto a nota estiver na lixeira. Você poderá restaurá-la depois.'}</p>{confirmError && <p className="mt-3 text-sm text-red-600" role="alert">{confirmError}</p>}<div className="mt-6 flex flex-wrap justify-end gap-2"><button className="note-button" disabled={confirmBusy} onClick={cancelConfirmation}>Cancelar</button><button className="note-button !bg-red-600 !border-red-600 !text-white" disabled={confirmBusy} onClick={confirmAction}>{confirmBusy ? 'Aguarde…' : confirmation.permanent ? 'Excluir definitivamente' : 'Mover para a lixeira'}</button></div></div></NoteDialog>}
  </div>;
}

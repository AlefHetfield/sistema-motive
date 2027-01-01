import { useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, LoaderCircle, Redo2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { quietButton } from '../components/pdf-editor/classes';
import Desk from '../components/pdf-editor/Desk';
import { OutputBar, PickedBar } from '../components/pdf-editor/DeskBars';
import EmptyDesk from '../components/pdf-editor/EmptyDesk';
import PageView from '../components/pdf-editor/PageView';
import PasswordDialog from '../components/pdf-editor/PasswordDialog';
import Band, { BandTitle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import usePdfDesk from '../hooks/usePdfDesk';
import usePdfExport, { savePdfs } from '../hooks/usePdfExport';
import { allPages, cutBefore, fileNames, formatSize, joinAll, joinUp, movePages, removePages, renameFile, roughSize, splitBySource, turnPages } from '../utils/pdfDesk';
import '../components/pdf-editor/pdf.css';

const ACCEPT = '.pdf,application/pdf,image/jpeg,image/png,image/webp,image/*';
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const writing = element => element?.closest?.('input, textarea, select, [contenteditable="true"]');
const hasFiles = event => event.dataTransfer?.types?.includes('Files');

/** No celular, o que acabou de sair já pode ir para o WhatsApp ou o e-mail. */
function shareAction(results) {
  const files = results.map(({ name, bytes }) => new File([bytes], name, { type: 'application/pdf' }));
  if (!window.matchMedia?.('(pointer: coarse)').matches || !navigator.canShare?.({ files })) return undefined;
  return { label: 'Compartilhar', onClick: () => navigator.share({ files }).catch(() => {}) };
}

/** Editor de PDF: uma mesa com as folhas. Cada fileira é um arquivo que vai sair; cortar separa e juntar desfaz o corte. */
export default function PdfEditor() {
  const { user } = useAuth();
  const { files, sources, change, undo, redo, canUndo, canRedo, add, reading, question } = usePdfDesk(user?.id);
  const [picked, setPicked] = useState(() => new Set());
  const [openId, setOpenId] = useState(null);
  const [limit, setLimit] = useState(0);
  const [saved, setSaved] = useState(null);
  const [over, setOver] = useState(false);
  const exporter = usePdfExport(sources, limit);
  const inputRef = useRef(null);
  const addTo = useRef(undefined);
  const anchor = useRef(null);

  const names = useMemo(() => fileNames(files, sources), [files, sources]);
  const pages = useMemo(() => allPages(files), [files]);
  // Desfazer pode levar embora uma folha marcada.
  const marked = useMemo(() => new Set(pages.filter(page => picked.has(page.id)).map(page => page.id)), [pages, picked]);
  const empty = pages.length === 0;
  const documents = new Set(pages.map(page => page.source)).size;

  const open = openId && pages.findIndex(page => page.id === openId);
  const openPage = pages[open];
  const openFile = openPage && files.findIndex(file => file.pages.includes(openPage));

  const bring = async (list, fileId) => {
    if (!list.length) return;
    const { failures } = await add(list, fileId);
    if (failures.length === 1) toast.error(`${failures[0].name} não entrou.`, { description: failures[0].message, duration: 8000 });
    else if (failures.length) toast.error(`${failures.length} arquivos não entraram.`, { description: failures.map(({ name, message }) => `${name}: ${message}`).join(' '), duration: 12000 });
  };
  const choose = fileId => { addTo.current = fileId; inputRef.current.click(); };
  // Uma mudança com aviso e volta, mesmo que outras venham depois dela.
  const step = (next, message) => {
    const before = files;
    change(next);
    toast(message, { id: 'pdf-step', duration: 6000, action: { label: 'Desfazer', onClick: () => change(() => before) } });
  };
  const actions = {
    add: choose,
    // No celular os avisos cobririam o botão de fechar.
    open: id => { toast.dismiss(); setOpenId(id); },
    pick: (id, range) => {
      const from = pages.findIndex(page => page.id === anchor.current), to = pages.findIndex(page => page.id === id);
      const next = new Set(marked);
      if (range && from >= 0) pages.slice(Math.min(from, to), Math.max(from, to) + 1).forEach(page => next.add(page.id));
      else if (next.has(id)) next.delete(id); else next.add(id);
      anchor.current = id;
      setPicked(next);
    },
    turn: (ids, quarters) => change(current => turnPages(current, ids, quarters)),
    move: (ids, target) => change(current => movePages(current, ids, target)),
    shift: (id, side) => {
      const file = files.find(item => item.pages.some(page => page.id === id)), at = file.pages.findIndex(page => page.id === id);
      if (!file.pages[at + side]) return;
      const next = file.pages[side < 0 ? at - 1 : at + 2];
      change(current => movePages(current, [id], next ? { before: next.id } : { fileId: file.id }));
      requestAnimationFrame(() => document.querySelector(`[data-page="${id}"] .pdf-open`)?.focus());
    },
    rename: (fileId, name) => change(current => renameFile(current, fileId, name)),
    cut: id => step(current => cutBefore(current, id), 'Separado em dois arquivos.'),
    join: fileId => step(current => joinUp(current, fileId), 'Arquivos juntos.'),
    remove: ids => {
      if (ids.includes(openId)) setOpenId((pages[open + 1] || pages[open - 1])?.id || null);
      step(current => removePages(current, ids), ids.length === 1 ? 'Página tirada.' : `${ids.length} páginas tiradas.`);
    },
    download: fileId => download(fileId),
  };
  const download = async fileId => {
    const list = files.map((file, index) => ({ id: file.id, name: names[index], pages: file.pages })).filter(file => !fileId || file.id === fileId);
    let results;
    try { results = await exporter.run(list); } catch { toast.error('O PDF não foi gerado.', { description: 'Tente de novo. Se continuar, tire a última página que entrou.' }); return; }
    const sum = key => results.reduce((total, result) => total + result[key], 0);
    const finish = () => {
      const name = savePdfs(results);
      if (list.length === files.length) setSaved(files);
      const notes = [sum('reduced') && `${plural(sum('reduced'), 'página perdeu', 'páginas perderam')} um pouco de nitidez para caber.`, sum('asImage') && `${plural(sum('asImage'), 'página protegida saiu', 'páginas protegidas saíram')} como imagem.`].filter(Boolean);
      toast.success(`${name} baixado, com ${formatSize(results.reduce((total, result) => total + result.bytes.length, 0))}.`, { id: 'pdf-saved', description: notes.join(' ') || undefined, duration: 8000, action: shareAction(results) });
    };
    const heavy = results.filter(result => !result.fits);
    if (!heavy.length) { finish(); return; }
    toast.warning(`${heavy[0].name} ficou com ${formatSize(heavy[0].bytes.length)}, mesmo no menor ajuste.`, { id: 'pdf-saved', description: 'Separe em mais arquivos ou escolha um tamanho maior.', duration: 20000, action: { label: 'Baixar assim mesmo', onClick: finish } });
  };
  const clearPicked = () => setPicked(new Set());

  const keys = useRef(null);
  useEffect(() => {
    keys.current = event => {
      if (document.querySelector('[role="dialog"], [role="alertdialog"]') || writing(event.target)) return;
      const command = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
      if (command && key === 'z') { event.preventDefault(); (event.shiftKey ? redo : undo)(); }
      else if (command && key === 'y') { event.preventDefault(); redo(); }
      else if (command && key === 'a' && !empty) { event.preventDefault(); setPicked(new Set(pages.map(page => page.id))); }
      else if (key === 'escape') clearPicked();
      else if (key === 'delete' && marked.size) { actions.remove([...marked]); clearPicked(); }
    };
  });
  useEffect(() => {
    const press = event => keys.current(event);
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
  const paste = useRef(null);
  useEffect(() => { paste.current = bring; });
  useEffect(() => {
    const take = event => { const list = [...(event.clipboardData?.files || [])]; if (list.length && !writing(event.target)) { event.preventDefault(); paste.current(list); } };
    window.addEventListener('paste', take);
    return () => window.removeEventListener('paste', take);
  }, []);
  // Fechar a aba com folhas que ainda não foram baixadas pede confirmação.
  const unsaved = !empty && files !== saved;
  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const busy = Boolean(exporter.progress);
  return <div className={`flex min-h-full flex-col ${over ? 'pdf-drop' : ''}`} onDragOver={event => { if (hasFiles(event)) { event.preventDefault(); setOver(true); } }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(false); }}
    onDrop={event => { if (!hasFiles(event)) return; event.preventDefault(); setOver(false); bring([...event.dataTransfer.files], event.target.closest('[data-file]')?.dataset.file); }}>
    <Band tabs={<BandTitle title="Editor de PDF" description="Junte, vire e separe páginas de PDFs e fotos" />} actions={<div className="flex items-center gap-1 max-lg:w-full">
      <Button variant="bandGhost" size="icon" className="max-lg:h-11 max-lg:w-11" disabled={!canUndo || busy} aria-label="Desfazer" title="Desfazer (Ctrl+Z)" onClick={undo}><Undo2 size={19} aria-hidden="true" /></Button>
      <Button variant="bandGhost" size="icon" className="mr-2 max-lg:mr-auto max-lg:h-11 max-lg:w-11" disabled={!canRedo || busy} aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)" onClick={redo}><Redo2 size={19} aria-hidden="true" /></Button>
      <Button variant="band" className="max-lg:h-11" disabled={busy} loading={Boolean(reading)} loadingLabel="Abrindo…" onClick={() => choose()}><FilePlus2 size={18} aria-hidden="true" />Adicionar</Button>
    </div>} />
    <input ref={inputRef} type="file" accept={ACCEPT} multiple className="sr-only" tabIndex={-1} aria-label="Escolher PDFs e fotos" onChange={event => { const list = [...event.target.files]; event.target.value = ''; bring(list, addTo.current); }} />
    <div className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-10 pt-4 lg:px-7 lg:pt-5 compact:px-4">
      {reading && <p role="status" className="mb-3 flex items-center gap-2 text-sm leading-6 text-slate-700"><LoaderCircle size={17} aria-hidden="true" className="shrink-0 text-primary motion-safe:animate-spin" /><span className="min-w-0 truncate">Abrindo {reading.name}{reading.total > 1 && `, ${reading.number} de ${reading.total}`}</span></p>}
      {empty ? <EmptyDesk reading={reading} onAdd={() => choose()} /> : <>
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="mr-auto text-sm leading-6 text-slate-600"><span className="max-lg:hidden">Arraste</span><span className="lg:hidden">Segure e arraste</span> para mudar a ordem. Corte entre duas páginas para separar.</p>
          <div className="-mx-2.5 flex flex-wrap items-center gap-x-1">
          {documents > 1 && files.length !== documents && <button type="button" disabled={busy} className={quietButton} onClick={() => step(splitBySource, 'Um arquivo para cada documento.')}>Um arquivo por documento</button>}
          {files.length > 1 && <button type="button" disabled={busy} className={quietButton} onClick={() => step(joinAll, 'Tudo em um arquivo só.')}>Juntar tudo</button>}
          <button type="button" disabled={busy} className={quietButton} onClick={() => { clearPicked(); step(() => [], 'Mesa limpa.'); }}>Limpar a mesa</button></div>
        </div>
        <Desk files={files} names={names} sources={sources} picked={marked} busy={busy} actions={actions} />
      </>}
    </div>
    {marked.size > 0 && !busy
      ? <PickedBar count={marked.size} total={pages.length} onAll={() => setPicked(new Set(pages.map(page => page.id)))} onClear={clearPicked} onTurn={() => actions.turn([...marked], 1)}
        onSplit={() => { step(current => movePages(current, [...marked]), 'Páginas em outro arquivo.'); clearPicked(); }} onRemove={() => { actions.remove([...marked]); clearPicked(); }} />
      : !empty && <OutputBar summary={`${plural(pages.length, 'página', 'páginas')} em ${plural(files.length, 'arquivo', 'arquivos')}, cerca de ${formatSize(roughSize(pages, sources))}`} label={files.length > 1 ? `Baixar ${files.length} arquivos` : 'Baixar PDF'} limit={limit} onLimit={setLimit} progress={exporter.progress} onDownload={() => download()} />}

    {openPage && <PageView page={openPage} number={files[openFile].pages.indexOf(openPage) + 1} total={files[openFile].pages.length} fileName={names[openFile]} source={sources[openPage.source]} actions={actions} onClose={() => setOpenId(null)}
      onStep={{ back: pages[open - 1] && (() => setOpenId(pages[open - 1].id)), next: pages[open + 1] && (() => setOpenId(pages[open + 1].id)) }} />}
    {question && <PasswordDialog key={`${question.name}-${question.wrong}`} {...question} />}
  </div>;
}

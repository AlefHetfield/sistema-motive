import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDownWideNarrow, ChevronLeft, ChevronRight, FolderOpen, ImagePlus, Images, Redo2, RotateCcw, Tag, Undo2 } from 'lucide-react';
import useMobileLayout from '../../hooks/useMobileLayout';
import usePhotoExport, { canShareFiles } from '../../hooks/usePhotoExport';
import usePhotoOutput from '../../hooks/usePhotoOutput';
import usePhotoSession from '../../hooks/usePhotoSession';
import usePhotoThumbs from '../../hooks/usePhotoThumbs';
import { useToast } from '../../hooks/useToast';
import useWatermarkSettings, { WATERMARK_LOGO_URL } from '../../hooks/useWatermarkSettings';
import { deskFilters, missingRooms, rangeBetween, roomCounts, similarPhotos, sortByRoom } from '../../utils/photoDesk';
import { savedSettings } from '../../utils/photoEditSaver';
import { handPhotoToCover } from '../../utils/photoEditStore';
import { EXPORT_PRESETS, copySettings } from '../../utils/photoEnhance';
import { hidePhoto, movePhoto, showPhoto } from '../../utils/photoSelection';
import { photoSourceNames, photoSourceNotice } from '../../utils/photoSource';
import { PHOTO_STYLES, applyStyle } from '../../utils/photoStyles';
import { PRESET_KEY, preferredPresetId } from '../../utils/propertyPhotoTools';
import { watermarkJob } from '../../utils/watermark';
import ConfirmModal from '../ConfirmModal';
import Band from '../ui/Band';
import Button from '../ui/Button';
import { EmptyState } from '../ui/FeedbackState';
import { OutputBar, SelectionBar } from './DeskBars';
import LightTable from './LightTable';
import OpenPhoto from './OpenPhoto';
import SharePhotosDialog from './SharePhotosDialog';
import { bandButton, chipClass, quietButton } from './classes';

const NONE = new Set();
const savedAt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const isEdited = photo => Boolean(photo.analysis && photo.settings && savedSettings(photo));
const TYPING = 'input:not([type="range"]):not([type="checkbox"]), textarea, select, [contenteditable="true"], [role="dialog"]';
const ARROW_USERS = 'input, textarea, select, [contenteditable="true"], [role="slider"], [role="radiogroup"], [role="tablist"], [role="group"][tabindex], .photo-areas, [role="dialog"]';

/** A mesa de luz de um imóvel (ou das fotos avulsas) e, com `foto` no endereço, uma delas aberta. */
export default function PhotoDesk({ start }) {
  const navigate = useNavigate();
  const notify = useToast();
  const mobile = useMobileLayout();
  const fileRef = useRef(null);
  const anchor = useRef(''); // última foto marcada, para o Shift
  const [params, setParams] = useSearchParams();
  const session = usePhotoSession(start);
  const { property, source, photos, photosRef, arrange, changeMany, undo, redo } = session;
  const [output, setOutput] = usePhotoOutput();
  const original = output === 'original';
  const [presetId, setPresetId] = useState(preferredPresetId);
  useEffect(() => { try { window.localStorage.setItem(PRESET_KEY, presetId); } catch { /* o tamanho só não fica lembrado */ } }, [presetId]);
  const preset = EXPORT_PRESETS.find(item => item.id === presetId) || EXPORT_PRESETS[0];
  const [watermark, setWatermark] = useWatermarkSettings();
  const stamp = watermarkJob(watermark, WATERMARK_LOGO_URL);
  const thumbs = usePhotoThumbs(session, original);
  const exporter = usePhotoExport({ session, original, preset, stamp });
  const { progress, busy, share } = exporter;
  const [revealed, setRevealed] = useState(false);
  const finishReveal = useCallback(() => setRevealed(true), []);
  const [picked, setPicked] = useState(NONE);
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState('light');
  const [toolId, setToolId] = useState('heal');
  const [compare, setCompare] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [over, setOver] = useState(false);

  // ===== O que está na mesa =====
  const listed = useMemo(() => photos.filter(photo => !photo.hidden), [photos]);
  const hidden = useMemo(() => photos.filter(photo => photo.hidden), [photos]);
  const numbers = useMemo(() => new Map(listed.map((photo, index) => [photo.key, index + 1])), [listed]);
  const numberOf = useCallback(key => numbers.get(key) || 0, [numbers]);
  const similar = useMemo(() => similarPhotos(listed, Object.fromEntries(Object.entries(thumbs).map(([key, thumb]) => [key, thumb.signature]))), [listed, thumbs]);
  const twinOf = useCallback(key => { const first = similar.get(key); return first && first !== key ? numbers.get(first) : 0; }, [similar, numbers]);
  const rooms = useMemo(() => roomCounts(photos), [photos]);
  const missing = useMemo(() => (property ? missingRooms(property, photos) : []), [property, photos]);
  const filters = useMemo(() => [...deskFilters(photos, { similar, edited: isEdited }),
    ...rooms.map(({ room }) => ({ id: `room:${room}`, label: room, room: true, keys: new Set(listed.filter(photo => photo.room === room).map(photo => photo.key)) }))], [photos, listed, rooms, similar]);
  const active = filters.find(item => item.id === filter);
  const shown = active ? listed.filter(photo => active.keys.has(photo.key)) : listed;
  const exportable = listed.filter(photo => photo.status !== 'error');
  const pickedPhotos = photos.filter(photo => picked.has(photo.key));
  const guesses = photos.filter(photo => !photo.room && photo.guess);

  // ===== Endereço: a foto aberta =====
  const wanted = params.get('foto') || '';
  const open = wanted ? photos.find(photo => photo.driveId === wanted || photo.key === wanted) : null;
  const openKey = open?.key || '';
  const showPhotoAt = useCallback((key, { replace = false } = {}) => {
    const photo = photosRef.current.find(item => item.key === key);
    setParams(current => {
      const next = new URLSearchParams(current);
      if (photo) next.set('foto', photo.driveId || photo.key); else next.delete('foto');
      return next;
    }, { replace });
  }, [photosRef, setParams]);
  const openPhoto = useCallback(key => { setRevealed(true); setPicked(NONE); showPhotoAt(key); }, [showPhotoAt]);
  const backToTable = () => showPhotoAt('', { replace: true });
  const openIndex = photos.findIndex(photo => photo.key === openKey);

  // ===== Marcar e mudar =====
  const pick = useCallback((key, range) => {
    const keys = range && anchor.current ? rangeBetween(photosRef.current, anchor.current, key) : [key];
    setPicked(current => {
      const next = new Set(current);
      if (range && anchor.current) keys.forEach(item => next.add(item));
      else if (!next.delete(key)) next.add(key);
      return next;
    });
    anchor.current = key;
  }, [photosRef]);
  const clearPicked = () => setPicked(NONE);
  const toast = (message, undoAction, description = '') => notify.success(message, { id: 'mesa', ...(description ? { description } : {}), duration: 8000, action: undoAction ? { label: 'Desfazer', onClick: undoAction } : undefined });
  const move = useCallback((key, target) => arrange(list => movePhoto(list, key, target)), [arrange]);
  const setRoom = (keys, room) => {
    const wantedKeys = new Set(keys);
    return arrange(list => list.map(photo => (wantedKeys.has(photo.key) && photo.room !== room ? { ...photo, room } : photo)));
  };
  const roomPicked = room => {
    const count = picked.size;
    const back = setRoom(picked, room);
    clearPicked();
    toast(room ? `${plural(count, 'foto marcada', 'fotos marcadas')} como ${room}.` : `${plural(count, 'foto ficou', 'fotos ficaram')} sem cômodo.`, back);
  };
  const stylePicked = id => {
    const { count, undo: back } = changeMany(picked, (settings, analysis) => applyStyle(settings, analysis, id));
    clearPicked();
    toast(`Estilo ${PHOTO_STYLES.find(style => style.id === id).label} em ${plural(count, 'foto', 'fotos')}.`, back, 'O corte, o giro e os retoques de cada uma continuam.');
  };
  const allHidden = pickedPhotos.length > 0 && pickedPhotos.every(photo => photo.hidden);
  const hidePicked = () => {
    // Cada foto que sai entra no começo das de fora: de trás para a frente, elas ficam na ordem em que estavam.
    const back = arrange(list => (allHidden ? pickedPhotos.reduce((next, photo) => showPhoto(next, photo.key), list) : pickedPhotos.reduceRight((next, photo) => hidePhoto(next, photo.key), list)));
    const count = pickedPhotos.length;
    clearPicked();
    toast(allHidden ? `${plural(count, 'foto voltou', 'fotos voltaram')} ao anúncio.` : `${plural(count, 'foto fora', 'fotos fora')} do anúncio.`, back, allHidden ? '' : `${count === 1 ? 'Ela continua' : 'Elas continuam'} embaixo da mesa e na pasta.`);
  };
  const leadPicked = () => {
    const [photo] = pickedPhotos;
    const back = arrange(list => movePhoto(list, photo.key, list[0].key));
    clearPicked();
    toast('Esta é a capa do anúncio agora.', back);
  };
  const nameByFile = () => {
    const back = arrange(list => list.map(photo => (!photo.room && photo.guess ? { ...photo, room: photo.guess } : photo)));
    toast(`${plural(guesses.length, 'foto ganhou', 'fotos ganharam')} nome pelo arquivo.`, back);
  };
  const orderByRoom = () => {
    const back = arrange(sortByRoom);
    if (back) toast('Mesa em ordem de cômodo.', back, 'Da fachada para dentro, com a área externa no fim.');
    else notify.info('As fotos já estão em ordem de cômodo.');
  };
  const folderOrder = () => { const back = session.resetOrder(); if (back) toast('Mesa na ordem da pasta, com todas as fotos.', back); };
  const applyToOthers = () => {
    const from = open;
    const { count, undo: back } = changeMany(listed.filter(photo => photo.key !== from.key).map(photo => photo.key), (settings, analysis) => copySettings(from.settings, from.analysis, settings, analysis));
    toast(`Ajuste usado em ${plural(count, 'foto', 'fotos')}.`, back, 'Cada foto mantém a própria inclinação, o corte, os retoques e o céu.');
  };
  const addFiles = files => { const added = session.addFiles(files); if (!added.length) notify.error('Escolha fotos em JPG, PNG ou WebP.'); };

  // Capa de post com a foto aberta (ou a primeira) como principal. As do imóvel levam os ajustes de agora, sem esperar a
  // gravação; a do computador vai junto, na mesma aba.
  const coverPhoto = open || listed.find(photo => photo.analysis);
  const openCover = async () => {
    if (!coverPhoto?.analysis) return;
    await session.saveNow();
    handPhotoToCover({
      propertyId: property ? property.id : '',
      edits: photosRef.current.filter(photo => photo.source === 'drive' && photo.analysis && photo.settings).map(photo => ({ driveId: photo.driveId, analysis: photo.analysis, settings: savedSettings(photo) })),
      enhance: !original,
      lead: coverPhoto.source === 'drive' ? { kind: 'drive', driveId: coverPhoto.driveId } : { kind: 'local', blob: coverPhoto.file, name: coverPhoto.name, edit: { analysis: coverPhoto.analysis, settings: coverPhoto.settings } },
    });
    navigate(property ? `/capa-post?imovel=${property.id}` : '/capa-post?avulsa=1');
  };
  const locals = photos.filter(photo => photo.source === 'local').length;
  const leave = event => {
    if (!locals || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    setLeaving(true);
  };

  // ===== Teclado =====
  const shortcuts = useRef(null);
  useEffect(() => {
    const canStep = photo => photo?.settings;
    shortcuts.current = {
      undo: canStep(open) && open.history.past.length ? () => undo(openKey) : null,
      redo: canStep(open) && open.history.future.length ? () => redo(openKey) : null,
      step: amount => {
        const next = open && photos[openIndex + amount];
        if (next) showPhotoAt(next.key, { replace: true });
        return Boolean(next);
      },
      shift: (amount, key) => {
        const index = listed.findIndex(photo => photo.key === key);
        const target = index < 0 || busy || active ? null : listed[index + amount];
        if (target) move(key, target.key);
        return Boolean(target);
      },
      escape: () => { if (open) backToTable(); else if (picked.size) clearPicked(); else return false; return true; },
    };
  });
  useEffect(() => {
    const handleKey = event => {
      const target = event.target instanceof Element ? event.target : null;
      const now = shortcuts.current;
      if (event.defaultPrevented || event.altKey || document.querySelector('[aria-modal="true"], [data-popover]')) return;
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        const run = key === 'y' || (key === 'z' && event.shiftKey) ? now.redo : key === 'z' ? now.undo : null;
        if (!run || target?.closest(TYPING)) return;
        event.preventDefault();
        run();
        return;
      }
      if (event.key === 'Escape') { if (!target?.closest(TYPING) && now.escape()) event.preventDefault(); return; }
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step || target?.closest(ARROW_USERS)) return;
      const slide = target?.closest('.slide[data-key]');
      if (slide && event.shiftKey) {
        if (!now.shift(step, slide.dataset.key)) return;
        event.preventDefault();
        // A foto muda de lugar na página: o foco vai junto.
        requestAnimationFrame(() => slide.querySelector('.slide-photo')?.focus());
        return;
      }
      if (slide) {
        const next = step > 0 ? slide.nextElementSibling : slide.previousElementSibling;
        next?.querySelector('.slide-photo')?.focus();
        event.preventDefault();
        return;
      }
      if (event.shiftKey ? false : now.step(step)) event.preventDefault();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);
  // Abrir ou fechar uma foto começa do alto da página.
  const topRef = useRef(null);
  const isOpen = Boolean(open);
  const wasOpen = useRef(isOpen);
  useEffect(() => { if (wasOpen.current !== isOpen) { wasOpen.current = isOpen; topRef.current?.scrollIntoView?.({ block: 'start' }); } }, [isOpen]);

  // ===== Textos =====
  const title = property ? [property.code, property.neighborhood || property.title].filter(Boolean).join(', ') : 'Fotos avulsas';
  const entry = open?.source === 'drive' ? session.savedEdits.get(open.driveId) : null;
  const savedText = !property || open?.source === 'local' ? (mobile ? 'O ajuste não fica guardado.' : 'Foto do computador: os ajustes não ficam guardados. Baixe ao terminar.')
    : !isEdited(open || {}) ? (mobile ? 'No automático.' : 'No automático. O que você mudar fica salvo no imóvel.') : entry?.updatedAt ? `Salvo no imóvel em ${savedAt.format(new Date(entry.updatedAt)).replace(',', '')}${entry.updatedByName ? ` por ${entry.updatedByName}` : ''}.` : 'Salvo no imóvel.';
  const tableText = !property ? mobile ? 'As fotos não ficam guardadas.' : 'Fotos do computador não ficam guardadas: baixe ao terminar.' : `${plural(listed.length, 'foto', 'fotos')} no anúncio${hidden.length ? `, ${hidden.length} fora` : ''}.${mobile ? '' : ' Os ajustes, a ordem e os cômodos ficam salvos no imóvel.'}`;
  const outputProps = { output, onOutput: setOutput, presetId, onPreset: setPresetId, watermark, onWatermark: setWatermark, disabled: busy };
  const summary = `${original ? 'Originais' : 'Realçadas'}, ${presetId === 'high' ? 'alta qualidade' : 'portais'}${stamp ? ', com marca d\u2019água' : ''}`;
  const notice = property && photoSourceNotice(source.status, property.driveFolderUrl, 'adicione fotos do computador');
  const phoneShare = mobile && canShareFiles();
  const currentRoom = pickedPhotos.every(photo => photo.room === pickedPhotos[0]?.room) ? pickedPhotos[0]?.room : undefined;
  const currentGuess = pickedPhotos.every(photo => photo.guess === pickedPhotos[0]?.guess) ? pickedPhotos[0]?.guess : '';
  const tableProps = { thumbs, numberOf, twinOf, picked, original, locked: busy, workingKey: progress?.kind === 'all' || progress?.kind === 'one' ? progress.key : '', onOpen: openPhoto, onPick: pick, onMove: move, onRetry: session.retryPhoto };

  return <div ref={topRef} className={`flex min-h-full flex-col ${over ? 'photo-drop' : ''}`} onDragOver={event => { if (event.dataTransfer?.types?.includes('Files')) { event.preventDefault(); setOver(true); } }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(false); }} onDrop={event => { event.preventDefault(); setOver(false); if (event.dataTransfer?.files?.length) addFiles(event.dataTransfer.files); }}>
    <Band tabs={<div className="flex min-w-0 flex-1 items-center gap-x-3">
      {open ? <button type="button" onClick={backToTable} className={`${bandButton} shrink-0`}><ChevronLeft size={18} aria-hidden="true" />Mesa</button>
        : <Link to="/editor-fotos" onClick={leave} className={`${bandButton} shrink-0`}><ChevronLeft size={18} aria-hidden="true" />Imóveis</Link>}
      <h2 className="min-w-0 truncate text-lg font-semibold text-white [font-stretch:120%] max-sm:text-base">{open ? (numberOf(openKey) ? `Foto ${numberOf(openKey)} de ${listed.length}` : 'Fora do anúncio') : title}</h2>
      <p className="min-w-0 truncate text-sm text-marca-300 max-lg:hidden">{open ? title : property?.city}</p>
    </div>} actions={open ? <>
      <Button variant="bandGhost" size="icon" aria-label="Desfazer" title="Desfazer (Ctrl+Z)" disabled={!open.settings || !open.history.past.length} onClick={() => undo(openKey)} className="max-lg:h-11 max-lg:w-11"><Undo2 size={18} aria-hidden="true" /></Button>
      <Button variant="bandGhost" size="icon" aria-label="Refazer" title="Refazer (Ctrl+Y)" disabled={!open.settings || !open.history.future.length} onClick={() => redo(openKey)} className="max-lg:h-11 max-lg:w-11"><Redo2 size={18} aria-hidden="true" /></Button>
      <Button variant="bandSoft" size="icon" aria-label="Foto anterior" aria-keyshortcuts="ArrowLeft" title="Foto anterior (←)" disabled={openIndex <= 0} onClick={() => showPhotoAt(photos[openIndex - 1].key, { replace: true })} className="max-sm:hidden"><ChevronLeft size={19} aria-hidden="true" /></Button>
      <Button variant="bandSoft" size="icon" aria-label="Próxima foto" aria-keyshortcuts="ArrowRight" title="Próxima foto (→)" disabled={openIndex >= photos.length - 1} onClick={() => showPhotoAt(photos[openIndex + 1].key, { replace: true })} className="max-sm:hidden"><ChevronRight size={19} aria-hidden="true" /></Button>
      <button type="button" disabled={!open.analysis} onClick={openCover} className={`${bandButton} max-lg:hidden`}><Images size={17} aria-hidden="true" />Criar capa</button>
    </> : <>
      {property?.driveFolderUrl && !mobile && <a href={property.driveFolderUrl} target="_blank" rel="noopener noreferrer" className={bandButton}><FolderOpen size={17} aria-hidden="true" />{photoSourceNames(property.driveFolderUrl).open}</a>}
      <button type="button" disabled={!coverPhoto} onClick={openCover} aria-label="Criar capa de post" className={`${bandButton} max-lg:w-11 max-lg:justify-center`}><Images size={17} aria-hidden="true" /><span className="max-lg:hidden">Criar capa</span></button>
      <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} aria-label="Adicionar fotos do computador" className={`${bandButton} max-lg:w-11 max-lg:justify-center`}><ImagePlus size={17} aria-hidden="true" /><span className="max-lg:hidden">Adicionar fotos</span></button>
    </>} />
    <input ref={fileRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label="Escolher fotos do computador" onChange={event => { const files = [...event.target.files]; event.target.value = ''; addFiles(files); }} />

    {open ? <div className="flex-1 lg:pt-1">
      <OpenPhoto key={openKey} session={session} photo={open} photos={photos} thumbs={thumbs} numberOf={numberOf} original={original} watermark={stamp} mobile={mobile} tab={tab} onTab={setTab} compare={compare} onCompare={setCompare} toolId={toolId} onTool={setToolId}
        othersCount={listed.filter(photo => photo.key !== openKey && photo.analysis).length} onApplyToOthers={applyToOthers} onSelect={key => showPhotoAt(key, { replace: true })} onRoom={room => setRoom([openKey], room)} outputProps={outputProps} fileName={exporter.nameOf(open)} />
    </div> : <div className="mx-auto w-full max-w-[1600px] flex-1 space-y-5 px-3 py-5 lg:px-7 lg:py-6 compact:px-4">
      {notice && <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-700">{notice}{source.status === 'error' && source.message ? ` ${source.message}` : ''}{(source.status === 'missing' || source.status === 'unreachable') && <> <Link to={`/properties-map?property=${property.id}`} className="font-semibold underline">Abrir o imóvel</Link></>}</p>}
      {photos.length > 0 && <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {filters.length === 0 && <p className="text-sm leading-6 text-slate-600">Clique em uma foto para abrir, arraste para mudar a ordem ou marque várias para mudar juntas.</p>}
        {filters.length > 0 && <div role="group" aria-label="Ver só algumas fotos" className="no-scrollbar -mx-3 flex min-w-0 items-center gap-1.5 overflow-x-auto px-3 lg:mx-0 lg:flex-wrap lg:px-0">
          <button type="button" aria-pressed={!active} onClick={() => setFilter('')} className={`${chipClass(!active)} shrink-0`}>Todas <span className="tabular-nums opacity-75">{listed.length}</span></button>
          {filters.map(item => <button key={item.id} type="button" aria-pressed={active?.id === item.id} onClick={() => { clearPicked(); setFilter(now => (now === item.id ? '' : item.id)); }} className={`${chipClass(active?.id === item.id, item.id === 'redo')} shrink-0`}>{item.label} <span className="tabular-nums opacity-75">{item.keys.size}</span></button>)}
        </div>}
        <div className="flex flex-wrap items-center gap-1 lg:ml-auto">
          {guesses.length > 0 && <button type="button" disabled={busy} onClick={nameByFile} title="Usa o cômodo escrito no nome do arquivo, como “sala 2.jpg”" className={`${quietButton} max-lg:min-h-11`}><Tag size={16} aria-hidden="true" />Nomear pelo arquivo ({guesses.length})</button>}
          {rooms.length > 1 && <button type="button" disabled={busy} onClick={orderByRoom} className={`${quietButton} max-lg:min-h-11`}><ArrowDownWideNarrow size={16} aria-hidden="true" />Ordenar por cômodo</button>}
          {session.customOrder && <button type="button" disabled={busy} onClick={folderOrder} className={`${quietButton} max-lg:min-h-11`}><RotateCcw size={16} aria-hidden="true" />Ordem da pasta</button>}
        </div>
      </div>}
      {missing.length > 0 && <p className="text-sm leading-6 text-amber-700"><b className="font-semibold">Falta foto de:</b> {missing.map(({ room, count }) => (count > 1 ? `${room} (${count})` : room)).join(', ')}.</p>}
      {photos.length === 0 && <EmptyState icon={Images} title="A mesa está vazia" description={`Traga as fotos do ${mobile ? 'celular' : 'computador, ou solte os arquivos aqui'}. Elas são clareadas e endireitadas sozinhas, e as originais não mudam.`} action={<Button onClick={() => fileRef.current?.click()}><ImagePlus size={17} aria-hidden="true" />Escolher fotos</Button>} />}
      {shown.length > 0 && <LightTable {...tableProps} photos={shown} sortable={!active} revealed={revealed || Boolean(active)} onRevealed={finishReveal} label="Fotos do anúncio" />}
      {!active && hidden.length > 0 && <section aria-labelledby="desk-out" className="border-t border-slate-200 pt-5">
        <div className="mb-4 flex flex-wrap items-baseline gap-x-3"><h3 id="desk-out" className="text-lg font-semibold text-slate-900 font-wide">Fora do anúncio <span className="text-sm font-normal tabular-nums text-slate-500 [font-stretch:100%]">{hidden.length}</span></h3><p className="text-sm text-slate-600">Não vão para o .zip nem para a capa. Marque para voltar.</p></div>
        <LightTable {...tableProps} photos={hidden} sortable={false} curtain={false} label="Fotos fora do anúncio" />
      </section>}
    </div>}

    {picked.size > 0 && !open ? <SelectionBar photos={pickedPhotos} room={currentRoom} suggestion={currentGuess} hidden={allHidden} canLead={pickedPhotos.length === 1 && numberOf(pickedPhotos[0].key) > 1} exporter={exporter} original={original} onAll={shown.some(photo => !picked.has(photo.key)) ? () => setPicked(new Set(shown.map(photo => photo.key))) : null}
      onRoom={roomPicked} onStyle={stylePicked} onHide={hidePicked} onLead={leadPicked} onDownload={() => exporter.many(pickedPhotos)} onClear={clearPicked} />
      : photos.length > 0 && <OutputBar session={session} exporter={exporter} status={open ? savedText : tableText} summary={summary} outputProps={open && tab === 'output' ? null : outputProps} label={open ? 'Baixar esta' : exportable.length > 1 ? `Baixar as ${exportable.length}` : 'Baixar'}
        onDownload={open ? (open.status === 'error' ? null : () => exporter.one(open)) : exportable.length ? () => exporter.many(exportable) : null}
        onShare={!phoneShare || !exportable.length ? null : open ? () => (exportable.length > 1 ? exporter.chooseShare() : exporter.one(open, true)) : () => exporter.prepareShare(exportable)} />}
    {share && <SharePhotosDialog state={share} count={exportable.length} onClose={exporter.closeShare} onAll={() => exporter.prepareShare(exportable)} onShare={exporter.shareBatch} onZip={exporter.zipShared} onOne={() => { exporter.closeShare(); exporter.one(open, true); }} />}
    <ConfirmModal isOpen={leaving} title="Sair da mesa?" message={`${locals === 1 ? 'A foto trazida do computador sai da mesa, e o ajuste dela se perde' : `As ${locals} fotos trazidas do computador saem da mesa, e os ajustes delas se perdem`}. Baixe antes o que quiser guardar.`} confirmText="Sair da mesa" cancelText="Continuar aqui" onCancel={() => setLeaving(false)} onConfirm={() => navigate('/editor-fotos')} />
  </div>;
}

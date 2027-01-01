import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Crosshair, FolderOpen, Instagram, Redo2, SlidersHorizontal, TrendingDown, Undo2 } from 'lucide-react';
import useMobileLayout from '../../hooks/useMobileLayout';
import useUndoable from '../../hooks/useUndoable';
import useUserSetting from '../../hooks/useUserSetting';
import { useToast } from '../../hooks/useToast';
import { savePropertyPostCover } from '../../services/api';
import { createZip, saveBlob } from '../../utils/photoDownload';
import { photoEditorSupported } from '../../utils/photoEnhanceClient';
import { photoSourceNames, photoSourceNotice } from '../../utils/photoSource';
import { COVER_LAYOUTS, MAX_COVER_ZOOM, coverFileName, coverZipName, drawPostCover, emptyFrame, missingPhotosMessage } from '../../utils/postCover';
import { COMPANY, buildCoverCaption } from '../../utils/postCoverCaption';
import { PAGE_SLOT, carouselFileName, carouselZipName, drawClosingPage, drawPhotoPage } from '../../utils/postCoverCarousel';
import {
  CAROUSEL, COVER_FORMATS, designForProperty, designFromDraft, editPage, framePage, frameSlot, isLocalKey, layoutOf, movePage, putPhoto, settingsOf, startCarousel, togglePage,
} from '../../utils/postCoverDesign';
import ConfirmModal from '../ConfirmModal';
import Band from '../ui/Band';
import Button from '../ui/Button';
import BackToMural from './BackToMural';
import CarouselPages from './CarouselPages';
import CoverBar from './CoverBar';
import CoverPanel from './CoverPanel';
import CoverStage from './CoverStage';
import FormatRail from './FormatRail';
import PhotoStrip from './PhotoStrip';
import useCoverAssets from './coverAssets';
import useCoverPhotos, { newCoverPhotos } from './useCoverPhotos';

const DRAFT = 'motive:capa-post:v1';
const readDraft = () => { try { return JSON.parse(window.localStorage.getItem(DRAFT) || 'null'); } catch { return null; } };
const cleanContact = value => ({ phone: typeof value?.phone === 'string' ? value.phone.slice(0, 24) : COMPANY.phone, sign: value?.sign !== false });
const dateLabel = value => new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const listNumbers = numbers => (numbers.length < 2 ? String(numbers[0]) : `${numbers.slice(0, -1).join(', ')} e ${numbers.at(-1)}`);
const canvasToBlob = (canvas, type) => new Promise((resolve, reject) => {
  canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Não foi possível gerar a imagem.'))), type, .93);
});
const canShareFiles = count => typeof navigator !== 'undefined' && typeof navigator.canShare === 'function'
  && navigator.canShare({ files: Array.from({ length: count }, (_, index) => new File([''], `capa-${index}.png`, { type: 'image/png' })) });
const bandLink = 'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-marca-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:min-h-10';

// O que dizer embaixo de "Realçar as fotos". used: [{ number, photo }].
function enhanceText(on, used) {
  if (!on) return `Desligado: as fotos entram como estão${used.some(({ photo }) => photo.hides) ? ', só com as áreas borradas no editor de fotos' : ''}.`;
  const busy = used.filter(({ photo }) => photo.treating).length;
  if (busy) return `Realçando ${busy === 1 ? '1 foto' : `${busy} fotos`}…`;
  const parts = ['Clareia, acerta a cor e recupera a luz das janelas, como no editor de fotos.'];
  const edited = used.filter(({ photo }) => photo.edited).length;
  if (edited) parts.push(edited === 1 ? 'Uma foto usa os ajustes feitos lá.' : `${edited} fotos usam os ajustes feitos lá.`);
  const failed = used.filter(({ photo }) => photo.failed).map(({ number }) => number);
  if (failed.length) parts.push(failed.length === 1 ? `A foto ${failed[0]} não pôde ser realçada e entra como está.` : `As fotos ${listNumbers(failed)} não puderam ser realçadas e entram como estão.`);
  return parts.join(' ');
}

// Desfazer não troca o formato aberto nem esvazia o carrossel que já foi montado.
const keepView = (back, now) => ({ ...back, format: now.format, pages: back.pages || now.pages });

/** Uma capa aberta. `start` é o que useCoverStart carregou; a tela é montada de novo para cada imóvel. */
export default function CoverEditor({ property, photos: source, saved: savedCover, edits: photoEdits, handoff }) {
  const notify = useToast();
  const navigate = useNavigate();
  const mobile = useMobileLayout();
  const assets = useCoverAssets();
  const files = source.files;
  const [enhanceAvailable] = useState(photoEditorSupported);
  const [first] = useState(() => {
    const library = newCoverPhotos(files);
    library.setEdits(photoEdits);
    const lead = handoff?.lead;
    const leadKey = lead?.kind === 'local' ? library.addLocal(lead.blob, lead.name, lead.edit).key : lead?.kind === 'drive' ? lead.driveId : null;
    const { design, price } = property
      ? designForProperty({ property, files, photosFailed: ['error', 'unreachable'].includes(source.status), settings: savedCover?.settings || null, lead: leadKey })
      : { design: designFromDraft(readDraft()), price: null };
    if (!property && leadKey) design.slots[0] = leadKey;
    if (lead) design.enhance = handoff.enhance !== false; // a foto vem com os ajustes do editor (ou sem edição, se lá saem as originais)
    return { library, design, price };
  });
  const { library } = first;
  const { value: design, edits, change, adjust, undo, redo, canUndo, canRedo } = useUndoable(first.design, keepView);
  const { format, values, tags, slots, showEntrada, showParcelas } = design;
  const pages = useMemo(() => design.pages || [], [design.pages]);
  const layout = layoutOf(format);
  const carousel = format === CAROUSEL;
  const [contact, setContact] = useUserSetting('motive:capas:contato:v1', cleanContact);
  const [slot, setSlot] = useState(0);
  const [openPage, setOpenPage] = useState('capa');
  const [guides, setGuides] = useState(false);
  const [price, setPrice] = useState(first.price);
  const [saved, setSaved] = useState({ edits: 0, cover: savedCover });
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState('');
  const [leaving, setLeaving] = useState(false);
  const fileRef = useRef(null);
  const fileSlotRef = useRef(0);

  const keys = useMemo(() => [...new Set([...slots, ...(carousel ? pages.map(page => page.key) : [])])].filter(Boolean), [slots, pages, carousel]);
  const photos = useCoverPhotos(library, { keys, enhance: design.enhance && enhanceAvailable, propertyId: property?.id });
  const page = !carousel ? null : openPage === 'capa' || (openPage === 'fim' ? design.closing : pages.some(item => item.key === openPage)) ? openPage : 'capa';
  const pageItem = pages.find(item => item.key === page) || null;
  const activeSlot = Math.min(slot, layout.slots.length - 1);
  const dirty = edits !== saved.edits;

  useEffect(() => {
    if (property) return;
    try {
      window.localStorage.setItem(DRAFT, JSON.stringify({ layoutId: format, values, showEntrada, showParcelas, tags }));
    } catch {
      // A capa continua funcionando mesmo quando o navegador bloqueia o armazenamento local.
    }
  }, [property, format, values, showEntrada, showParcelas, tags]);

  // Ctrl+Z e Ctrl+Y valem na página; dentro de um campo, quem desfaz é o próprio campo.
  useEffect(() => {
    const keydown = event => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.target.closest?.('input, textarea, [role="dialog"]')) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      if (key === 'y' || event.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [undo, redo]);

  // ===== Desenho =====
  // `ready`: as imagens prontas da exportação; sem elas, valem as que estão na tela.
  const coverFor = useCallback((id, ready) => {
    const target = layoutOf(id);
    return {
      layout: target.id, values, showEntrada, showParcelas, tags, tagImages: assets.tagImages, font: assets.font,
      photos: slots.map(key => (key && (ready ? ready[key] : photos[key]?.image)) || null), frames: design.frames[target.id],
    };
  }, [values, showEntrada, showParcelas, tags, slots, design.frames, photos, assets.tagImages, assets.font]);
  const drawPage = useCallback((id, ctx, options = {}, ready = null) => {
    if (id === 'fim') drawClosingPage(ctx, { values, showEntrada, showParcelas, tags, property, phone: contact.phone, logo: assets.logo, font: assets.font }, options);
    else {
      const item = pages.find(({ key }) => key === id);
      if (item) drawPhotoPage(ctx, { ...item, image: (ready ? ready[id] : photos[id]?.image) || null, font: assets.font }, options);
      else drawPostCover(ctx, coverFor(CAROUSEL, ready), options);
    }
  }, [values, showEntrada, showParcelas, tags, property, contact.phone, assets.logo, assets.font, pages, photos, coverFor]);
  const drawFor = useMemo(() => Object.fromEntries(COVER_FORMATS.map(({ id }) => [id, (ctx, scale) => drawPostCover(ctx, coverFor(id), { scale })])), [coverFor]);
  const pageDraws = useMemo(() => new Map(['capa', ...pages.map(item => item.key), 'fim'].map(id => [id, (ctx, scale) => drawPage(id, ctx, { scale })])), [pages, drawPage]);
  const drawStage = useCallback((ctx, options) => (page ? drawPage(page, ctx, options) : drawPostCover(ctx, coverFor(format), options)), [page, drawPage, coverFor, format]);

  const spotOf = (key, rect, frame, label) => ({ rect, frame, label, image: photos[key]?.image || null, loading: Boolean(key) && ['waiting', 'loading'].includes(photos[key]?.status ?? 'waiting'), error: photos[key]?.status === 'error' });
  const spots = page === 'fim' ? [] : pageItem ? [spotOf(pageItem.key, PAGE_SLOT, pageItem.frame, 'Foto da página')]
    : layout.slots.map((rect, index) => spotOf(slots[index], rect, design.frames[layout.id][index], layout.slots.length > 1 ? `Foto ${index + 1}` : 'Foto'));
  const activeSpot = spots[pageItem ? 0 : activeSlot];
  const broken = [...new Set(pageItem ? [pageItem.key] : slots.slice(0, layout.slots.length))].filter(key => photos[key]?.status === 'error');

  // ===== Mudanças =====
  const openFormat = id => {
    // Só olhar outro formato não é uma mudança a guardar.
    adjust(current => ({ ...(id === CAROUSEL ? startCarousel(current, files.filter(file => !file.hidden)) : current), format: id }));
    setOpenPage('capa');
  };
  const reframe = (index, move, tag) => change(current => (pageItem
    ? framePage(current, pageItem.key, photos[pageItem.key]?.image, move) : frameSlot(current, index, photos[current.slots[index]]?.image, move)), tag);
  const addFile = async (file, index) => {
    if (!file.type.startsWith('image/')) { notify.error('Escolha um arquivo de imagem (JPG, PNG ou WebP).'); return; }
    const { key, opened } = library.addLocal(file, file.name);
    if (!await opened) { notify.error('O navegador não conseguiu abrir esta imagem. Use uma foto JPG, PNG ou WebP.'); return; }
    if (pageItem || page === 'fim') { change(current => togglePage(current, key)); setOpenPage(key); } else { change(current => putPhoto(current, index, key)); setSlot(index); }
  };
  const pickFile = index => { fileSlotRef.current = index; setSlot(index); fileRef.current.click(); };
  // Na tira: nos formatos de capa, a foto vai para o espaço escolhido; no carrossel, entra ou sai das páginas.
  const choosePhoto = key => {
    if (!carousel) { change(current => putPhoto(current, activeSlot, key)); return; }
    const inside = pages.some(item => item.key === key);
    const room = files.find(file => file.id === key)?.room || '';
    const next = togglePage(design, key, room);
    if (next === design) { notify.info(`O carrossel já tem ${pages.length} fotos, o máximo. Tire uma para colocar outra.`); return; }
    change(current => togglePage(current, key, room));
    setOpenPage(inside ? 'capa' : key);
  };

  // ===== Legenda =====
  const auto = buildCoverCaption({ values, showEntrada, showParcelas, tags, property, style: design.captionStyle, contact: contact.sign ? contact : null });
  const caption = design.caption ?? auto;
  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      notify.success('Legenda copiada. É só colar no post.');
    } catch {
      notify.error('Não foi possível copiar a legenda.');
    }
  };

  // ===== Guardar e exportar =====
  // Só as fotos do Drive ficam guardadas: as do computador não saem daqui.
  const remember = async () => {
    const at = edits;
    const cover = await savePropertyPostCover(property.id, settingsOf(design, property));
    setSaved({ edits: at, cover: { updatedAt: cover.updatedAt, updatedByName: cover.updatedByName } });
    setPrice(null);
  };
  const save = async () => {
    setSaving(true);
    try {
      await remember();
      notify.success('Capa guardada no imóvel.');
    } catch (error) {
      notify.error(error.message || 'Não foi possível guardar a capa.');
    } finally {
      setSaving(false);
    }
  };
  const missingIn = id => layoutOf(id).slots.map((_, index) => index).filter(index => !slots[index]);
  const missingText = id => missingPhotosMessage(layoutOf(id).id, missingIn(id));
  const showMissing = () => { setOpenPage('capa'); setSlot(missingIn(format)[0]); };

  const fileLabel = values.bairro.trim() || property?.code || '';
  const render = async (size, draw, type, name) => {
    const canvas = document.createElement('canvas');
    canvas.width = size.outW;
    canvas.height = size.outH;
    draw(canvas.getContext('2d'));
    return new File([await canvasToBlob(canvas, type)], name, { type });
  };
  // Os arquivos de um formato, um por vez: várias artes grandes juntas pesam no celular.
  const filesOf = async (id, ready) => {
    if (id !== CAROUSEL) return [await render(COVER_LAYOUTS[id], ctx => drawPostCover(ctx, coverFor(id, ready)), 'image/png', coverFileName(COVER_LAYOUTS[id], fileLabel))];
    const made = [];
    for (const [index, item] of ['capa', ...pages.map(({ key }) => key), ...(design.closing ? ['fim'] : [])].entries()) {
      made.push(await render(layoutOf(CAROUSEL), ctx => drawPage(item, ctx, {}, ready), 'image/jpeg', carouselFileName(index, fileLabel)));
    }
    return made;
  };
  const runExport = async (kind, formats, action) => {
    const gap = formats.find(id => missingIn(id).length);
    if (gap) {
      notify.error(missingText(gap), { description: 'Escolha as fotos antes de exportar.' });
      if (gap !== format) openFormat(gap);
      setOpenPage('capa');
      setSlot(missingIn(gap)[0]);
      return;
    }
    if (assets.font !== 'ready') notify.warning('A fonte da capa (Montserrat) não carregou. A imagem sai com a fonte padrão do navegador.');
    setExporting(kind);
    try {
      const needed = [...new Set(formats.flatMap(id => [...slots.slice(0, layoutOf(id).slots.length), ...(id === CAROUSEL ? pages.map(item => item.key) : [])]))];
      library.want([...new Set([...keys, ...needed])]);
      const ready = await library.ready(needed, key => {
        const index = slots.indexOf(key);
        return index >= 0 ? `A foto ${index + 1} da capa` : `A foto da página ${pages.findIndex(item => item.key === key) + 2}`;
      });
      const made = [];
      for (const id of formats) made.push(...await filesOf(id, ready));
      await action(made);
      if (property) await remember().catch(() => notify.warning('A capa foi gerada, mas não deu para guardá-la no imóvel.'));
    } catch (error) {
      if (error?.name !== 'AbortError') notify.error(error?.message || 'Não foi possível gerar a capa.');
    } finally {
      library.want(keys);
      setExporting('');
    }
  };
  const zip = async (made, name) => saveBlob(createZip(await Promise.all(made.map(async file => ({ name: file.name, data: new Uint8Array(await file.arrayBuffer()) })))), name);
  const download = () => runExport('download', [format], async made => {
    if (made.length === 1) saveBlob(made[0], made[0].name); else await zip(made, carouselZipName(fileLabel));
    notify.success(made.length === 1 ? `Capa baixada: ${made[0].name}` : `Carrossel baixado com ${made.length} páginas numeradas.`);
  });
  const copyImage = () => runExport('copy', [format], async ([file]) => {
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': file })]);
    notify.success('Capa copiada. É só colar no WhatsApp ou no Instagram.');
  });
  const share = () => runExport('share', [format], made => navigator.share({ files: made }));
  const everything = ['sq', 'pt', 'vt', ...(pages.length ? [CAROUSEL] : [])];
  const downloadAll = () => runExport('all', everything, async made => {
    await zip(made, coverZipName(fileLabel));
    notify.success(`${made.length} imagens baixadas em um arquivo .zip.`);
  });
  const canCopy = !carousel && typeof window !== 'undefined' && 'ClipboardItem' in window && Boolean(navigator.clipboard?.write);

  // ===== Textos da tela =====
  const local = keys.some(isLocalKey);
  const used = keys.map((key, index) => ({ number: index + 1, photo: photos[key] })).filter(({ photo }) => photo);
  const savedText = saved.cover ? `Guardada em ${dateLabel(saved.cover.updatedAt)}${saved.cover.updatedByName ? ` por ${saved.cover.updatedByName}` : ''}.` : 'Ao baixar ou guardar, a capa fica neste imóvel.';
  const status = !property ? 'Capa avulsa: os textos ficam neste navegador.' : `${dirty && saved.cover ? 'Há mudanças não guardadas.' : savedText}${local ? ' Fotos do computador não ficam guardadas.' : ''}`;
  const title = property ? [property.code, property.neighborhood || property.title].filter(Boolean).join(', ') : 'Capa avulsa';
  const badges = carousel ? Object.fromEntries(pages.map((item, index) => [item.key, index + 2])) : Object.fromEntries(slots.slice(0, layout.slots.length).flatMap((key, index) => (key ? [[key, layout.slots.length > 1 ? index + 1 : true]] : [])));
  const locals = Object.entries(photos).filter(([key]) => isLocalKey(key)).map(([key, photo]) => ({ key, name: photo.name, src: photo.image?.src }));
  const hint = carousel ? 'Clique nas fotos para pôr ou tirar páginas. A foto da capa muda no formato Retrato.'
    : layout.slots.length > 1 ? `A foto escolhida vai para o espaço ${activeSlot + 1}. Clique em outro espaço da arte para trocar.` : 'Clique em uma foto para usar na capa.';
  const notice = property && photoSourceNotice(source.status, property.driveFolderUrl, 'use fotos do computador');
  const leave = event => {
    if (!property || !dirty || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    setLeaving(true);
  };

  return <div className="flex min-h-full flex-col">
    <Band tabs={<div className="flex min-w-0 flex-1 items-center gap-x-3">
      <BackToMural onLeave={leave} />
      <h2 className="min-w-0 truncate text-lg font-semibold text-white [font-stretch:120%] max-lg:hidden">{title}</h2>
      {property?.city && <p className="truncate text-sm text-marca-300 max-xl:hidden">{property.city}</p>}
    </div>} actions={<>
      {property?.driveFolderUrl && !mobile && <a href={property.driveFolderUrl} target="_blank" rel="noopener noreferrer" className={bandLink}><FolderOpen size={17} aria-hidden="true" />{photoSourceNames(property.driveFolderUrl).open}</a>}
      {property && !mobile && <Link to={`/editor-fotos?imovel=${property.id}`} className={bandLink}><SlidersHorizontal size={17} aria-hidden="true" />Editar as fotos</Link>}
      <Button variant="bandGhost" size="icon" aria-label="Desfazer" title="Desfazer (Ctrl+Z)" disabled={!canUndo} onClick={undo} className="max-lg:h-11 max-lg:w-11"><Undo2 size={18} aria-hidden="true" /></Button>
      <Button variant="bandGhost" size="icon" aria-label="Refazer" title="Refazer (Ctrl+Y)" disabled={!canRedo} onClick={redo} className="max-lg:h-11 max-lg:w-11"><Redo2 size={18} aria-hidden="true" /></Button>
    </>}>
      <p className="truncate pb-2 text-base font-semibold text-white [font-stretch:115%] lg:hidden">{title}</p>
      <FormatRail value={format} onChange={openFormat} drawFor={drawFor} />
    </Band>

    <div className="cover-desk">
      <div className="cover-work" data-carousel={carousel || undefined}>
        {price && <div role="status" className="work-price flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-700">
          <p className="min-w-0 flex-1 basis-72">O valor do imóvel mudou de <b>R$ {price.from}</b> para <b>R$ {price.to}</b>. A arte já está com o novo.{price.captionOutdated && ' A legenda foi escrita à mão: confira o valor nela.'}</p>
          {price.dropped && !tags.preco && !tags.vendido && <Button variant="secondary" size="sm" onClick={() => change(current => ({ ...current, tags: { ...current.tags, preco: true } }))} className="max-lg:h-11"><TrendingDown size={15} aria-hidden="true" />Ligar “Baixou o preço”</Button>}
        </div>}
        <div className="work-art">
        <div className="stage">
          <CoverStage key={`${format}-${page || ''}`} format={format} layout={layout} draw={drawStage} spots={spots} active={pageItem ? 0 : activeSlot} onActive={index => { if (!pageItem) setSlot(index); }}
            onFrame={reframe} onPick={pickFile} onDropFile={addFile} texts={!page || page === 'capa' ? values : null}
            onText={(field, value) => change(current => ({ ...current, values: { ...current.values, [field]: value } }), `text-${field}`)} guides={guides}
            label={`Arte ${COVER_FORMATS.find(item => item.id === format).label.toLowerCase()}. Setas movem a foto; mais e menos mudam o zoom.`} />
        </div>
        <div className="stage-tools">
          {activeSpot?.image ? <div className="flex min-w-0 flex-1 basis-64 items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-3 text-[13px] text-slate-700"><span className="shrink-0">Zoom{spots.length > 1 ? ` da foto ${activeSlot + 1}` : ''}</span>
              <input type="range" min="1" max={MAX_COVER_ZOOM} step="0.01" value={activeSpot.frame.z} onChange={event => { const z = Number(event.target.value); reframe(activeSlot, frame => ({ ...frame, z }), 'zoom'); }} className="h-11 min-w-0 flex-1 accent-primary lg:h-9" /></label>
            <Button variant="ghost" size="sm" onClick={() => reframe(activeSlot, emptyFrame)} className="max-lg:h-11"><Crosshair size={15} aria-hidden="true" />Centralizar</Button>
          </div> : <p className="flex-1 text-[13px] text-slate-600">{page === 'fim' ? 'Os dados vêm do cadastro do imóvel e das condições ao lado.' : broken.length ? 'Esta foto não carregou.' : activeSpot?.loading ? 'Carregando a foto…' : 'Escolha uma foto do imóvel ou solte um arquivo na arte.'}</p>}
          {broken.length > 0 && <Button variant="secondary" size="sm" onClick={() => broken.forEach(library.retry)} className="max-lg:h-11">Tentar de novo</Button>}
          <Button variant={guides ? 'primarySoft' : 'ghost'} size="sm" aria-pressed={guides} title="Mostra o que o Instagram corta ou cobre" onClick={() => setGuides(on => !on)} className="max-lg:h-11"><Instagram size={15} aria-hidden="true" />Ver no Instagram</Button>
        </div>
        {guides && <p className="!mt-1 text-[13px] leading-5 text-slate-600">{format === 'vt' ? 'Nos stories, as faixas escuras ficam embaixo do nome da conta e do campo de resposta.' : 'Na grade do perfil, as laterais escuras são cortadas. No feed, a arte aparece inteira.'}</p>}
        {carousel && <CarouselPages pages={pages} closing={design.closing} page={page} onPage={setOpenPage} drawFor={id => pageDraws.get(id)} onMove={(key, step) => change(current => movePage(current, key, step))}
          onRemove={key => { change(current => togglePage(current, key)); setOpenPage('capa'); }} onClosing={closing => change(current => ({ ...current, closing }))} />}
        </div>
        <PhotoStrip files={files} locals={locals} badges={badges} hint={hint} notice={notice} onChoose={choosePhoto} onFile={file => addFile(file, activeSlot)} />
        <input ref={fileRef} type="file" accept="image/*" aria-label="Foto para a arte" tabIndex={-1} className="sr-only" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) addFile(file, fileSlotRef.current); }} />
      </div>
      <CoverPanel design={design} change={change} property={property} page={pageItem} onPageName={(label, typing) => change(current => editPage(current, pageItem.key, { label }), typing ? `label-${pageItem.key}` : '')}
        enhance={{ available: enhanceAvailable, text: enhanceText(design.enhance, used) }} caption={{ text: caption }} contact={contact} onContact={setContact} onCopyCaption={copyCaption} />
    </div>

    <CoverBar mobile={mobile} status={status} missing={missingText(format)} onMissing={showMissing} canSave={Boolean(property)} saving={saving} onSave={save} exporting={exporting}
      mainLabel={carousel ? 'Baixar o carrossel' : 'Baixar'} onDownload={download} onShare={canShareFiles(carousel ? pages.length + 2 : 1) ? share : null} onCopy={canCopy ? copyImage : null} onAll={downloadAll} />
    <ConfirmModal isOpen={leaving} title="Sair sem guardar?" message="Esta capa tem mudanças que ainda não foram guardadas no imóvel." confirmText="Sair sem guardar" cancelText="Continuar na capa" onCancel={() => setLeaving(false)}
      onConfirm={() => navigate('/capa-post')} />
  </div>;
}

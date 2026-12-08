import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Copy, Crosshair, Download, FolderOpen, Home, ImagePlus, Images, LoaderCircle, RotateCcw, Share2, TrendingDown, X } from 'lucide-react';
import Button from '../components/ui/Button';
import TaskPropertyPicker from '../components/TaskPropertyPicker';
import DrivePhotoPicker from '../components/post-cover/DrivePhotoPicker';
import { formLabelClass, surfaceClass, textAreaClass } from '../components/ui/styles';
import useMobileLayout from '../hooks/useMobileLayout';
import { useToast } from '../hooks/useToast';
import { fetchPropertyDetails, fetchPropertyDrivePhotos, fetchPropertyPostCover, propertyDriveImageUrl, savePropertyPostCover } from '../services/api';
import { createZip, saveBlob } from '../utils/photoDownload';
import {
  COVER_FONT, COVER_FONT_WEIGHTS, COVER_LAYOUTS, COVER_TAGS, MAX_COVER_ZOOM,
  buildCoverCaption, clampFrame, coverFileName, coverZipName, drawPostCover, emptyFrame, formatCoverPrice, formatMoneyInput,
  missingPhotoSlots, missingPhotosMessage, moneyCaret, normalizeCoverPrice, planCoverPhotos, propertyCoverValues, slotAt, tidyMoneyValue,
} from '../utils/postCover';
import tagPrecoUrl from '../assets/post-cover/selo-baixou-preco.webp';
import tagDocUrl from '../assets/post-cover/selo-documentacao-inclusa.webp';

// Gerador de capas de post de imóvel: o modelo fixo da Motive, só com as fotos e os valores variáveis.
// A imagem é montada no navegador. Com um imóvel escolhido, a capa exportada fica guardada nele (textos, selos,
// fotos do Drive e enquadramento) para ser refeita depois, por exemplo quando o preço baixar.

const STORAGE_KEY = 'motive:capa-post:v1';
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;900&display=swap';
const FONT_TIMEOUT_MS = 10_000;
const DEFAULT_VALUES = { entrada: '', parcelas: '', cidade: '', bairro: '', preco: '', botao: 'Saiba mais' };
const NO_TAGS = { preco: false, doc: false };
const TAG_URLS = { preco: tagPrecoUrl, doc: tagDocUrl };
const MAX_PHOTOS = 3;
const MAX_CAPTION = 2200;
const NUDGE = 8;
const THUMB_SCALE = 0.2;

const emptyFrames = () => Object.fromEntries(Object.values(COVER_LAYOUTS).map(layout => [layout.id, layout.slots.map(emptyFrame)]));
const otherLayoutId = id => (id === 'sq' ? 'vt' : 'sq');
const dateLabel = value => (value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
function savedCoverText(saved) {
  if (!saved) return 'Ao baixar, copiar ou compartilhar, a capa fica guardada neste imóvel.';
  const when = `Capa guardada em ${dateLabel(saved.updatedAt)}${saved.updatedByName ? ` por ${saved.updatedByName}` : ''}.`;
  return saved.restored ? `${when} Ela voltou como estava.` : when;
}

function readSaved() {
  const fallback = { layoutId: 'sq', values: DEFAULT_VALUES, showEntrada: true, showParcelas: true, tags: NO_TAGS };
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return fallback;
    const values = { ...DEFAULT_VALUES };
    for (const key of Object.keys(DEFAULT_VALUES)) if (typeof saved.values?.[key] === 'string') values[key] = saved.values[key];
    values.entrada = tidyMoneyValue(values.entrada);
    values.parcelas = tidyMoneyValue(values.parcelas);
    return {
      layoutId: COVER_LAYOUTS[saved.layoutId] ? saved.layoutId : fallback.layoutId,
      values,
      showEntrada: typeof saved.showEntrada === 'boolean' ? saved.showEntrada : true,
      showParcelas: typeof saved.showParcelas === 'boolean' ? saved.showParcelas : true,
      tags: { preco: saved.tags?.preco === true, doc: saved.tags?.doc === true },
    };
  } catch {
    return fallback;
  }
}

const loadImage = src => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Não foi possível abrir a imagem.'));
  image.src = src;
});

// A foto vira um endereço local (blob:) antes de ir para o canvas: assim a capa pode ser exportada mesmo com
// fotos que vieram da API do Drive em outro endereço (no desenvolvimento, API e site ficam em portas diferentes).
async function photoFromBlob(blob, name, driveId = null) {
  const url = URL.createObjectURL(blob);
  try {
    return { url, image: await loadImage(url), name, driveId };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

// Fotos da pasta do Drive do imóvel e, quando não há nenhuma, o motivo (para a pessoa saber o que fazer).
const NO_DRIVE = { status: '', files: [], message: '' };
const DRIVE_NOTICES = {
  missing: 'Este imóvel não tem pasta do Drive cadastrada. Cadastre o link da pasta no imóvel para escolher as fotos aqui.',
  unreachable: 'O sistema não consegue abrir a pasta do Drive deste imóvel. Confira o link da pasta no cadastro ou compartilhe a pasta com a conta do sistema.',
  empty: 'A pasta do Drive deste imóvel está vazia. Coloque as fotos nela ou use fotos do computador.',
  error: 'Não foi possível buscar as fotos do Drive agora.',
};

async function loadDrivePhotos(details) {
  if (!details.driveFolderUrl) return { ...NO_DRIVE, status: 'missing' };
  try {
    const result = await fetchPropertyDrivePhotos(details.id);
    const files = Array.isArray(result.files) ? result.files : [];
    if (files.length) return { status: 'ok', files, message: '' };
    return { ...NO_DRIVE, status: result.folder === 'unreachable' ? 'unreachable' : 'empty' };
  } catch (error) {
    return { ...NO_DRIVE, status: 'error', message: error.message || '' };
  }
}

async function drivePhoto(file) {
  const response = await fetch(propertyDriveImageUrl(file.id), { credentials: 'include' });
  if (!response.ok) throw new Error('Não foi possível baixar a foto do Drive.');
  return photoFromBlob(await response.blob(), file.name, file.id);
}

// A fonte da capa (Montserrat) só é carregada quando esta página abre.
let fontRequest;
function loadCoverFont() {
  if (fontRequest) return fontRequest;
  const stylesheet = new Promise(resolve => {
    let link = document.querySelector('link[data-post-cover-font]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = FONT_URL;
      link.dataset.postCoverFont = 'true';
      document.head.appendChild(link);
    }
    if (link.sheet) resolve();
    else {
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
    }
  });
  const fonts = stylesheet
    .then(() => Promise.all(COVER_FONT_WEIGHTS.map(weight => document.fonts.load(`${weight} 40px ${COVER_FONT}`))))
    .then(loaded => loaded.every(list => list.length > 0))
    .catch(() => false);
  const timeout = new Promise(resolve => setTimeout(() => resolve(false), FONT_TIMEOUT_MS));
  fontRequest = Promise.race([fonts, timeout]).then(ok => {
    if (!ok) fontRequest = null; // tenta de novo na próxima visita
    return ok;
  });
  return fontRequest;
}

const canvasToBlob = canvas => new Promise((resolve, reject) => {
  canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Não foi possível gerar a imagem.'))), 'image/png');
});

const pngFile = (blob, name) => new File([blob], name, { type: 'image/png' });
const canShareFiles = count => typeof navigator !== 'undefined' && typeof navigator.canShare === 'function'
  && navigator.canShare({ files: Array.from({ length: count }, (_, index) => pngFile(new Blob(['']), `capa-${index}.png`)) });

function Field({ label, prefix, id, inputRef, ...props }) {
  return <div>
    <label htmlFor={id} className={formLabelClass}>{label}</label>
    <div className="app-control flex h-11 items-center overflow-hidden rounded-xl border border-[#DDE4E8] bg-white/95 transition focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10 hover:border-[#BAC9D2]">
      {prefix && <span className="pl-3.5 text-sm font-bold text-gray-400" aria-hidden="true">{prefix}</span>}
      <input ref={inputRef} id={id} type="text" autoComplete="off" {...props} className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-gray-800 outline-none placeholder:text-gray-400" />
    </div>
  </div>;
}

// Campo em reais que põe o ponto de milhar enquanto se digita, sem pular o cursor para o fim.
function MoneyField({ value, onValueChange, ...props }) {
  const inputRef = useRef(null);
  const caretRef = useRef(null);
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (caretRef.current === null || !input || document.activeElement !== input) return;
    input.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  });
  const handleChange = event => {
    const { value: raw, selectionStart } = event.target;
    const formatted = formatMoneyInput(raw);
    caretRef.current = moneyCaret(raw, selectionStart ?? raw.length, formatted);
    onValueChange(formatted);
  };
  return <Field {...props} inputRef={inputRef} prefix="R$" inputMode="decimal" value={value} onChange={handleChange} />;
}

function Check({ label, checked, onChange }) {
  return <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm font-semibold text-gray-700">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="h-4 w-4 rounded border-gray-300 accent-primary" />
    {label}
  </label>;
}

function Section({ title, children, action }) {
  return <section className="space-y-3 border-t border-slate-100 pt-5 first:border-t-0 first:pt-0">
    <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-bold text-gray-900">{title}</h2>{action}</div>
    {children}
  </section>;
}

export default function PostCoverGenerator() {
  const notify = useToast();
  const mobile = useMobileLayout();
  const formId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyId = searchParams.get('imovel') || '';
  const [initial] = useState(readSaved);
  const [layoutId, setLayoutId] = useState(initial.layoutId);
  const [values, setValues] = useState(initial.values);
  const [showEntrada, setShowEntrada] = useState(initial.showEntrada);
  const [showParcelas, setShowParcelas] = useState(initial.showParcelas);
  const [tags, setTags] = useState(initial.tags);
  const [captionDraft, setCaptionDraft] = useState(null); // null: legenda automática, montada pela capa
  const [photos, setPhotos] = useState(() => Array(MAX_PHOTOS).fill(null));
  const [frames, setFrames] = useState(emptyFrames);
  const [activeSlot, setActiveSlot] = useState(0);
  const [tagImages, setTagImages] = useState({});
  const [fontStatus, setFontStatus] = useState('loading');
  const [dragging, setDragging] = useState(false);
  const [dropOver, setDropOver] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(() => new Set());
  const [exporting, setExporting] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  // Dados do imóvel escolhido. Tudo guarda de qual imóvel é (`key`), para não mostrar nada do anterior.
  const [loaded, setLoaded] = useState({ key: '', property: null, drive: NO_DRIVE, error: '', saved: null });
  const [priceNotice, setPriceNotice] = useState(null);
  const canvasRef = useRef(null);
  const thumbRef = useRef(null);
  const fileInputRef = useRef(null);
  const pendingSlotRef = useRef(0);
  const dragRef = useRef(null);
  const photosRef = useRef(photos);
  const latestRef = useRef({});

  const layout = COVER_LAYOUTS[layoutId];
  const otherLayout = COVER_LAYOUTS[otherLayoutId(layoutId)];
  const slotCount = layout.slots.length;
  const slot = Math.min(activeSlot, slotCount - 1);
  const slotFrames = frames[layoutId];
  const propertyLoading = Boolean(propertyId) && loaded.key !== propertyId;
  const current = loaded.key === propertyId;
  const property = current ? loaded.property : null;
  const drive = current ? loaded.drive : NO_DRIVE;
  const driveFiles = drive.files;
  const propertyError = current ? loaded.error : '';
  const savedCover = current ? loaded.saved : null;
  const notice = priceNotice?.key === propertyId ? priceNotice : null;

  useEffect(() => { photosRef.current = photos; }, [photos]);
  useEffect(() => { latestRef.current = { layout, layoutId, photos, frames: slotFrames }; });
  useEffect(() => () => photosRef.current.forEach(photo => photo && URL.revokeObjectURL(photo.url)), []);

  useEffect(() => {
    let active = true;
    loadCoverFont().then(ok => active && setFontStatus(ok ? 'ready' : 'failed'));
    Promise.all(Object.entries(TAG_URLS).map(([id, url]) => loadImage(url).then(image => [id, image]).catch(() => null)))
      .then(entries => active && setTagImages(Object.fromEntries(entries.filter(Boolean))));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ layoutId, values, showEntrada, showParcelas, tags }));
    } catch {
      // A capa continua funcionando mesmo quando o navegador bloqueia o armazenamento local.
    }
  }, [layoutId, values, showEntrada, showParcelas, tags]);

  const coverFor = useCallback(id => ({
    layout: id, values, showEntrada, showParcelas, tags, tagImages,
    photos: photos.map(photo => photo?.image || null), frames: frames[id],
  }), [values, showEntrada, showParcelas, tags, tagImages, photos, frames]);

  // Capa grande do layout atual e miniatura do outro (para baixar as duas sabendo como a outra ficou).
  useEffect(() => {
    const paint = (canvas, id, scale) => {
      if (!canvas) return;
      const target = COVER_LAYOUTS[id];
      const width = Math.round(target.outW * scale), height = Math.round(target.outH * scale);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      drawPostCover(canvas.getContext('2d'), coverFor(id), { scale });
    };
    paint(canvasRef.current, layoutId, 1);
    paint(thumbRef.current, otherLayoutId(layoutId), THUMB_SCALE);
  }, [coverFor, layoutId, fontStatus, mobile]);

  const setSlotLoading = (index, isLoading) => setLoadingSlots(currentSlots => {
    const next = new Set(currentSlots);
    if (isLoading) next.add(index); else next.delete(index);
    return next;
  });

  // Coloca uma foto num espaço. O enquadramento desse espaço volta ao centro nos dois layouts, a não ser que
  // venha o enquadramento guardado (`restored`: { sq, vt }).
  const placePhoto = useCallback((index, photo, restored = null) => {
    const previous = photosRef.current[index];
    const next = photosRef.current.map((item, position) => (position === index ? photo : item));
    photosRef.current = next;
    setPhotos(next);
    setFrames(currentFrames => Object.fromEntries(Object.entries(currentFrames).map(([id, list]) => [id, list.map((frame, position) => (position === index ? (restored?.[id] || emptyFrame()) : frame))])));
    if (previous && previous !== photo) URL.revokeObjectURL(previous.url);
  }, []);

  // Imóvel escolhido. Se ele já tem capa guardada, ela volta como estava (com o valor atualizado se o preço mudou);
  // senão, cidade, bairro e valor vêm do cadastro e as primeiras fotos do Drive entram na capa.
  useEffect(() => {
    if (!propertyId) return undefined;
    const controller = new AbortController();
    let active = true;
    (async () => {
      let details;
      try {
        details = await fetchPropertyDetails(propertyId, { signal: controller.signal });
      } catch (error) {
        if (active) setLoaded({ key: propertyId, property: null, drive: NO_DRIVE, error: error.message || 'Não foi possível carregar o imóvel.', saved: null });
        return;
      }
      const [drive, saved] = await Promise.all([
        loadDrivePhotos(details),
        fetchPropertyPostCover(details.id, { signal: controller.signal }).catch(() => null),
      ]);
      if (!active) return;
      const { files } = drive;
      const settings = saved?.settings || null;
      if (settings) {
        const priceChanged = Number(settings.propertyPrice) > 0 && Number(details.price) > 0 && settings.propertyPrice !== details.price;
        const preco = priceChanged ? formatCoverPrice(details.price) : settings.values.preco;
        setLayoutId(settings.layoutId);
        setValues({ ...DEFAULT_VALUES, ...settings.values, preco, entrada: tidyMoneyValue(settings.values.entrada), parcelas: tidyMoneyValue(settings.values.parcelas) });
        setShowEntrada(settings.showEntrada);
        setShowParcelas(settings.showParcelas);
        setTags(settings.tags);
        // Legenda editada à mão: o valor antigo escrito nela também passa a ser o novo.
        const oldPreco = settings.values.preco;
        const caption = priceChanged && settings.caption && oldPreco ? settings.caption.replaceAll(`R$ ${oldPreco}`, `R$ ${preco}`) : settings.caption;
        setCaptionDraft(caption);
        setPriceNotice(priceChanged ? {
          key: propertyId, from: oldPreco || formatCoverPrice(settings.propertyPrice), to: preco, dropped: details.price < settings.propertyPrice,
          captionOutdated: caption !== null && !caption.includes(`R$ ${preco}`),
        } : null);
      } else {
        // Entrada, parcelas e selos são de cada imóvel: não herdam os da capa anterior.
        setValues(currentValues => ({ ...currentValues, ...propertyCoverValues(details), entrada: '', parcelas: '' }));
        setTags(NO_TAGS);
        setCaptionDraft(null);
        setPriceNotice(null);
      }
      setLoaded({
        key: propertyId, property: details, drive, error: '',
        saved: saved ? { updatedAt: saved.updatedAt, updatedByName: saved.updatedByName, restored: true } : null,
      });
      if (!files.length) return; // sem fotos no Drive, as fotos já escolhidas ficam
      planCoverPhotos(files, settings?.photos, MAX_PHOTOS).forEach((item, index) => {
        if (!item) { placePhoto(index, null); return; } // nada do imóvel anterior
        const restored = item.saved && settings ? { sq: settings.frames.sq[index], vt: settings.frames.vt[index] } : null;
        setSlotLoading(index, true);
        drivePhoto(item.file)
          .then(photo => {
            if (active) placePhoto(index, photo, restored);
            else URL.revokeObjectURL(photo.url);
          })
          .catch(() => {})
          .finally(() => setSlotLoading(index, false));
      });
    })();
    return () => { active = false; controller.abort(); };
  }, [propertyId, placePhoto]);

  const selectProperty = item => {
    const next = new URLSearchParams(searchParams);
    if (item) next.set('imovel', String(item.id)); else next.delete('imovel');
    setSearchParams(next, { replace: true });
  };

  // Fotos escolhidas na janela do Drive: cada espaço recebe a foto nova, continua com a do computador ou fica vazio.
  const applyPickerSelection = selection => {
    setPickerOpen(false);
    selection.forEach((entry, index) => {
      const currentPhoto = photosRef.current[index];
      if (entry?.kind === 'local') return;
      if (!entry) {
        if (currentPhoto) placePhoto(index, null);
        return;
      }
      if (currentPhoto?.driveId === entry.file.id) return;
      setSlotLoading(index, true);
      drivePhoto(entry.file)
        .then(photo => placePhoto(index, photo))
        .catch(error => notify.error(error.message || 'Não foi possível usar esta foto.'))
        .finally(() => setSlotLoading(index, false));
    });
  };

  const applyLocalFile = async (file, index) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify.error('Escolha um arquivo de imagem (JPG, PNG ou WebP).');
      return;
    }
    try {
      placePhoto(index, await photoFromBlob(file, file.name));
      setActiveSlot(index);
    } catch {
      notify.error('O navegador não conseguiu abrir esta imagem. Use uma foto JPG, PNG ou WebP.');
    }
  };

  const pickFile = index => {
    pendingSlotRef.current = index;
    setActiveSlot(index);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  // Muda o enquadramento de uma foto do layout atual; zoom e deslocamento ficam dentro do limite.
  const updateFrame = useCallback((index, change) => setFrames(currentFrames => {
    const { layout: currentLayout, layoutId: id, photos: currentPhotos } = latestRef.current;
    const image = currentPhotos[index]?.image;
    if (!image) return currentFrames;
    return { ...currentFrames, [id]: currentFrames[id].map((frame, position) => (position === index ? clampFrame(currentLayout.slots[index], image, change(frame)) : frame)) };
  }), []);

  const pointFromEvent = event => {
    const rect = canvasRef.current.getBoundingClientRect();
    const scale = layout.U / rect.width;
    return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale, scale };
  };

  const handlePointerDown = event => {
    if (event.button !== 0) return;
    const point = pointFromEvent(event);
    const index = slotAt(layout, point);
    if (index < 0) return;
    setActiveSlot(index);
    if (!photos[index]) {
      pickFile(index);
      return;
    }
    dragRef.current = { index, x: event.clientX, y: event.clientY, frame: slotFrames[index], scale: point.scale };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handlePointerMove = event => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (event.clientX - drag.x) * drag.scale, dy = (event.clientY - drag.y) * drag.scale;
    updateFrame(drag.index, () => ({ ...drag.frame, x: drag.frame.x + dx, y: drag.frame.y + dy }));
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
  };

  // Zoom pela roda do mouse sobre a foto (o listener precisa ser ativo para impedir a rolagem da página).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const onWheel = event => {
      const { layout: currentLayout, photos: currentPhotos } = latestRef.current;
      const rect = canvas.getBoundingClientRect();
      const scale = currentLayout.U / rect.width;
      const index = slotAt(currentLayout, { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale });
      if (index < 0 || !currentPhotos[index]) return;
      event.preventDefault();
      setActiveSlot(index);
      updateFrame(index, frame => ({ ...frame, z: frame.z - event.deltaY * 0.001 }));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [updateFrame]);

  const handleCanvasKey = event => {
    if (!photos[slot]) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pickFile(slot); }
      return;
    }
    const step = event.shiftKey ? NUDGE * 5 : NUDGE;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      updateFrame(slot, frame => ({ ...frame, x: frame.x + dx, y: frame.y + dy }));
    } else if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault();
      updateFrame(slot, frame => ({ ...frame, z: frame.z + (event.key === '-' ? -0.1 : 0.1) }));
    }
  };

  const handleDrop = event => {
    event.preventDefault();
    setDropOver(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    const index = slotAt(layout, pointFromEvent(event));
    applyLocalFile(file, index < 0 ? slot : index);
  };

  // ===== Legenda =====
  const autoCaption = buildCoverCaption({ values, showEntrada, showParcelas, tags, property });
  const caption = captionDraft ?? autoCaption;
  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      notify.success('Legenda copiada. É só colar no post.');
    } catch {
      notify.error('Não foi possível copiar a legenda.');
    }
  };

  // ===== Exportar =====
  // A capa exportada fica guardada no imóvel escolhido (só as fotos do Drive: as do computador não saem daqui).
  const rememberCover = async () => {
    if (!property) return;
    const settings = {
      layoutId, values, showEntrada, showParcelas, tags, frames, caption: captionDraft,
      photos: photosRef.current.map(photo => photo?.driveId || null), propertyPrice: property.price ?? null,
    };
    try {
      const saved = await savePropertyPostCover(property.id, settings);
      setLoaded(state => (state.key === String(property.id) ? { ...state, saved: { updatedAt: saved.updatedAt, updatedByName: saved.updatedByName, restored: false } } : state));
      setPriceNotice(null);
    } catch {
      notify.warning('A capa foi gerada, mas não deu para guardá-la no imóvel.');
    }
  };

  const renderLayout = id => {
    const target = COVER_LAYOUTS[id];
    const canvas = document.createElement('canvas');
    canvas.width = target.outW;
    canvas.height = target.outH;
    drawPostCover(canvas.getContext('2d'), coverFor(id));
    return canvas;
  };

  // Gera as capas dos layouts pedidos e entrega para `action`. Não exporta capa com espaço de foto vazio.
  const runExport = async (kind, ids, action) => {
    if (loadingSlots.size) {
      notify.info('Aguarde as fotos terminarem de carregar.');
      return;
    }
    for (const id of ids) {
      const missing = missingPhotoSlots(id, photos);
      if (missing.length) {
        notify.error(missingPhotosMessage(id, missing), { description: 'Escolha as fotos antes de exportar.' });
        if (id === layoutId) setActiveSlot(missing[0]);
        return;
      }
    }
    if (fontStatus !== 'ready') notify.warning('A fonte da capa (Montserrat) não carregou. A imagem sai com a fonte padrão do navegador.');
    setExporting(kind);
    try {
      const blobs = await Promise.all(ids.map(id => canvasToBlob(renderLayout(id))));
      await action(blobs);
      rememberCover();
    } catch (error) {
      if (error?.name !== 'AbortError') notify.error(error?.message || 'Não foi possível gerar a capa.');
    } finally {
      setExporting('');
    }
  };

  const fileNameFor = id => coverFileName(COVER_LAYOUTS[id], values.bairro);
  const downloadCover = () => runExport('download', [layoutId], ([blob]) => {
    saveBlob(blob, fileNameFor(layoutId));
    notify.success(`Capa baixada: ${fileNameFor(layoutId)}`);
  });
  const canCopy = typeof window !== 'undefined' && 'ClipboardItem' in window && Boolean(navigator.clipboard?.write);
  const copyCover = () => runExport('copy', [layoutId], async ([blob]) => {
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
    notify.success('Capa copiada. É só colar no WhatsApp ou no Instagram.');
  });
  const canShare = canShareFiles(1);
  const shareCover = () => runExport('share', [layoutId], ([blob]) => navigator.share({ files: [pngFile(blob, fileNameFor(layoutId))] }));
  // As duas: no celular vão direto para o compartilhamento (galeria, Instagram); no computador, num .zip.
  const shareBoth = mobile && canShareFiles(2);
  const exportBoth = () => runExport('both', ['sq', 'vt'], async blobs => {
    const files = blobs.map((blob, index) => pngFile(blob, fileNameFor(['sq', 'vt'][index])));
    if (shareBoth) {
      await navigator.share({ files });
      return;
    }
    const entries = await Promise.all(files.map(async file => ({ name: file.name, data: new Uint8Array(await file.arrayBuffer()) })));
    saveBlob(createZip(entries), coverZipName(values.bairro));
    notify.success('As duas capas foram baixadas num arquivo .zip.');
  });

  const setValue = key => event => setValues(currentValues => ({ ...currentValues, [key]: event.target.value }));
  const setMoney = key => value => setValues(currentValues => ({ ...currentValues, [key]: value }));
  const localPhotoInUse = Boolean(property) && photos.slice(0, slotCount).some(photo => photo && !photo.driveId);
  const otherMissing = missingPhotoSlots(otherLayout.id, photos);
  const activeFrame = slotFrames[slot];
  const fieldId = name => `${formId}-${name}`;
  const busy = Boolean(exporting);
  const bothLabel = shareBoth ? 'Compartilhar as duas' : 'Baixar as duas (.zip)';

  // Botões de exportar sempre à vista: no computador, embaixo da capa (que acompanha a rolagem);
  // no celular, presos no rodapé do painel, em uma linha só.
  const exportBar = mobile
    ? <div className="flex items-center gap-2" role="group" aria-label="Exportar a capa">
      <Button className="min-w-0 flex-1" onClick={downloadCover} loading={exporting === 'download'} loadingLabel="Gerando…" disabled={busy}><Download className="h-4 w-4" aria-hidden="true" />Baixar {layout.name}</Button>
      <Button variant="secondary" onClick={exportBoth} loading={exporting === 'both'} disabled={busy} aria-label={bothLabel} title={bothLabel}>{!exporting && (shareBoth ? <Share2 className="h-4 w-4" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />)}As duas</Button>
      {canShare && <Button variant="secondary" size="icon" onClick={shareCover} disabled={busy} aria-label={`Compartilhar a capa ${layout.name}`} title="Compartilhar"><Share2 className="h-4 w-4" aria-hidden="true" /></Button>}
    </div>
    : <div className="space-y-2" role="group" aria-label="Exportar a capa">
      <div className="flex items-center gap-2">
        <Button size="lg" className="min-w-0 flex-1" onClick={downloadCover} loading={exporting === 'download'} loadingLabel="Gerando…" disabled={busy}><Download className="h-4 w-4" aria-hidden="true" />Baixar capa {layout.name} (PNG)</Button>
        {canCopy && <Button variant="secondary" size="icon" className="h-12 w-12" onClick={copyCover} disabled={busy} aria-label="Copiar imagem" title="Copiar imagem"><Copy className="h-4 w-4" aria-hidden="true" /></Button>}
        {canShare && <Button variant="secondary" size="icon" className="h-12 w-12" onClick={shareCover} disabled={busy} aria-label="Compartilhar" title="Compartilhar"><Share2 className="h-4 w-4" aria-hidden="true" /></Button>}
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2 pr-3">
        <button type="button" onClick={() => setLayoutId(otherLayout.id)} title={`Ver e ajustar a capa ${otherLayout.name}`} aria-label={`Ver e ajustar a capa ${otherLayout.name}`}
          className="shrink-0 overflow-hidden rounded-md ring-1 ring-slate-300 transition hover:ring-2 hover:ring-[#C08C35] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30">
          <canvas ref={thumbRef} aria-hidden="true" className="block h-14 w-auto" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-gray-900">Feed e stories juntos</p>
          <p className={`text-xs ${otherMissing.length ? 'text-amber-700' : 'text-gray-500'}`}>
            {otherMissing.length ? `${missingPhotosMessage(otherLayout.id, otherMissing)} Toque na miniatura para completar.` : `Toque na miniatura para ajustar a ${otherLayout.name}.`}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={exportBoth} loading={exporting === 'both'} loadingLabel="Gerando…" disabled={busy}>
          {shareBoth ? <Share2 className="h-4 w-4" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}{bothLabel}
        </Button>
      </div>
    </div>;

  return <div className={`mx-auto grid w-full max-w-7xl gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(360px,1fr)] lg:items-start ${mobile ? 'pb-24' : ''}`}>
    <section className={`${surfaceClass} relative p-3 sm:p-4 lg:sticky lg:top-4`} aria-label="Pré-visualização da capa"
      onDragOver={event => { event.preventDefault(); setDropOver(true); }} onDragLeave={() => setDropOver(false)} onDrop={handleDrop}>
      <canvas ref={canvasRef} width={layout.outW} height={layout.outH} tabIndex={0} role="img"
        aria-label={`Capa ${layout.name}. Foto ${slot + 1} selecionada: arraste para enquadrar, setas movem a foto e + ou - mudam o zoom.`}
        onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={handleCanvasKey}
        className={`mx-auto block h-auto max-h-[calc(100dvh-210px)] w-auto max-w-full touch-none lg:max-h-[calc(100dvh-330px)] rounded-lg bg-[#061831] outline-none focus-visible:ring-4 focus-visible:ring-primary/30 ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`} />
      {dropOver && <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-lg border-[3px] border-dashed border-[#C08C35] bg-[#061831]/60 text-lg font-bold text-white sm:inset-4">Solte a foto aqui</div>}
      <p className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 px-1 text-xs text-gray-500">
        <span>{slotCount === 1 ? 'Arraste a foto na capa para enquadrar.' : 'Toque numa foto da capa para selecioná-la e arraste para enquadrar.'} O zoom fica em “Zoom da foto” (ou na roda do mouse).</span>
        <span>Saída: PNG {layout.outW} × {layout.outH}</span>
      </p>
      {fontStatus === 'failed' && <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">A fonte Montserrat não carregou (sem internet?). A prévia está com a fonte padrão; recarregue a página para tentar de novo.</p>}
      {!mobile && <div className="mt-3 border-t border-slate-100 pt-3">{exportBar}</div>}
    </section>

    <div className={`${surfaceClass} space-y-5 p-4 sm:p-5`}>
      <Section title="Imóvel" action={property && <Link to={`/properties-map?property=${property.id}`} className="text-xs font-bold text-primary hover:underline">Ver no mapa</Link>}>
        <TaskPropertyPicker property={property} onSelect={selectProperty} showSelectedProperty={false} />
        {propertyId && <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <Home className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1 text-sm" aria-live="polite">
            {propertyLoading ? <p className="flex items-center gap-2 text-gray-500"><LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />Carregando imóvel e fotos…</p>
              : property ? <>
                <p className="break-words font-bold text-gray-900">{property.title}</p>
                <p className="text-xs text-gray-500">{[property.code, property.neighborhood, property.city].filter(Boolean).join(' · ')}</p>
                <p className="mt-1 text-xs text-gray-500">{savedCoverText(savedCover)}</p>
              </> : <p className="text-red-600">{propertyError || 'Imóvel não encontrado.'}</p>}
          </div>
          <button type="button" onClick={() => selectProperty(null)} aria-label="Desvincular imóvel" title="Desvincular imóvel" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-slate-200 hover:text-gray-700"><X className="h-4 w-4" /></button>
        </div>}
        {notice && <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <TrendingDown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p>O valor do imóvel mudou desde a última capa: de <strong>R$ {notice.from}</strong> para <strong>R$ {notice.to}</strong>. {notice.captionOutdated ? 'A capa já está com o valor novo; confira o valor na legenda.' : 'A capa e a legenda já estão com o valor novo.'}</p>
            {notice.dropped && !tags.preco && <button type="button" onClick={() => setTags(currentTags => ({ ...currentTags, preco: true }))} className="mt-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700">Ligar o selo “Baixou o preço”</button>}
          </div>
          <button type="button" onClick={() => setPriceNotice(null)} aria-label="Fechar aviso" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-100"><X className="h-4 w-4" /></button>
        </div>}
        {!propertyId && <p className="text-xs text-gray-500">Escolha um imóvel para preencher cidade, bairro e valor, usar as fotos do Drive e guardar a capa nele. Também dá para montar a capa sem imóvel, com fotos do computador.</p>}
      </Section>

      <Section title="Layout">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Layout da capa">
          {Object.values(COVER_LAYOUTS).map(option => <button key={option.id} type="button" aria-pressed={layoutId === option.id} onClick={() => setLayoutId(option.id)}
            className={`flex min-h-14 items-center gap-3 rounded-xl border-2 px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 ${layoutId === option.id ? 'border-[#C08C35] bg-amber-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
            <span aria-hidden="true" className={`block shrink-0 rounded-[3px] border-2 border-current text-gray-600 ${option.id === 'sq' ? 'h-[22px] w-[22px]' : 'h-[26px] w-[15px]'}`} />
            <span className="min-w-0"><span className="block text-sm font-bold text-gray-900">{option.label}</span><span className="block text-xs text-gray-500">{option.hint}</span></span>
          </button>)}
        </div>
      </Section>

      <Section title="Fotos da capa">
        <div className={`grid gap-2 ${slotCount === 1 ? 'grid-cols-1' : 'grid-cols-3'}`}>
          {layout.slots.map((_, index) => {
            const photo = photos[index];
            const selected = index === slot;
            return <button key={index} type="button" aria-pressed={selected} onClick={() => (selected || !photo ? pickFile(index) : setActiveSlot(index))}
              title={photo ? `Foto ${index + 1}: ${photo.name}. Clique de novo para trocar.` : `Escolher a foto ${index + 1}`}
              style={photo ? { backgroundImage: `url("${photo.url}")` } : undefined}
              className={`relative flex items-end overflow-hidden rounded-xl border-2 bg-slate-100 bg-cover bg-center p-2 text-left text-xs font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 ${slotCount === 1 ? 'min-h-16 items-center' : 'aspect-[4/3]'} ${selected ? 'border-[#C08C35] ring-2 ring-[#C08C35]' : 'border-slate-200 hover:border-slate-300'} ${photo ? 'text-white [text-shadow:0_1px_3px_rgba(0,0,0,.8)]' : 'text-gray-500'}`}>
              {loadingSlots.has(index) && <span className="absolute inset-0 grid place-items-center bg-white/60"><LoaderCircle className="h-5 w-5 text-primary motion-safe:animate-spin" aria-hidden="true" /></span>}
              <span className="relative">{slotCount === 1 ? 'Foto principal' : `Foto ${index + 1}${index === 0 ? ' · principal' : ''}`}</span>
            </button>;
          })}
        </div>
        {driveFiles.length > 0 && <Button variant="primarySoft" className="w-full" onClick={() => setPickerOpen(true)}>
          <Images className="h-4 w-4" aria-hidden="true" />Escolher fotos do Drive ({driveFiles.length})
        </Button>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => pickFile(slot)} className="flex-1"><ImagePlus className="h-4 w-4" aria-hidden="true" />{slotCount === 1 ? 'Foto do computador' : `Foto ${slot + 1} do computador`}</Button>
          <Button variant="secondary" size="sm" disabled={!photos[slot]} onClick={() => updateFrame(slot, () => emptyFrame())} className="flex-1"><Crosshair className="h-4 w-4" aria-hidden="true" />Centralizar</Button>
        </div>
        <div>
          <label htmlFor={fieldId('zoom')} className={formLabelClass}>Zoom da foto {slotCount === 1 ? '' : slot + 1}</label>
          <input id={fieldId('zoom')} type="range" min="1" max={MAX_COVER_ZOOM} step="0.01" value={activeFrame.z} disabled={!photos[slot]}
            onChange={event => updateFrame(slot, frame => ({ ...frame, z: Number(event.target.value) }))} className="w-full accent-[#C08C35] disabled:opacity-40" />
        </div>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={event => applyLocalFile(event.target.files?.[0], pendingSlotRef.current)} />
        {localPhotoInUse && <p className="text-xs text-gray-500">Fotos do computador não ficam guardadas no imóvel: {property.driveFolderUrl ? 'ao reabrir a capa, entram as fotos do Drive.' : 'ao reabrir a capa, escolha-as de novo.'}</p>}
        {property && DRIVE_NOTICES[drive.status] && <div role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <FolderOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            {DRIVE_NOTICES[drive.status]}{drive.status === 'error' && drive.message ? ` ${drive.message}` : ''}
            {(drive.status === 'missing' || drive.status === 'unreachable') && <> <Link to={`/properties-map?property=${property.id}`} className="font-bold underline">Abrir o imóvel</Link></>}
          </p>
        </div>}
      </Section>

      <Section title="Condições">
        <div className="grid grid-cols-2 gap-3">
          <MoneyField id={fieldId('entrada')} label="Entrada" placeholder="71.900" value={values.entrada} onValueChange={setMoney('entrada')} />
          <MoneyField id={fieldId('parcelas')} label="Parcelas" placeholder="2.059" value={values.parcelas} onValueChange={setMoney('parcelas')} />
        </div>
        <div className="flex flex-wrap gap-x-5">
          <Check label="Mostrar entrada" checked={showEntrada} onChange={setShowEntrada} />
          <Check label="Mostrar parcelas" checked={showParcelas} onChange={setShowParcelas} />
        </div>
      </Section>

      <Section title="Selos">
        <div className="flex flex-wrap gap-x-5">
          {COVER_TAGS.map(tag => <Check key={tag.id} label={tag.label} checked={tags[tag.id]} onChange={checked => setTags(currentTags => ({ ...currentTags, [tag.id]: checked }))} />)}
        </div>
      </Section>

      <Section title="Texto da capa">
        <Field id={fieldId('cidade')} label="Cidade" placeholder="Sumaré" value={values.cidade} onChange={setValue('cidade')} />
        <Field id={fieldId('bairro')} label="Bairro ou título" placeholder="Jardim Maria Antônia" value={values.bairro} onChange={setValue('bairro')} />
        <div className="grid grid-cols-2 gap-3">
          <Field id={fieldId('preco')} label="Valor do imóvel" prefix="R$" placeholder="360 Mil" value={values.preco} onChange={setValue('preco')}
            onBlur={() => setValues(currentValues => ({ ...currentValues, preco: normalizeCoverPrice(currentValues.preco) }))} />
          <Field id={fieldId('botao')} label="Texto do botão" placeholder="Saiba mais" value={values.botao} onChange={setValue('botao')} />
        </div>
      </Section>

      <Section title="Legenda do post" action={captionDraft !== null && <button type="button" onClick={() => setCaptionDraft(null)} className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />Refazer pela capa</button>}>
        <label htmlFor={fieldId('legenda')} className="sr-only">Legenda do post</label>
        <textarea id={fieldId('legenda')} value={caption} maxLength={MAX_CAPTION} rows={11} onChange={event => setCaptionDraft(event.target.value)} className={`${textAreaClass} text-[13px] leading-5`} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-500">{captionDraft === null ? 'Montada com os dados da capa e do imóvel; acompanha o que você muda na capa.' : 'Editada por você.'} {caption.length}/{MAX_CAPTION}</p>
          <Button variant="secondary" size="sm" onClick={copyCaption}><Copy className="h-4 w-4" aria-hidden="true" />Copiar legenda</Button>
        </div>
      </Section>
    </div>
    {mobile && <div className="mobile-safe-bottom fixed inset-x-0 bottom-0 z-[60] border-t border-slate-200 bg-white/95 px-4 pt-3 shadow-[0_-8px_24px_rgba(15,23,42,.08)] backdrop-blur">{exportBar}</div>}
    {pickerOpen && <DrivePhotoPicker files={driveFiles} photos={photos} slotCount={slotCount} folderUrl={property?.driveFolderUrl} propertyTitle={property?.title}
      onClose={() => setPickerOpen(false)} onApply={applyPickerSelection} />}
  </div>;
}

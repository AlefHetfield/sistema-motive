import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Copy, Crosshair, Download, FolderOpen, Home, ImagePlus, Images, LoaderCircle, RotateCcw, Share2, SlidersHorizontal, TrendingDown, WandSparkles, X } from 'lucide-react';
import Button from '../components/ui/Button';
import TaskPropertyPicker from '../components/TaskPropertyPicker';
import DrivePhotoPicker from '../components/post-cover/DrivePhotoPicker';
import { photoSourceNames, photoSourceNotice } from '../utils/photoSource';
import { arrangePhotos } from '../utils/photoSelection';
import { formLabelClass, surfaceClass, textAreaClass } from '../components/ui/styles';
import useMobileLayout from '../hooks/useMobileLayout';
import { toast } from 'sonner';
import { useToast } from '../hooks/useToast';
import { fetchPropertyDetails, fetchPropertyDrivePhotos, fetchPropertyPhotoEdits, fetchPropertyPostCover, propertyDriveImageUrl, savePropertyPostCover } from '../services/api';
import { createZip, saveBlob } from '../utils/photoDownload';
import { isDefaultSettings } from '../utils/photoEnhance';
import { createPhotoWorker, photoEditorSupported } from '../utils/photoEnhanceClient';
import { editFor, onPhotoEditsChange, photoEditMap, takeCoverHandoff } from '../utils/photoEditStore';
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
// Com "Realçar as fotos" ligado, cada foto passa pelo mesmo tratamento do editor de fotos (num worker): com os
// ajustes feitos no editor, se houver, ou com a correção automática.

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
const ENHANCE_SIZE = 3072; // dá para o zoom de 3× sem perder nitidez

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
// `blob` fica junto para o realce; `edit` são os ajustes do editor que vieram com uma foto do computador.
async function photoFromBlob(blob, name, driveId = null, edit = null) {
  const url = URL.createObjectURL(blob);
  try {
    return { url, image: await loadImage(url), name, driveId, blob, edit };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

// Fotos do imóvel (pasta do Drive ou álbum do Google Fotos) e, quando não há nenhuma, o motivo (ver photoSourceNotice).
const NO_DRIVE = { status: '', files: [], message: '' };

async function loadDrivePhotos(details) {
  if (!details.driveFolderUrl) return { ...NO_DRIVE, status: 'missing' };
  try {
    const result = await fetchPropertyDrivePhotos(details.id);
    const files = Array.isArray(result.files) ? result.files : [];
    // Na ordem do anúncio; as que ficam fora dele vão para o fim, mas ainda podem ser escolhidas.
    const { listed, hidden } = arrangePhotos(files, result.selection);
    if (files.length) return { status: 'ok', files: [...listed, ...hidden], message: '' };
    return { ...NO_DRIVE, status: result.folder === 'unreachable' ? 'unreachable' : 'empty' };
  } catch (error) {
    return { ...NO_DRIVE, status: 'error', message: error.message || '' };
  }
}

async function drivePhoto(file) {
  const response = await fetch(propertyDriveImageUrl(file.id), { credentials: 'include' });
  if (!response.ok) throw new Error('Não foi possível baixar a foto do imóvel.');
  return photoFromBlob(await response.blob(), file.name, file.id);
}

// Ajustes do editor para a foto (os guardados da foto do Drive ou os que vieram com a do computador); null = automático.
const listNumbers = numbers => (numbers.length < 2 ? String(numbers[0]) : `${numbers.slice(0, -1).join(', ')} e ${numbers.at(-1)}`);
const photoNumbers = numbers => `${numbers.length === 1 ? 'A foto' : 'As fotos'} ${listNumbers(numbers)}`;

// Texto que acompanha a chave "Realçar as fotos".
function enhanceStatusText({ enhance, photos, enhancing, enhanced, failed }) {
  const numbered = photos.map((photo, index) => (photo ? { photo, number: index + 1 } : null)).filter(Boolean);
  if (!enhance) {
    const hiding = numbered.some(({ photo }) => enhanced[photo.url]?.mode === 'blur');
    return `Desligada: as fotos entram como estão${hiding ? ', só com as áreas borradas no editor de fotos' : ''}.`;
  }
  const busy = numbered.filter(({ photo }) => enhancing.has(photo.url)).length;
  if (busy) return `Realçando ${busy === 1 ? '1 foto' : `${busy} fotos`}…`;
  const parts = ['Clareia, acerta a cor e recupera a luz das janelas, como no editor de fotos.'];
  const edited = numbered.filter(({ photo }) => enhanced[photo.url]?.edited).map(({ number }) => number);
  if (edited.length) parts.push(`${photoNumbers(edited)} ${edited.length === 1 ? 'usa' : 'usam'} os ajustes feitos no editor de fotos.`);
  const broken = numbered.filter(({ photo }) => failed.has(photo.url)).map(({ number }) => number);
  if (broken.length) parts.push(`${photoNumbers(broken)} ${broken.length === 1 ? 'não pôde ser realçada e entra como está.' : 'não puderam ser realçadas e entram como estão.'}`);
  return parts.join(' ');
}

// Ajuste de uma foto: o guardado no imóvel (fotos do Drive) ou o que veio do editor (foto do computador).
const photoEditFor = (photo, edits) => (photo.driveId ? editFor(edits.get(photo.driveId)) : photo.edit) || null;
const blursOf = edit => edit?.settings?.blurs || [];
// A análise entra na assinatura: quando o editor analisa a foto de novo, a capa refaz o realce. Com o realce
// desligado, só as áreas borradas contam.
const editSignature = (edit, enhance) => (!enhance ? `blur:${JSON.stringify(blursOf(edit))}` : edit ? JSON.stringify([edit.analysis, edit.settings]) : 'auto');
// A versão tratada que vale agora: a realçada ou, com o realce desligado, a que só tem as áreas borradas.
const treatedFor = (photo, treated, enhance) => {
  const entry = treated[photo.url];
  return entry?.mode === (enhance ? 'full' : 'blur') ? entry : null;
};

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
  const [enhanceAvailable] = useState(photoEditorSupported);
  // Realçar começa desligado; liga com a capa guardada que estava realçada ou vindo do editor de fotos.
  const [enhance, setEnhance] = useState(false);
  const [enhanced, setEnhanced] = useState({}); // endereço da foto original → versão realçada { url, image, edited }
  const [enhancing, setEnhancing] = useState(() => new Set());
  const [enhanceFailed, setEnhanceFailed] = useState(() => new Set());
  const [editsVersion, setEditsVersion] = useState(0);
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
  const workerRef = useRef(null);
  const enhancedRef = useRef(new Map());
  const jobsRef = useRef(new Map());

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
  useEffect(() => { latestRef.current = { layout, layoutId, photos, frames: slotFrames, enhance, enhanced }; });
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

  // `realces`: versões realçadas por foto (na exportação vêm as mais novas, que podem não ter chegado ao estado).
  const coverFor = useCallback((id, realces = enhanced) => ({
    layout: id, values, showEntrada, showParcelas, tags, tagImages,
    photos: photos.map(photo => (photo ? treatedFor(photo, realces, enhance)?.image || photo.image : null)), frames: frames[id],
  }), [values, showEntrada, showParcelas, tags, tagImages, photos, frames, enhance, enhanced]);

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

  // ===== Realce das fotos =====
  const photoWorker = useCallback(() => {
    if (!workerRef.current) workerRef.current = createPhotoWorker();
    return workerRef.current;
  }, []);
  useEffect(() => {
    const realces = enhancedRef.current;
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      realces.forEach(entry => URL.revokeObjectURL(entry.url));
      realces.clear();
    };
  }, []);
  // Ajustes das fotos do imóvel (guardados nele). Mudanças feitas no editor de fotos aberto em outra aba chegam na
  // hora: as fotos da capa são realçadas de novo.
  const editsRef = useRef({ propertyId: '', map: new Map() });
  useEffect(() => onPhotoEditsChange((changedProperty, changes) => {
    if (changedProperty !== editsRef.current.propertyId) return;
    changes.forEach((entry, driveId) => editsRef.current.map.set(driveId, entry));
    setEditsVersion(version => version + 1);
  }), []);

  const markEnhancing = useCallback((url, busy) => setEnhancing(current => {
    if (current.has(url) === busy) return current;
    const next = new Set(current);
    if (busy) next.add(url); else next.delete(url);
    return next;
  }), []);
  const clearFailure = useCallback(url => setEnhanceFailed(current => (current.has(url) ? new Set([...current].filter(item => item !== url)) : current)), []);
  const dropEnhanced = useCallback(url => {
    const entry = enhancedRef.current.get(url);
    if (entry) {
      URL.revokeObjectURL(entry.url);
      enhancedRef.current.delete(url);
      setEnhanced(Object.fromEntries(enhancedRef.current));
    }
    jobsRef.current.delete(url);
    markEnhancing(url, false);
    clearFailure(url);
  }, [markEnhancing, clearFailure]);

  // Versão tratada de uma foto (a pronta, a que está sendo feita ou uma nova): realçada ou, com o realce desligado, só
  // com as áreas borradas. Resolve null se não der certo.
  const enhancePhoto = useCallback(photo => {
    const edit = photoEditFor(photo, editsRef.current.map);
    const signature = editSignature(edit, enhance);
    const done = enhancedRef.current.get(photo.url);
    if (done?.signature === signature) return Promise.resolve(done);
    const running = jobsRef.current.get(photo.url);
    if (running?.signature === signature) return running.promise;
    const job = { signature };
    job.promise = (async () => {
      const { blob } = await photoWorker().call('export', {
        blob: photo.blob, analysis: edit?.analysis || null, settings: edit?.settings || null, original: !enhance, maxSide: ENHANCE_SIZE, quality: 0.92,
      });
      const result = await photoFromBlob(blob, photo.name, photo.driveId);
      if (jobsRef.current.get(photo.url) !== job || !photosRef.current.includes(photo)) {
        URL.revokeObjectURL(result.url);
        return null;
      }
      const previous = enhancedRef.current.get(photo.url);
      if (previous) URL.revokeObjectURL(previous.url);
      const entry = { url: result.url, image: result.image, signature, mode: enhance ? 'full' : 'blur', edited: Boolean(edit && !isDefaultSettings(edit.settings, edit.analysis)) };
      enhancedRef.current.set(photo.url, entry);
      setEnhanced(Object.fromEntries(enhancedRef.current));
      clearFailure(photo.url);
      return entry;
    })().catch(error => {
      if (error?.code !== 'closed' && jobsRef.current.get(photo.url) === job) setEnhanceFailed(current => new Set(current).add(photo.url));
      return null;
    }).finally(() => {
      if (jobsRef.current.get(photo.url) !== job) return;
      jobsRef.current.delete(photo.url);
      markEnhancing(photo.url, false);
    });
    jobsRef.current.set(photo.url, job);
    markEnhancing(photo.url, true);
    return job.promise;
  }, [photoWorker, markEnhancing, clearFailure, enhance]);

  // Área borrada no editor (placa, rosto) vale na capa mesmo com o realce desligado: a capa é publicada.
  const hasBlurs = useCallback(photo => blursOf(photoEditFor(photo, editsRef.current.map)).length > 0, []);
  useEffect(() => {
    if (!enhanceAvailable) return;
    photos.forEach(photo => {
      if (!photo) return;
      if (enhance || hasBlurs(photo)) enhancePhoto(photo);
      else if (enhancedRef.current.get(photo.url)?.mode === 'blur') dropEnhanced(photo.url); // o borrado foi tirado no editor
    });
  }, [enhance, enhanceAvailable, photos, editsVersion, enhancePhoto, hasBlurs, dropEnhanced]);

  // Coloca uma foto num espaço. O enquadramento desse espaço volta ao centro nos dois layouts, a não ser que
  // venha o enquadramento guardado (`restored`: { sq, vt }).
  const placePhoto = useCallback((index, photo, restored = null) => {
    const previous = photosRef.current[index];
    const next = photosRef.current.map((item, position) => (position === index ? photo : item));
    photosRef.current = next;
    setPhotos(next);
    setFrames(currentFrames => Object.fromEntries(Object.entries(currentFrames).map(([id, list]) => [id, list.map((frame, position) => (position === index ? (restored?.[id] || emptyFrame()) : frame))])));
    if (previous && previous !== photo) {
      URL.revokeObjectURL(previous.url);
      dropEnhanced(previous.url);
    }
  }, [dropEnhanced]);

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
      const [drive, saved, photoEdits] = await Promise.all([
        loadDrivePhotos(details),
        fetchPropertyPostCover(details.id, { signal: controller.signal }).catch(() => null),
        fetchPropertyPhotoEdits(details.id, { signal: controller.signal }).then(photoEditMap).catch(error => {
          if (active && error?.name !== 'AbortError') toast.warning('Os ajustes do editor de fotos não carregaram.', { description: 'Se alguma foto tem área borrada, abra a capa de novo antes de publicar.' });
          return new Map();
        }),
      ]);
      if (!active) return;
      // Vindo do editor, o estado das fotos de lá vale mais que o guardado (a gravação pode não ter terminado).
      const handoff = takeCoverHandoff(propertyId);
      photoEditMap(handoff?.edits).forEach((entry, driveId) => photoEdits.set(driveId, entry));
      editsRef.current = { propertyId: String(details.id), map: photoEdits };
      setEditsVersion(version => version + 1);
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
        setEnhance(settings.enhance);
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
        setEnhance(false);
        setCaptionDraft(null);
        setPriceNotice(null);
      }
      setLoaded({
        key: propertyId, property: details, drive, error: '',
        saved: saved ? { updatedAt: saved.updatedAt, updatedByName: saved.updatedByName, restored: true } : null,
      });
      // Foto mandada pelo editor de fotos ("Criar capa com esta foto"): entra como principal e as outras seguem a capa guardada.
      const lead = handoff?.lead || null;
      if (lead) setEnhance(handoff.enhance !== false); // a foto vem com os ajustes do editor (ou sem edição, se lá saem as originais)
      if (lead?.kind === 'local') {
        photoFromBlob(lead.blob, lead.name, null, lead.edit).then(photo => { if (active) placePhoto(0, photo); }).catch(() => {});
        setActiveSlot(0);
      }
      if (!files.length) return; // sem fotos no Drive, as fotos já escolhidas ficam
      const savedIds = settings?.photos || [];
      const leadInFolder = lead?.kind === 'drive' && files.some(file => file.id === lead.driveId);
      const plan = leadInFolder ? planCoverPhotos(files, [lead.driveId, ...savedIds.filter(id => id && id !== lead.driveId)], MAX_PHOTOS)
        : lead?.kind === 'local' ? [null, ...planCoverPhotos(files, savedIds.slice(1), MAX_PHOTOS - 1)]
          : planCoverPhotos(files, savedIds, MAX_PHOTOS);
      if (leadInFolder) setActiveSlot(0);
      plan.forEach((item, index) => {
        if (lead?.kind === 'local' && index === 0) return;
        if (!item) { placePhoto(index, null); return; } // nada do imóvel anterior
        // O enquadramento guardado só volta para a mesma foto no mesmo espaço.
        const restored = item.saved && settings && settings.photos[index] === item.file.id ? { sq: settings.frames.sq[index], vt: settings.frames.vt[index] } : null;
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

  // Sem imóvel, a foto do computador mandada pelo editor de fotos entra como principal.
  useEffect(() => {
    if (propertyId) return;
    const handoff = takeCoverHandoff('');
    const lead = handoff?.lead;
    if (lead?.kind !== 'local') return;
    setEnhance(handoff.enhance !== false);
    photoFromBlob(lead.blob, lead.name, null, lead.edit).then(photo => placePhoto(0, photo)).catch(() => {});
    // A foto do editor só vale ao abrir a página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    const { layout: currentLayout, layoutId: id, photos: currentPhotos, enhanced: treated, enhance: on } = latestRef.current;
    const photo = currentPhotos[index];
    const image = photo && (treatedFor(photo, treated, on)?.image || photo.image); // a tratada pode estar cortada, com outro formato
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
      layoutId, values, showEntrada, showParcelas, tags, frames, caption: captionDraft, enhance,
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

  const renderLayout = (id, realces) => {
    const target = COVER_LAYOUTS[id];
    const canvas = document.createElement('canvas');
    canvas.width = target.outW;
    canvas.height = target.outH;
    drawPostCover(canvas.getContext('2d'), coverFor(id, realces));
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
      // Com o realce ligado, espera as fotos que ainda estão sendo realçadas (a que falhar entra como está).
      let realces = enhanced;
      const treat = photosRef.current.filter(photo => photo && (enhance || hasBlurs(photo)));
      if (treat.length && enhanceAvailable) {
        await Promise.all(treat.map(photo => enhancePhoto(photo)));
        realces = Object.fromEntries(enhancedRef.current);
      }
      // Foto com área borrada nunca sai como está.
      const exposed = photosRef.current.findIndex(photo => photo && hasBlurs(photo)
        && realces[photo.url]?.signature !== editSignature(photoEditFor(photo, editsRef.current.map), enhance));
      if (exposed >= 0) throw new Error(`A foto ${exposed + 1} tem uma área borrada que não pôde ser aplicada. Tente de novo ou troque a foto.`);
      const blobs = await Promise.all(ids.map(id => canvasToBlob(renderLayout(id, realces))));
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
        {!propertyId && <p className="text-xs text-gray-500">Escolha um imóvel para preencher cidade, bairro e valor, usar as fotos dele (pasta do Drive ou álbum do Google Fotos) e guardar a capa nele. Também dá para montar a capa sem imóvel, com fotos do computador.</p>}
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
            const realce = photo ? treatedFor(photo, enhanced, enhance) : null;
            const busy = Boolean(photo && enhancing.has(photo.url));
            return <button key={index} type="button" aria-pressed={selected} onClick={() => (selected || !photo ? pickFile(index) : setActiveSlot(index))}
              title={photo ? `Foto ${index + 1}: ${photo.name}. Clique de novo para trocar.` : `Escolher a foto ${index + 1}`}
              style={photo ? { backgroundImage: `url("${realce?.url || photo.url}")` } : undefined}
              className={`relative flex items-end overflow-hidden rounded-xl border-2 bg-slate-100 bg-cover bg-center p-2 text-left text-xs font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 ${slotCount === 1 ? 'min-h-16 items-center' : 'aspect-[4/3]'} ${selected ? 'border-[#C08C35] ring-2 ring-[#C08C35]' : 'border-slate-200 hover:border-slate-300'} ${photo ? 'text-white [text-shadow:0_1px_3px_rgba(0,0,0,.8)]' : 'text-gray-500'}`}>
              {loadingSlots.has(index) && <span className="absolute inset-0 grid place-items-center bg-white/60"><LoaderCircle className="h-5 w-5 text-primary motion-safe:animate-spin" aria-hidden="true" /></span>}
              {!loadingSlots.has(index) && (busy || realce?.edited) && <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/55 text-[#fff]" title={busy ? 'Realçando a foto…' : 'Com ajustes feitos no editor de fotos'}>
                {busy ? <LoaderCircle className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" /> : <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
              </span>}
              <span className="relative">{slotCount === 1 ? 'Foto principal' : `Foto ${index + 1}${index === 0 ? ' · principal' : ''}`}<span className="sr-only">{busy ? ', realçando' : realce?.edited ? ', com ajustes feitos no editor de fotos' : ''}</span></span>
            </button>;
          })}
        </div>
        {driveFiles.length > 0 && <Button variant="primarySoft" className="w-full" onClick={() => setPickerOpen(true)}>
          <Images className="h-4 w-4" aria-hidden="true" />Escolher fotos {photoSourceNames(property?.driveFolderUrl).from} ({driveFiles.length})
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
        {enhanceAvailable && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-start gap-3">
            <WandSparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p id={fieldId('realce')} className="text-sm font-bold text-gray-900">Realçar as fotos</p>
              <p id={fieldId('realce-status')} className="mt-0.5 text-xs leading-5 text-gray-500" aria-live="polite">{enhanceStatusText({ enhance, photos, enhancing, enhanced, failed: enhanceFailed })}</p>
            </div>
            <button type="button" role="switch" aria-checked={enhance} aria-labelledby={fieldId('realce')} aria-describedby={fieldId('realce-status')} onClick={() => setEnhance(on => !on)}
              className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 ${enhance ? 'bg-[#315B78]' : 'bg-slate-300'}`}>
              <span aria-hidden="true" className={`inline-block h-5 w-5 rounded-full bg-[#fff] shadow transition-transform ${enhance ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
            </button>
          </div>
          {enhance && propertyId && photos[slot]?.driveId && <Link to={`/editor-fotos?imovel=${encodeURIComponent(propertyId)}&foto=${encodeURIComponent(photos[slot].driveId)}`} target="_blank" rel="noopener"
            className="mt-2 ml-7 inline-flex min-h-8 items-center gap-1.5 text-xs font-bold text-primary hover:underline">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />Ajustar {slotCount === 1 ? 'a foto' : `a foto ${slot + 1}`} no editor de fotos<span className="sr-only"> (abre em outra aba; a capa se atualiza sozinha)</span>
          </Link>}
        </div>}
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={event => applyLocalFile(event.target.files?.[0], pendingSlotRef.current)} />
        {localPhotoInUse && <p className="text-xs text-gray-500">Fotos do computador não ficam guardadas no imóvel: {property.driveFolderUrl ? `ao reabrir a capa, entram as fotos ${photoSourceNames(property.driveFolderUrl).from}.` : 'ao reabrir a capa, escolha-as de novo.'}</p>}
        {property && photoSourceNotice(drive.status, property.driveFolderUrl) && <div role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <FolderOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            {photoSourceNotice(drive.status, property.driveFolderUrl, 'use fotos do computador')}{drive.status === 'error' && drive.message ? ` ${drive.message}` : ''}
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

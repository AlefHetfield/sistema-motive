// O estado de uma capa enquanto é montada: textos, selos, quais fotos entram e como cada uma está enquadrada. Uma foto é
// só uma chave: o ID do Drive ou `local:N` (do computador, que nunca é gravada no imóvel). As imagens ficam em
// useCoverPhotos; assim desfazer e refazer guardam pouca coisa.
import { COVER_LAYOUTS, clampFrame, emptyFrame, formatCoverPrice, planCoverPhotos, propertyCoverValues, tidyMoneyValue } from './postCover.js';
import { CAROUSEL_START, MAX_CAROUSEL_PHOTOS, PAGE_SLOT } from './postCoverCarousel.js';

export const CAROUSEL = 'ca';
export const SLOTS = 3;
export const COVER_FORMATS = [
  { id: 'sq', label: 'Quadrado', size: '1080 × 1080', use: 'Feed' },
  { id: 'pt', label: 'Retrato', size: '1080 × 1350', use: 'Feed, ocupa mais tela' },
  { id: 'vt', label: 'Vertical', size: '1080 × 1920', use: 'Stories e status' },
  { id: CAROUSEL, label: 'Carrossel', size: '1080 × 1350', use: 'Feed, várias fotos' },
];
// O carrossel começa pela capa retrato.
export const layoutOf = format => COVER_LAYOUTS[format === CAROUSEL ? 'pt' : format] || COVER_LAYOUTS.sq;
export const isLocalKey = key => String(key || '').startsWith('local:');

/** Os textos da arte e como cada um se chama na tela. */
export const COVER_TEXTS = { entrada: 'Entrada', parcelas: 'Parcelas', cidade: 'Cidade', bairro: 'Bairro ou nome do imóvel', preco: 'Valor do imóvel', botao: 'Botão' };
const DEFAULT_VALUES = Object.freeze({ entrada: '', parcelas: '', cidade: '', bairro: '', preco: '', botao: 'Saiba mais' });
const emptyFrames = () => Object.fromEntries(Object.values(COVER_LAYOUTS).map(layout => [layout.id, layout.slots.map(emptyFrame)]));

export const emptyDesign = () => ({
  format: 'sq', values: { ...DEFAULT_VALUES }, showEntrada: true, showParcelas: true, tags: {},
  slots: Array(SLOTS).fill(null), frames: emptyFrames(), enhance: false,
  caption: null, captionStyle: 'completa', // caption nulo: legenda automática
  pages: null, closing: true, // pages nulo: o carrossel ainda não foi aberto
});

const tidyValues = values => {
  const known = Object.fromEntries(Object.keys(DEFAULT_VALUES).map(key => [key, typeof values?.[key] === 'string' ? values[key] : DEFAULT_VALUES[key]]));
  return { ...known, entrada: tidyMoneyValue(known.entrada), parcelas: tidyMoneyValue(known.parcelas) };
};

/** Capa sem imóvel: volta com os textos e selos da última (guardados neste navegador). */
export function designFromDraft(draft) {
  const design = emptyDesign();
  if (!draft || typeof draft !== 'object') return design;
  return {
    ...design,
    format: COVER_FORMATS.some(format => format.id === draft.layoutId && format.id !== CAROUSEL) ? draft.layoutId : 'sq',
    values: tidyValues(draft.values),
    showEntrada: draft.showEntrada !== false, showParcelas: draft.showParcelas !== false,
    tags: Object.fromEntries(Object.entries(draft.tags || {}).filter(([, on]) => on === true)),
  };
}

/**
 * Capa de um imóvel. Com capa guardada, ela volta como estava, com o valor de agora se o preço mudou (`price` conta a
 * mudança); senão, os textos vêm do cadastro. `lead`: a foto mandada pelo editor de fotos, que entra como principal.
 */
export function designForProperty({ property, files = [], photosFailed = false, settings = null, lead = null }) {
  const design = emptyDesign();
  let price = null;
  if (settings) {
    const changed = Number(settings.propertyPrice) > 0 && Number(property.price) > 0 && settings.propertyPrice !== property.price;
    const old = settings.values.preco;
    const preco = changed ? formatCoverPrice(property.price) : old;
    // Legenda editada à mão: o valor antigo escrito nela também passa a ser o novo.
    const caption = changed && settings.caption && old ? settings.caption.replaceAll(`R$ ${old}`, `R$ ${preco}`) : settings.caption;
    Object.assign(design, {
      format: settings.layoutId, values: { ...tidyValues(settings.values), preco }, showEntrada: settings.showEntrada, showParcelas: settings.showParcelas,
      tags: { ...settings.tags }, enhance: settings.enhance, caption, captionStyle: settings.captionStyle || 'completa', closing: settings.carousel?.closing !== false,
    });
    if (changed) {
      price = {
        from: old || formatCoverPrice(settings.propertyPrice), to: preco, dropped: property.price < settings.propertyPrice,
        captionOutdated: caption !== null && !caption.includes(`R$ ${preco}`),
      };
    }
  } else design.values = { ...design.values, ...propertyCoverValues(property) };

  const savedIds = settings?.photos || [];
  const known = new Set(files.map(file => file.id));
  if (photosFailed) design.slots = design.slots.map((_, index) => savedIds[index] || null); // sem a lista, as fotos guardadas continuam valendo
  else {
    const leadId = lead && !isLocalKey(lead) && known.has(lead) ? lead : null;
    const plan = leadId ? planCoverPhotos(files, [leadId, ...savedIds.filter(id => id && id !== leadId)], SLOTS)
      : isLocalKey(lead) ? [null, ...planCoverPhotos(files, savedIds.slice(1), SLOTS - 1)]
        : planCoverPhotos(files, savedIds, SLOTS);
    design.slots = plan.map(item => item?.file.id || null);
  }
  if (isLocalKey(lead)) design.slots[0] = lead;
  // O enquadramento guardado só volta para a mesma foto no mesmo espaço.
  if (settings) {
    design.frames = Object.fromEntries(Object.entries(design.frames).map(([id, list]) => [id, list.map((frame, index) => (
      design.slots[index] && design.slots[index] === savedIds[index] ? settings.frames?.[id]?.[index] || frame : frame))]));
  }
  const pages = settings?.carousel?.pages;
  if (pages) design.pages = pages.filter(page => photosFailed || known.has(page.id)).map(({ id, label, frame }) => ({ key: id, label, frame }));
  return { design, price };
}

/** O que fica guardado no imóvel (a API confere de novo). */
export const settingsOf = (design, property) => ({
  layoutId: design.format, values: design.values, showEntrada: design.showEntrada, showParcelas: design.showParcelas, tags: design.tags,
  frames: design.frames, enhance: design.enhance, caption: design.caption, captionStyle: design.captionStyle,
  photos: design.slots.map(key => (key && !isLocalKey(key) ? key : null)), propertyPrice: property.price ?? null,
  carousel: {
    closing: design.closing,
    pages: design.pages && design.pages.filter(page => !isLocalKey(page.key)).map(({ key, label, frame }) => ({ id: key, label, frame })),
  },
});

/** As fotos que o formato aberto usa. */
export const keysInUse = (design, format = design.format) => [...new Set([
  ...design.slots.slice(0, layoutOf(format).slots.length), ...(format === CAROUSEL ? (design.pages || []).map(page => page.key) : []),
])].filter(Boolean);

// ===== Mudanças: cada uma recebe a capa e devolve outra =====

/** Foto num espaço da capa. Se ela já está em outro espaço, as duas trocam de lugar. */
export function putPhoto(design, index, key) {
  const from = key ? design.slots.indexOf(key) : -1;
  if (from === index) return design;
  const slots = design.slots.map((current, position) => (position === index ? key : position === from ? design.slots[index] : current));
  const moved = position => position === index || position === from;
  return { ...design, slots, frames: Object.fromEntries(Object.entries(design.frames).map(([id, list]) => [id, list.map((frame, position) => (moved(position) ? emptyFrame() : frame))])) };
}

export const frameSlot = (design, index, image, change) => {
  const layout = layoutOf(design.format);
  return { ...design, frames: { ...design.frames, [layout.id]: design.frames[layout.id].map((frame, position) => (position === index ? clampFrame(layout.slots[index], image, change(frame)) : frame)) } };
};

/** O carrossel aberto pela primeira vez já vem com as próximas fotos do anúncio, com o cômodo marcado no editor de fotos. */
export const startCarousel = (design, files) => (design.pages ? design : {
  ...design, pages: files.filter(file => file.id !== design.slots[0]).slice(0, CAROUSEL_START).map(file => ({ key: file.id, label: file.room || '', frame: emptyFrame() })),
});

/** Põe ou tira a foto do carrossel. `label`: o nome com que ela entra. */
export function togglePage(design, key, label = '') {
  const pages = design.pages || [];
  if (pages.some(page => page.key === key)) return { ...design, pages: pages.filter(page => page.key !== key) };
  return pages.length >= MAX_CAROUSEL_PHOTOS ? design : { ...design, pages: [...pages, { key, label, frame: emptyFrame() }] };
}
export const editPage = (design, key, change) => ({ ...design, pages: design.pages.map(page => (page.key === key ? { ...page, ...change } : page)) });
export const framePage = (design, key, image, change) => ({ ...design, pages: design.pages.map(page => (page.key === key ? { ...page, frame: clampFrame(PAGE_SLOT, image, change(page.frame)) } : page)) });
export function movePage(design, key, step) {
  const from = design.pages.findIndex(page => page.key === key), to = from + step;
  if (from < 0 || to < 0 || to >= design.pages.length) return design;
  const pages = [...design.pages];
  pages.splice(to, 0, ...pages.splice(from, 1));
  return { ...design, pages };
}

// ===== Como o Instagram mostra =====
// Partes da arte que ficam escondidas, em % do formato. Perfil: a grade é 3:4 e corta os lados do quadrado e do retrato.
// Stories: em cima ficam o nome da conta e, embaixo, a resposta.
export function instagramGuides(format) {
  if (format === 'vt') return [{ left: 0, top: 0, width: 100, height: 13, label: 'Nome da conta' }, { left: 0, top: 82.3, width: 100, height: 17.7, label: 'Campo de resposta' }];
  const { outW, outH } = layoutOf(format);
  const side = Math.round((1 - outH * 3 / 4 / outW) * 500) / 10;
  return [{ left: 0, top: 0, width: side, height: 100, label: '' }, { left: 100 - side, top: 0, width: side, height: 100, label: '' }];
}

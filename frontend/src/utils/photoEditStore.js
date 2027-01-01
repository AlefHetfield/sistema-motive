// Ajustes das fotos do Drive guardados no imóvel (no servidor), valendo para toda a equipe: o editor grava; a capa
// de post e "Baixar realçadas" usam. Entre as abas deste navegador o aviso é imediato (BroadcastChannel), antes
// mesmo de gravar, para a capa aberta em outra aba acompanhar o editor ao vivo.
// Fotos do computador não têm ID estável: só passam do editor para a capa na mesma aba (handPhotoToCover).
import { defaultSettings, isCurrentAnalysis, sanitizeAnalysis, sanitizeSettings } from './photoEnhance.js';

// Lista da API → Map driveId → { analysis, settings (null = automático), updatedAt, updatedByName }. O que não
// serve (análise estragada) fica de fora, e a foto é analisada de novo.
export function photoEditMap(list) {
  const map = new Map();
  (Array.isArray(list) ? list : []).forEach(item => {
    const analysis = sanitizeAnalysis(item?.analysis);
    if (!analysis || typeof item.driveId !== 'string' || !item.driveId) return;
    map.set(item.driveId, {
      analysis,
      settings: item.settings ? sanitizeSettings(item.settings, analysis) : null,
      updatedAt: item.updatedAt || null,
      updatedByName: item.updatedByName || '',
    });
  });
  return map;
}

// Como tratar a foto: o ajuste guardado, ou o automático sobre a análise guardada. null: foto ainda não analisada.
// Análise de uma versão anterior das contas não vale mais: vai sem análise (quem trata a foto analisa de novo),
// mas com o ajuste que a pessoa fez, se houver.
export function editFor(entry) {
  if (!entry) return null;
  if (!isCurrentAnalysis(entry.analysis)) return entry.settings ? { analysis: null, settings: entry.settings } : null;
  return { analysis: entry.analysis, settings: entry.settings || defaultSettings(entry.analysis) };
}

// A foto precisa ser analisada (de novo): sem análise guardada, ou com a de uma versão anterior.
export const needsAnalysis = entry => !isCurrentAnalysis(entry?.analysis);

// Lado maior da foto original, pelo que a pasta do Drive informa (a saúde da foto usa).
export const driveLongSide = file => {
  const { width, height } = file?.imageMediaMetadata || {};
  const side = Math.max(Number(width) || 0, Number(height) || 0);
  return side > 0 ? side : null;
};
// Largura ÷ altura, para a foto já entrar na tela no formato certo. O Drive dá as medidas antes de girar (rotation: quartos de volta).
export const driveAspect = file => {
  const { width, height, rotation } = file?.imageMediaMetadata || {};
  if (!(Number(width) > 0) || !(Number(height) > 0)) return null;
  return Number(rotation) % 2 ? height / width : width / height;
};

// ===== Aviso entre abas =====
const CHANNEL = 'motive:editor-fotos';
let sender;
const senderChannel = () => {
  if (sender === undefined) sender = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
  return sender;
};

// edits: [{ driveId, analysis, settings }] que acabaram de mudar no editor.
export function announcePhotoEdits(propertyId, edits) {
  if (!edits.length) return;
  senderChannel()?.postMessage({ type: 'edits', propertyId: String(propertyId), edits });
}

// listener(propertyId, Map com as fotos que mudaram). Devolve a função que para de ouvir.
export function onPhotoEditsChange(listener) {
  if (typeof BroadcastChannel !== 'function') return () => {};
  const receiver = new BroadcastChannel(CHANNEL);
  receiver.onmessage = ({ data }) => {
    if (data?.type === 'edits' && typeof data.propertyId === 'string') listener(data.propertyId, photoEditMap(data.edits));
  };
  return () => receiver.close();
}

// ===== Do editor para a capa =====
// A foto aberta no editor vira a foto principal da capa. Vale uma vez, só para o mesmo imóvel (ou sem imóvel).
let coverHandoff = null;

// payload: { propertyId, lead: { kind: 'drive', driveId } | { kind: 'local', blob, name, edit } }
export const handPhotoToCover = payload => { coverHandoff = payload ? { ...payload, propertyId: String(payload.propertyId || '') } : null; };

// Consome o pedido de qualquer jeito: um pedido de outro imóvel não pode aparecer numa capa aberta depois.
export function takeCoverHandoff(propertyId) {
  const handoff = coverHandoff;
  coverHandoff = null;
  return handoff && handoff.propertyId === String(propertyId || '') ? handoff : null;
}

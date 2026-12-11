// Análise e ajustes das fotos do Drive de um imóvel, feitos no editor de fotos. Vêm do navegador, então tudo é
// conferido aqui com as mesmas regras do editor (frontend/src/utils/photoEnhance.js). A foto do Drive não muda.
import { isDefaultSettings, photoHealth, sanitizeAnalysis, sanitizeSettings } from '../frontend/src/utils/photoEnhance.js';

export const MAX_PHOTO_EDITS = 300; // fotos por pedido
const DRIVE_ID = /^[A-Za-z0-9_-]{1,200}$/;

// { driveId, analysis, settings? } → dados da linha, ou null se a entrada não serve.
// Sem `settings`: só a análise (os ajustes guardados não mudam). `settings` nulo ou igual ao automático: automático.
export function photoEditRow(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  if (typeof entry.driveId !== 'string' || !DRIVE_ID.test(entry.driveId)) return null;
  const analysis = sanitizeAnalysis(entry.analysis);
  if (!analysis) return null;
  const health = photoHealth(analysis);
  const row = { driveFileId: entry.driveId, analysis, grade: health.grade, reasons: health.redo };
  if (Object.hasOwn(entry, 'settings')) {
    const settings = entry.settings === null ? null : sanitizeSettings(entry.settings, analysis);
    if (entry.settings !== null && !settings) return null;
    row.settings = settings && !isDefaultSettings(settings, analysis) ? settings : null;
  }
  return row;
}

// Versão das contas de uma análise guardada (0: análise que não serve).
export const analysisVersion = analysis => sanitizeAnalysis(analysis)?.version || 0;

// Como a foto volta para o navegador. Quem ajustou só aparece quando há ajuste.
export function photoEditResponse(record) {
  const analysis = sanitizeAnalysis(record?.analysis);
  if (!analysis) return null;
  const settings = record.settings ? sanitizeSettings(record.settings, analysis) : null;
  return {
    driveId: record.driveFileId,
    analysis,
    settings,
    updatedAt: settings ? record.updatedAt : null,
    updatedByName: settings ? record.updatedByName || '' : '',
  };
}

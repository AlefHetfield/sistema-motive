// Estilos prontos do editor: um acabamento por cima do automático de cada foto. Mudam só luz e cor; giro, corte e
// retoques continuam como estão.
import { ADJUSTMENTS, defaultSettings } from './photoEnhance.js';

// `add`: quanto soma ao automático da foto em cada controle.
export const PHOTO_STYLES = Object.freeze([
  { id: 'natural', label: 'Natural', hint: 'O automático, fiel ao lugar', add: {} },
  { id: 'claro', label: 'Claro', hint: 'Mais luz e sombras abertas', add: { exp: 0.25, sh: 0.2, con: -0.04 } },
  { id: 'acolhedor', label: 'Acolhedor', hint: 'Luz quente de fim de tarde', add: { exp: 0.05, temp: 0.35, vib: 0.05 } },
  { id: 'vivo', label: 'Vivo', hint: 'Céu, jardim e piscina com mais cor', add: { con: 0.08, clar: 0.12, vib: 0.35 } },
  { id: 'neutro', label: 'Neutro', hint: 'Paredes brancas e cor contida', add: { exp: 0.1, temp: -0.2, hl: 0.1, vib: -0.2 } },
]);
// O que um estilo define. A intensidade volta a 100%, para o estilo aparecer como na miniatura.
const TOUCHED = ['amt', 'exp', 'con', 'clar', 'sh', 'hl', 'temp', 'tint', 'vib', 'sharp'];
const limits = new Map(ADJUSTMENTS.map(item => [item.id, item]));
const valueOf = (base, style, id) => {
  const { min, max } = limits.get(id);
  return Math.round(Math.min(max, Math.max(min, base.adjust[id] + (style.add[id] || 0))) * 1e6) / 1e6;
};

export function applyStyle(settings, analysis, styleId) {
  const style = PHOTO_STYLES.find(item => item.id === styleId) || PHOTO_STYLES[0];
  const base = defaultSettings(analysis);
  return {
    ...settings,
    steps: { ...settings.steps, bright: true, win: true, wb: true },
    adjust: { ...settings.adjust, ...Object.fromEntries(TOUCHED.map(id => [id, valueOf(base, style, id)])) },
  };
}

/** O estilo em que a foto está, ou '' se alguém mexeu na luz ou na cor à mão. */
export function styleOf(settings, analysis) {
  if (!settings?.steps.bright || !settings.steps.win || !settings.steps.wb) return '';
  const base = defaultSettings(analysis);
  return PHOTO_STYLES.find(style => TOUCHED.every(id => Math.abs(settings.adjust[id] - valueOf(base, style, id)) < 1e-6))?.id || '';
}

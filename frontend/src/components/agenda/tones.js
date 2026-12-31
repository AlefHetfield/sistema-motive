import { eventCategoryIndex } from '../../utils/calendarEventTypes';

// Uma cor por tipo, na ordem visita, captação, engenharia, folga, outros. No escuro, o fundo é a cor do tipo já
// misturada ao fundo da tela, para o texto continuar legível. `band` é o ponto sobre a faixa azul.
export const TONES = [
  { dot: 'bg-evento-azul-500', band: 'bg-evento-azul-400', soft: 'bg-evento-azul-50 dark:!bg-[#1e3f53]', text: 'text-evento-azul-900 dark:!text-evento-azul-50' },
  { dot: 'bg-evento-verde-500', band: 'bg-evento-verde-400', soft: 'bg-evento-verde-50 dark:!bg-[#1d4343]', text: 'text-evento-verde-900 dark:!text-evento-verde-50' },
  { dot: 'bg-evento-ambar-500', band: 'bg-evento-ambar-400', soft: 'bg-evento-ambar-50 dark:!bg-[#3d3f31]', text: 'text-evento-ambar-900 dark:!text-evento-ambar-50' },
  { dot: 'bg-evento-roxo-500', band: 'bg-evento-roxo-400', soft: 'bg-evento-roxo-50 dark:!bg-[#303753]', text: 'text-evento-roxo-900 dark:!text-evento-roxo-50' },
  { dot: 'bg-slate-400', band: 'bg-[#bec5cc]', soft: 'bg-slate-100 dark:!bg-[#2d3b48]', text: 'text-slate-800 dark:!text-slate-100' },
];
// O que já passou fica cinza; só a barra (ou o ponto) guarda, mais clara, a cor do tipo.
const PAST = 'bg-slate-100 text-slate-600 dark:!bg-[#1f2d3b] dark:!text-[#92a5b7]';

export const toneOf = event => TONES[eventCategoryIndex(event)];
export const faceOf = (event, past) => (past ? PAST : `${toneOf(event).soft} ${toneOf(event).text}`);

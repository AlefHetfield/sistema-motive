// Tipos de compromisso da agenda, na ordem usada para as cores: visita, captação, engenharia, folga, outro.
// Usado pela tela de Agenda e pelo quadro "Agenda de hoje" do Dashboard.
export const CALENDAR_TYPE_ORDER = ['visita', 'captacao', 'engenharia', 'folga', 'outro'];
export const CALENDAR_TYPE_LABELS = ['Visita', 'Captação', 'Engenharia', 'Folga', 'Outro'];
export const CALENDAR_TYPE_DOTS = ['bg-evento-azul-500', 'bg-evento-verde-500', 'bg-evento-ambar-500', 'bg-evento-roxo-500', 'bg-slate-400'];

// Posição do tipo do compromisso. O tipo gravado pelo sistema vale mais que o título; eventos antigos seguem pelo título.
export const eventCategoryIndex = event => {
  const stored = CALENDAR_TYPE_ORDER.indexOf(event.eventType);
  if (stored >= 0) return stored;
  const normalized = String(event.title || '').toLocaleLowerCase('pt-BR');
  if (normalized.includes('visita')) return 0;
  if (normalized.includes('engenharia')) return 2;
  if (normalized.includes('capta')) return 1;
  if (normalized.includes('folga')) return 3;
  return 4;
};

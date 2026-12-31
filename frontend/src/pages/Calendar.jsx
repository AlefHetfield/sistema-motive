import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  ExternalLink,
  FileText,
  House,
  ImageIcon,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import Button from '../components/ui/Button';
import FancySelect from '../components/FancySelect';
import useDialog from '../components/ui/useDialog';
import useMobileLayout from '../hooks/useMobileLayout';
import { clientInitials } from '../utils/clientAvatar';
import { eventCategoryIndex } from '../utils/calendarEventTypes';
import { brokerDirectory, brokerKey, eventBroker, eventEnd, eventStart, findConflicts, isAllDay, isTimeExemptEvent, tooClose } from '../utils/calendarRules';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarBrokers,
  fetchCalendarEvents,
  fetchCalendarStatus,
  fetchProperties,
  fetchPropertySitePreview,
  propertyDriveImageUrl,
  updateCalendarEvent,
} from '../services/api';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const inputClass = 'h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10';

const dateKey = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseDateKey = value => {
  const [year, month, day] = String(value || '').split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
};

const addDays = (date, amount) => {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
};

const localDateTimeValue = value => {
  if (!value) return '';
  const date = new Date(value);
  return `${dateKey(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const SHORT_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const sentenceCase = text => text ? `${text.charAt(0).toLocaleUpperCase('pt-BR')}${text.slice(1)}` : '';
// "Quarta-feira, 2 de dezembro": só a primeira letra em maiúscula.
const longDayLabel = day => sentenceCase(day.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
const countLabel = count => `${count} ${count === 1 ? 'compromisso' : 'compromissos'}`;
// "29 nov – 5 dez 2026", "6 – 12 dez 2026" ou "27 dez 2026 – 2 jan 2027".
const weekRangeTitle = (first, last) => {
  const sameYear = first.getFullYear() === last.getFullYear();
  const sameMonth = sameYear && first.getMonth() === last.getMonth();
  const start = sameMonth ? `${first.getDate()}` : `${first.getDate()} ${SHORT_MONTHS[first.getMonth()]}${sameYear ? '' : ` ${first.getFullYear()}`}`;
  return `${start} – ${last.getDate()} ${SHORT_MONTHS[last.getMonth()]} ${last.getFullYear()}`;
};

// Sugestão de início para um novo compromisso: nunca no passado e dentro do horário de visitas.
const VISIT_FIRST_HOUR = 9;
const VISIT_LAST_HOUR = 19;
const suggestedVisitStart = (day, now = new Date()) => {
  const todayKey = dateKey(now);
  const chosenKey = day ? dateKey(day) : todayKey;
  const firstSlot = `${String(VISIT_FIRST_HOUR).padStart(2, '0')}:00`;
  if (chosenKey !== todayKey) return { date: chosenKey, time: firstSlot };
  const nextHour = Math.max(now.getHours() + 1, VISIT_FIRST_HOUR);
  if (nextHour > VISIT_LAST_HOUR) return { date: dateKey(addDays(parseDateKey(todayKey), 1)), time: firstSlot };
  return { date: todayKey, time: `${String(nextHour).padStart(2, '0')}:00` };
};

const isPastEvent = event => eventEnd(event).getTime() <= Date.now();

const eventOccursOn = (event, day) => {
  const dayStart = parseDateKey(dateKey(day));
  const dayEnd = addDays(dayStart, 1);
  return eventStart(event) < dayEnd && eventEnd(event) > dayStart;
};

const eventTime = event => isAllDay(event)
  ? 'Dia inteiro'
  : eventStart(event).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const upcomingDateLabel = key => {
  const day = parseDateKey(key);
  const today = parseDateKey(dateKey(new Date()));
  const difference = Math.round((day - today) / (24 * 60 * 60 * 1000));
  const calendarDate = day.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');
  if (difference === 0) return `Hoje, ${calendarDate}`;
  if (difference === 1) return `Amanhã, ${calendarDate}`;
  const weekday = day.toLocaleDateString('pt-BR', { weekday: 'long' });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${calendarDate}`;
};

// Tipos do formulário. "person" é o rótulo da pessoa envolvida; "auto" diz se o título é montado sozinho.
const EVENT_TYPES = [
  { value: 'visita', label: 'Visita', category: 0, person: 'Cliente', auto: true },
  { value: 'captacao', label: 'Captação', category: 1, person: 'Proprietário', auto: true },
  { value: 'engenharia', label: 'Engenharia', category: 2, person: 'Cliente', auto: true },
  { value: 'folga', label: 'Folga', category: 3, person: '', auto: true },
  { value: 'outro', label: 'Outro', category: 4, person: 'Cliente', auto: false },
];
const eventTypeInfo = value => EVENT_TYPES.find(type => type.value === value) || EVENT_TYPES[0];


// Uma cor por tipo, em três intensidades: forte no ponto e na barra, clara no fundo, escura no texto.
// No escuro, o fundo é a cor do tipo já misturada ao fundo da tela (sólido: blocos sobrepostos não deixam o texto vazar).
// Ordem: visita, captação, engenharia, folga, outros.
// "ring" contorna as iniciais do corretor no mês.
const TYPE_PALETTE = [
  { dot: 'bg-evento-azul-500', ring: 'ring-evento-azul-400', bar: 'border-l-evento-azul-500 dark:!border-l-evento-azul-400', pastBar: 'border-l-evento-azul-300 dark:!border-l-evento-azul-600', soft: 'bg-evento-azul-50 dark:!bg-[#1e3f53]', text: 'text-evento-azul-900 dark:!text-evento-azul-50' },
  { dot: 'bg-evento-verde-500', ring: 'ring-evento-verde-400', bar: 'border-l-evento-verde-500 dark:!border-l-evento-verde-400', pastBar: 'border-l-evento-verde-300 dark:!border-l-evento-verde-600', soft: 'bg-evento-verde-50 dark:!bg-[#1d4343]', text: 'text-evento-verde-900 dark:!text-evento-verde-50' },
  { dot: 'bg-evento-ambar-500', ring: 'ring-evento-ambar-400', bar: 'border-l-evento-ambar-500 dark:!border-l-evento-ambar-400', pastBar: 'border-l-evento-ambar-300 dark:!border-l-evento-ambar-600', soft: 'bg-evento-ambar-50 dark:!bg-[#3d3f31]', text: 'text-evento-ambar-900 dark:!text-evento-ambar-50' },
  { dot: 'bg-evento-roxo-500', ring: 'ring-evento-roxo-400', bar: 'border-l-evento-roxo-500 dark:!border-l-evento-roxo-400', pastBar: 'border-l-evento-roxo-300 dark:!border-l-evento-roxo-600', soft: 'bg-evento-roxo-50 dark:!bg-[#303753]', text: 'text-evento-roxo-900 dark:!text-evento-roxo-50' },
  { dot: 'bg-slate-400', ring: 'ring-slate-400', bar: 'border-l-slate-400 dark:!border-l-slate-400', pastBar: 'border-l-slate-300 dark:!border-l-slate-600', soft: 'bg-slate-100 dark:!bg-[#2d3b48]', text: 'text-slate-800 dark:!text-slate-100' },
];
// Passado: cinza e legível nos dois temas; a barra à esquerda mantém, mais clara, a cor do tipo.
const PAST_EVENT_TONE = 'bg-slate-50 text-slate-500 dark:!bg-[#1f2d3b] dark:!text-slate-400';

// Cartões e blocos: fundo claro da cor do tipo e barra fina à esquerda, sem borda em volta nem sombra.
const eventTone = event => {
  const tone = TYPE_PALETTE[eventCategoryIndex(event)];
  return isPastEvent(event)
    ? `border-l-[3px] ${PAST_EVENT_TONE} ${tone.pastBar}`
    : `border-l-[3px] ${tone.bar} ${tone.soft} ${tone.text}`;
};

const EVENT_LEGEND = ['Visita', 'Captação', 'Engenharia', 'Folga', 'Outros'].map((label, index) => ({ label, color: TYPE_PALETTE[index].dot }));

const formatPropertyPrice = value => Number.isFinite(Number(value))
  ? new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(Number(value))
  : 'Valor não informado';
const cleanPropertyTitle = value => String(value || '')
  .replace(/^\s*\d+(?:[.,]\d+)?\s*[-–]\s*/i, '')
  .replace(/\s*[-–]\s*\d+\s*(?:dorm(?:it[oó]rios?)?|quartos?).*$/i, '')
  .replace(/\s*,?\s*R\$\s*[\d.\s]+(?:,\d{2})?\s*$/i, '')
  .replace(/\s+/g, ' ')
  .trim();
const propertyVisitLocation = property => {
  const type = String(property?.propertyType || '').toLocaleLowerCase('pt-BR');
  const condominium = cleanPropertyTitle(property?.title);
  const neighborhood = String(property?.neighborhood || '').trim();
  const condominiumClues = [property?.title, property?.address, property?.description, property?.additionalInformation]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('pt-BR');
  const isCondominium = type.includes('apartamento')
    || type.includes('condom')
    || /condom[ií]nio|\bcond\b/.test(condominiumClues);
  return isCondominium ? condominium || neighborhood : neighborhood || condominium;
};
const propertyLabel = property => [
  property.code || property.propertyType || 'Imóvel',
  propertyVisitLocation(property) || 'Bairro/condomínio não informado',
  String(property.ownerName || '').trim(),
  formatPropertyPrice(property.price),
].filter(Boolean).join(' - ');
// Título montado pelo tipo: "Visita - Residencial X - Ana - (Bia)", "Folga Bia". "Outro" é escrito à mão (null).
const autoEventTitle = ({ eventType, clientName = '', brokerName = '' }, property) => {
  const type = eventTypeInfo(eventType);
  const broker = String(brokerName).trim();
  if (type.value === 'folga') return ['Folga', broker].filter(Boolean).join(' ');
  if (!type.auto) return null;
  return [type.label, propertyVisitLocation(property), String(clientName).trim(), broker ? `(${broker})` : ''].filter(Boolean).join(' - ');
};
const TITLE_TYPE_PREFIX = /^\s*(?:visita|capta[çc][ãa]o|engenharia|folga)(?=$|[\s\-–:])\s*(?:[-–:]\s*)?/i;
// Título escrito à mão: ao trocar o tipo, troca só a palavra do começo.
const swapTitleType = (title, eventType) => {
  if (!TITLE_TYPE_PREFIX.test(title)) return title;
  const rest = title.replace(TITLE_TYPE_PREFIX, '').trim();
  const type = eventTypeInfo(eventType);
  if (type.value === 'outro') return rest || title;
  if (!rest) return type.label;
  return type.value === 'folga' ? `${type.label} ${rest}` : `${type.label} - ${rest}`;
};
const visitTitleDetails = (event, property) => {
  if (event?.clientName || event?.brokerName) {
    return { clientName: event.clientName || '', brokerName: event.brokerName || '' };
  }

  const title = String(event?.title || '').trim();
  const prefix = title.match(/^(Visita|Capta[çc][ãa]o|Engenharia)(?:\s|\s*-)/i);
  if (!prefix) return { clientName: '', brokerName: '' };

  const brokerMatch = title.match(/\s*(?:-\s*)?\(([^()]*)\)\s*$/);
  const brokerName = brokerMatch?.[1]?.trim() || '';
  let remainder = brokerMatch ? title.slice(0, brokerMatch.index).trim() : title;
  remainder = remainder.replace(/^(?:Visita|Capta[çc][ãa]o|Engenharia)\s*(?:-\s*)?/i, '').trim();

  const propertyName = propertyVisitLocation(property);
  if (propertyName && remainder.toLocaleLowerCase('pt-BR').startsWith(propertyName.toLocaleLowerCase('pt-BR'))) {
    remainder = remainder.slice(propertyName.length).replace(/^\s*-\s*/, '').trim();
  } else if (remainder.includes(' - ')) {
    remainder = remainder.slice(remainder.lastIndexOf(' - ') + 3).trim();
  } else if (!/^Visita/i.test(prefix[1])) {
    // "Engenharia - SALERNO": um trecho só é o local, não o cliente.
    remainder = '';
  }

  return { clientName: remainder, brokerName };
};
// Na grade a cor já mostra o tipo: o título começa pelo que importa ("Visita - Alfa" vira "Alfa").
const TYPE_PREFIX = /^(?:visita|capta[çc][ãa]o|engenharia)(?=$|[\s\-–:])\s*(?:[-–:]\s*)?/i;
const shortEventTitle = event => {
  const title = String(event.title || '').trim();
  const rest = title.replace(TYPE_PREFIX, '').trim();
  return rest ? sentenceCase(rest) : title;
};

// Com o avatar do corretor ao lado, o "(Nome)" do fim do título sai, se for o mesmo corretor.
const withoutBroker = (title, broker) => {
  const match = broker && String(title).match(/\s*(?:-\s*)?\(([^()]+)\)\s*$/);
  if (!match || brokerKey(match[1]) !== brokerKey(broker)) return title;
  return title.slice(0, match.index).trim() || title;
};

const timeValue = date => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const mapsUrl = location => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;

const copyForWhatsApp = async ({ title, date, allDay, startTime, endTime, location, description, sourceUrl }) => {
  const formattedDate = parseDateKey(date).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  const schedule = allDay ? 'Dia inteiro' : `${startTime} às ${endTime}`;
  const message = [
    `📅 *${title || 'Compromisso'}*`,
    `🗓️ ${formattedDate}`,
    `⏰ ${schedule}`,
    location ? `📍 ${location}` : '',
    description ? `📝 ${description}` : '',
    sourceUrl ? `🌐 Link do imóvel: ${sourceUrl}` : '',
  ].filter(Boolean).join('\n');
  try {
    await navigator.clipboard.writeText(message);
    toast.success('Informações copiadas para enviar pelo WhatsApp.');
  } catch {
    toast.error('Não foi possível copiar as informações.');
  }
};

const addMinutesToTime = (value, amount) => {
  const [hours, minutes] = String(value).split(':').map(Number);
  const total = Math.min(hours * 60 + minutes + amount, 23 * 60 + 45);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

function Field({ label, children, className = '' }) {
  return <label className={className}><span className="mb-1.5 block text-xs font-bold text-slate-600">{label}</span>{children}</label>;
}

function useCloseOnOutsideClick(ref, open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const close = event => {
      if (!ref.current?.contains(event.target)) onClose();
    };
    // Esc fecha só o seletor aberto, sem fechar o compromisso.
    const closeOnEscape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose, open, ref]);
}

// "Qui, 3 dez"; o ano só aparece quando não é o atual.
const shortDateLabel = value => {
  const day = parseDateKey(value);
  const year = day.getFullYear() === new Date().getFullYear() ? '' : ` ${day.getFullYear()}`;
  return `${WEEKDAYS[day.getDay()]}, ${day.getDate()} ${SHORT_MONTHS[day.getMonth()]}${year}`;
};

function DatePickerField({ value, onChange, min, ariaLabel, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => parseDateKey(value));
  const rootRef = useRef(null);
  useCloseOnOutsideClick(rootRef, open, () => setOpen(false));

  const firstDay = new Date(view.getFullYear(), view.getMonth(), 1);
  const calendarStart = addDays(firstDay, -firstDay.getDay());
  const days = Array.from({ length: 42 }, (_, index) => addDays(calendarStart, index));
  const selectedKey = value;
  const minimumKey = min || '';
  const today = dateKey(new Date());

  return <div ref={rootRef} className="relative">
    <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={ariaLabel ? `${ariaLabel}: ${shortDateLabel(value)}` : undefined} onClick={() => { if (!open) setView(parseDateKey(value)); setOpen(current => !current); }} className={`${inputClass} flex items-center justify-between gap-2 text-left font-semibold`}>
      <span className="truncate">{shortDateLabel(value)}</span>
      <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
    </button>
    {open && <div role="dialog" aria-label="Escolher data" className={`absolute top-full z-50 mt-2 w-[min(19rem,calc(100vw-3rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl ${align === 'right' ? 'right-0' : 'left-0'}`}>
      <div className="mb-3 flex items-center justify-between">
        <strong className="px-2 text-sm text-slate-800">{MONTHS[view.getMonth()]} de {view.getFullYear()}</strong>
        <div className="flex gap-1"><button type="button" aria-label="Mês anterior" onClick={() => setView(current => new Date(current.getFullYear(), current.getMonth() - 1, 1))} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button><button type="button" aria-label="Próximo mês" onClick={() => setView(current => new Date(current.getFullYear(), current.getMonth() + 1, 1))} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button></div>
      </div>
      <div className="grid grid-cols-7">{['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, index) => <span key={`${day}-${index}`} className="py-1 text-center text-[10px] font-extrabold text-slate-400">{day}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-y-1">{days.map(day => {
        const key = dateKey(day);
        const selected = key === selectedKey;
        const isToday = key === today;
        const outside = day.getMonth() !== view.getMonth();
        const disabled = minimumKey && key < minimumKey;
        return <button key={key} type="button" disabled={disabled} onClick={() => { onChange(key); setOpen(false); }} className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold transition ${selected ? 'bg-primary text-white shadow-sm' : isToday ? 'bg-sky-100 text-primary' : outside ? 'text-slate-300 hover:bg-slate-50' : 'text-slate-700 hover:bg-slate-100'} disabled:cursor-not-allowed disabled:opacity-25`}>{day.getDate()}</button>;
      })}</div>
      <button type="button" onClick={() => { const key = dateKey(new Date()); if (!minimumKey || key >= minimumKey) onChange(key); setView(new Date()); setOpen(false); }} className="mt-2 rounded-lg px-2 py-1.5 text-xs font-bold text-primary hover:bg-primary/5">Hoje</button>
    </div>}
  </div>;
}

const TIME_OPTIONS = Array.from({ length: 96 }, (_, index) => {
  const hours = String(Math.floor(index / 4)).padStart(2, '0');
  const minutes = String((index % 4) * 15).padStart(2, '0');
  return `${hours}:${minutes}`;
});

function TimePickerField({ value, onChange, options = TIME_OPTIONS, ariaLabel, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const selectedRef = useRef(null);
  useCloseOnOutsideClick(rootRef, open, () => setOpen(false));

  useEffect(() => {
    if (open) selectedRef.current?.scrollIntoView({ block: 'center' });
  }, [open]);

  return <div ref={rootRef} className="relative">
    <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel ? `${ariaLabel}: ${value}` : undefined} onClick={() => setOpen(current => !current)} className={`${inputClass} flex items-center justify-between gap-2 text-left font-semibold`}>
      <span>{value}</span><Clock3 className="h-4 w-4 shrink-0 text-slate-400" />
    </button>
    {open && <div role="listbox" aria-label="Escolher horário" className={`absolute top-full z-50 mt-2 max-h-64 w-full min-w-40 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl ${align === 'right' ? 'right-0' : 'left-0'}`}>
      {options.map(option => <button ref={option === value ? selectedRef : null} key={option} type="button" role="option" aria-selected={option === value} onClick={() => { onChange(option); setOpen(false); }} className={`block w-full rounded-xl px-3 py-2.5 text-left text-sm transition ${option === value ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{option}</button>)}
    </div>}
  </div>;
}

const OTHER_BROKER = '__outro';

// Corretor escolhido na lista (equipe e nomes já usados na agenda), para o mesmo nome não ser escrito de dois jeitos.
function BrokerField({ label, value, onChange, people, className = '' }) {
  const [typing, setTyping] = useState(false);
  const names = people.map(person => person.label);
  if (value && !names.includes(value)) names.unshift(value);
  return <div className={className}>
    <span className="mb-1.5 flex items-baseline justify-between gap-2 text-xs font-bold text-slate-600">{label}{typing && <button type="button" onClick={() => setTyping(false)} className="font-semibold text-primary hover:underline">Ver lista</button>}</span>
    {typing
      ? <input autoFocus maxLength={120} aria-label={label} className={inputClass} value={value} onChange={event => onChange(event.target.value)} placeholder="Nome do corretor" />
      : <FancySelect searchable={names.length > 7} searchPlaceholder="Buscar corretor..." ariaLabel={label} value={value} onChange={next => { if (next === OTHER_BROKER) { setTyping(true); onChange(''); } else onChange(next); }} options={[{ value: '', label: 'Não informado' }, ...names.map(name => ({ value: name, label: name })), { value: OTHER_BROKER, label: 'Outro nome…' }]} />}
  </div>;
}

function EventModal({ event, initialDate, initialTime, initialProperty, properties, events, brokers, onClose, onSaved }) {
  const [form, setForm] = useState(() => {
    const suggestion = suggestedVisitStart(initialDate);
    const editingAllDay = event ? isAllDay(event) : false;
    // Um horário escolhido na grade da semana vale como está; sem horário, vale a sugestão.
    const startDate = event ? eventStart(event) : initialDate && initialTime ? initialDate : parseDateKey(suggestion.date);
    const endDate = event ? eventEnd(event) : addDays(startDate, 1);
    const startTime = initialTime || suggestion.time;
    const property = properties.find(item => String(item.id) === String(event?.propertyId || initialProperty?.id || '')) || initialProperty;
    const details = visitTitleDetails(event, property);
    const identity = {
      eventType: event ? EVENT_TYPES.find(type => type.category === eventCategoryIndex(event)).value : 'visita',
      clientName: details.clientName,
      brokerName: details.brokerName || (event ? eventBroker(event) : ''),
    };
    return {
      ...identity,
      title: event?.title || autoEventTitle(identity, property),
      // Título diferente do automático foi escrito à mão: não é refeito sozinho.
      titleManual: Boolean(event) && event.title !== autoEventTitle(identity, property),
      propertyId: String(event?.propertyId || initialProperty?.id || ''),
      location: event?.location || initialProperty?.address || '',
      description: event?.description || '',
      allDay: editingAllDay,
      date: dateKey(startDate),
      endDate: editingAllDay ? dateKey(addDays(endDate, -1)) : dateKey(startDate),
      startTime: event?.start?.dateTime ? localDateTimeValue(event.start.dateTime).slice(11) : startTime,
      endTime: event?.end?.dateTime ? localDateTimeValue(event.end.dateTime).slice(11) : addMinutesToTime(startTime, 90),
    };
  });
  const [saving, setSaving] = useState(false);
  const [moreOpen, setMoreOpen] = useState(() => Boolean(event?.description));
  const dialogRef = useRef(null);
  const titleInputRef = useRef(null);
  useDialog(dialogRef, { onClose, escape: 'pristine', busy: saving });
  const type = eventTypeInfo(form.eventType);
  const isDayOff = type.value === 'folga';
  const propertyOf = values => properties.find(item => String(item.id) === String(values.propertyId));
  // Folga não leva imóvel, cliente nem endereço.
  const selectedProperty = isDayOff ? undefined : propertyOf(form);
  const automaticTitle = autoEventTitle(form, selectedProperty);
  const resolvedTitle = form.title.trim() || automaticTitle || '';
  const [sitePreview, setSitePreview] = useState({ imageUrl: '', loading: false });
  useEffect(() => {
    let active = true;
    const sourceUrl = selectedProperty?.sourceUrl;
    if (!sourceUrl) {
      setSitePreview({ imageUrl: '', loading: false });
      return () => { active = false; };
    }

    if (selectedProperty.photoUrl) {
      setSitePreview({ imageUrl: selectedProperty.photoUrl, loading: false });
      return () => { active = false; };
    }

    setSitePreview({ imageUrl: '', loading: true });
    fetchPropertySitePreview(sourceUrl)
      .then(result => {
        if (active) setSitePreview({ imageUrl: result.imageUrl || '', loading: false });
      })
      .catch(() => {
        if (active) setSitePreview({ imageUrl: '', loading: false });
      });
    return () => { active = false; };
  }, [selectedProperty?.id, selectedProperty?.photoUrl, selectedProperty?.sourceUrl]);

  const withAutoTitle = next => {
    if (next.titleManual) return next;
    const title = autoEventTitle(next, propertyOf(next));
    return title === null ? next : { ...next, title };
  };
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const updateIdentity = (key, value) => setForm(current => withAutoTitle({ ...current, [key]: value }));
  const chooseProperty = value => setForm(current => {
    const property = propertyOf({ propertyId: value });
    return withAutoTitle({ ...current, propertyId: value, ...(property ? { location: property.address || current.location } : {}) });
  });
  const chooseType = value => setForm(current => {
    if (current.eventType === value) return current;
    const next = { ...current, eventType: value };
    // Folga já vem como dia inteiro; ao sair dela, volta a ter horário.
    if (value === 'folga') next.allDay = true;
    else if (current.eventType === 'folga') next.allDay = false;
    if (next.endDate < next.date) next.endDate = next.date;
    if (current.titleManual) return { ...next, title: swapTitleType(current.title, value) };
    if (!eventTypeInfo(value).auto) return { ...next, title: current.title.replace(TITLE_TYPE_PREFIX, '').trim() };
    return withAutoTitle(next);
  });
  const chooseDate = value => setForm(current => ({ ...current, date: value, endDate: current.endDate < value ? value : current.endDate }));
  const chooseStartTime = value => setForm(current => ({ ...current, startTime: value, endTime: addMinutesToTime(value, 90) }));
  const editTitle = value => setForm(current => ({ ...current, title: value, titleManual: Boolean(value.trim()) }));
  const restoreAutomaticTitle = () => setForm(current => withAutoTitle({ ...current, titleManual: false }));
  const openTitleEditor = () => {
    setMoreOpen(true);
    setTimeout(() => titleInputRef.current?.focus(), 0);
  };
  // Ao abrir, rola até as opções para não ficarem escondidas atrás do rodapé.
  const toggleMoreOptions = () => {
    setMoreOpen(current => !current);
    if (!moreOpen) setTimeout(() => dialogRef.current?.querySelector('#event-more-options')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 0);
  };

  const submit = async submitEvent => {
    submitEvent.preventDefault();
    if (!resolvedTitle) {
      toast.error('Informe o título do compromisso.');
      return;
    }
    setSaving(true);
    try {
      const start = form.allDay ? form.date : new Date(`${form.date}T${form.startTime}`).toISOString();
      const end = form.allDay
        ? dateKey(addDays(parseDateKey(form.endDate || form.date), 1))
        : new Date(`${form.date}T${form.endTime}`).toISOString();
      const payload = {
        eventType: type.value,
        title: resolvedTitle,
        propertyId: isDayOff ? null : form.propertyId || null,
        clientName: isDayOff ? '' : form.clientName,
        brokerName: form.brokerName,
        location: isDayOff ? '' : form.location,
        description: form.description,
        allDay: form.allDay,
        start,
        end,
      };
      const saved = event?.id ? await updateCalendarEvent(event.id, payload) : await createCalendarEvent(payload);
      toast.success(event?.id ? 'Compromisso atualizado no Google Agenda.' : `${type.auto && type.value !== 'outro' ? `${type.label} adicionada` : 'Compromisso adicionado'} ao Google Agenda.`);
      onSaved(saved);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };
  // Conflitos conferidos com os compromissos dos dias escolhidos, mesmo que a tela ainda não tenha passado por eles.
  const lastDay = form.allDay ? form.endDate : form.date;
  const daysKey = `${form.date}|${lastDay}`;
  const [daysEvents, setDaysEvents] = useState({ key: '', events: [] });
  useEffect(() => {
    let active = true;
    fetchCalendarEvents(parseDateKey(form.date).toISOString(), addDays(parseDateKey(lastDay), 1).toISOString())
      .then(result => active && setDaysEvents({ key: daysKey, events: Array.isArray(result.events) ? result.events : [] }))
      .catch(() => {});
    return () => { active = false; };
  }, [daysKey, form.date, lastDay]);
  const conflicts = findConflicts({
    id: event?.id, eventType: type.value, title: '', brokerName: form.brokerName,
    ...(form.allDay
      ? { start: { date: form.date }, end: { date: dateKey(addDays(parseDateKey(lastDay), 1)) } }
      : { start: { dateTime: new Date(`${form.date}T${form.startTime}`) }, end: { dateTime: new Date(`${form.date}T${form.endTime}`) } }),
  }, daysEvents.key === daysKey ? daysEvents.events : events, brokers.keyOf);
  const brokerName = form.brokerName.trim();
  const listEvents = (list, withDay) => list.slice(0, 4).map(item => `${withDay ? `${shortDateLabel(dateKey(eventStart(item)))}, ` : ''}${eventTime(item).toLocaleLowerCase('pt-BR')} ${item.title}`).join('; ') + (list.length > 4 ? ` e mais ${list.length - 4}` : '');
  const warnings = [
    conflicts.dayOff && { title: `${brokerName} está de folga nesse dia`, text: 'Confirme com o corretor ou escolha outra data.' },
    conflicts.booked.length > 0 && { title: `${brokerName} já tem ${countLabel(conflicts.booked.length)} nesse período`, text: `${listEvents(conflicts.booked, true)}.` },
    conflicts.nearby.length > 0 && { title: 'Horários muito próximos', text: `Menos de 1h30 de diferença: ${listEvents(conflicts.nearby)}.` },
  ].filter(Boolean);
  const copyFormForWhatsApp = () => copyForWhatsApp({ ...form, title: resolvedTitle, location: isDayOff ? '' : form.location, sourceUrl: selectedProperty?.sourceUrl });
  const submitLabel = event ? 'Salvar alterações' : `Agendar ${type.value === 'outro' ? 'compromisso' : type.label.toLocaleLowerCase('pt-BR')}`;

  return <div className="fixed inset-0 z-[9700] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
    <button type="button" aria-label="Fechar compromisso" className="absolute inset-0" onClick={onClose} />
    <form ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="event-modal-title" onSubmit={submit} className="mobile-safe-bottom relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-2xl sm:rounded-3xl">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
        <div><h2 id="event-modal-title" className="text-xl font-bold text-slate-900">{event ? 'Editar compromisso' : 'Novo compromisso'}</h2></div>
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </header>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 p-5 sm:gap-4 sm:p-6">
        <div role="group" aria-label="Tipo do compromisso" className="flex flex-wrap gap-1.5 col-span-2">
          {EVENT_TYPES.map(option => {
            const selected = option.value === type.value;
            return <button key={option.value} type="button" aria-pressed={selected} onClick={() => chooseType(option.value)} className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition ${selected ? 'border-primary bg-primary text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}><span aria-hidden="true" className={`h-2 w-2 rounded-full ${EVENT_LEGEND[option.category].color} ${selected ? 'ring-2 ring-white/80' : ''}`} />{option.label}</button>;
          })}
        </div>
        {!isDayOff && <Field label="Imóvel" className="col-span-2"><FancySelect searchable searchPlaceholder="Buscar por código, bairro, condomínio, proprietário ou valor..." ariaLabel="Imóvel do compromisso" value={form.propertyId} onChange={chooseProperty} placeholder="Sem imóvel vinculado" options={[{ value: '', label: 'Sem imóvel vinculado' }, ...properties.map(property => ({ value: String(property.id), label: propertyLabel(property), searchText: [property.code, property.propertyType, property.title, property.neighborhood, property.address, property.ownerName, property.price, formatPropertyPrice(property.price)].filter(Boolean).join(' ') }))]} /></Field>}
        {selectedProperty?.sourceUrl && <div className="col-span-2 flex min-w-0 items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 p-2.5">
          <div className="flex h-14 w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-sky-200">
            {sitePreview.imageUrl ? <img src={sitePreview.imageUrl} alt={`Foto de ${propertyVisitLocation(selectedProperty) || 'imóvel vinculado'}`} loading="lazy" className="h-full w-full object-cover" onError={event => {
              const driveCover = selectedProperty.driveCoverFileId ? propertyDriveImageUrl(selectedProperty.driveCoverFileId) : '';
              if (driveCover && event.currentTarget.src !== driveCover) event.currentTarget.src = driveCover;
              else setSitePreview(current => ({ ...current, imageUrl: '' }));
            }} /> : sitePreview.loading ? <Loader2 className="h-5 w-5 animate-spin text-sky-500" /> : <ImageIcon className="h-5 w-5 text-sky-300" />}
          </div>
          <div className="min-w-0 flex-1"><p className="text-xs font-bold text-sky-900">Site do imóvel vinculado</p><p className="mt-0.5 truncate text-xs text-sky-700">{selectedProperty.sourceUrl}</p></div>
          <a href={selectedProperty.sourceUrl} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-sky-800 shadow-sm ring-1 ring-sky-200 transition hover:bg-sky-100">Visualizar <ExternalLink className="h-3.5 w-3.5" /></a>
        </div>}
        {!isDayOff && <Field label={type.person}><input maxLength={120} className={inputClass} value={form.clientName} onChange={e => updateIdentity('clientName', e.target.value)} placeholder="Opcional" /></Field>}
        <BrokerField label={isDayOff ? 'Corretor de folga' : 'Corretor responsável'} className={isDayOff ? 'col-span-2' : ''} value={form.brokerName} onChange={value => updateIdentity('brokerName', value)} people={brokers.people} />
        {type.auto
          ? !moreOpen && <p data-title-preview="" className="-mt-1 text-xs leading-5 text-slate-500 col-span-2">Na agenda: <strong className="break-words font-semibold text-slate-800">{resolvedTitle}</strong><button type="button" onClick={openTitleEditor} className="ml-2 font-bold text-primary hover:underline">Editar título</button></p>
          : <Field label="Título do compromisso" className="col-span-2"><input ref={titleInputRef} required maxLength={300} className={`${inputClass} font-semibold`} value={form.title} onChange={e => editTitle(e.target.value)} placeholder="Ex.: Reunião na construtora" /></Field>}
        <div className="col-span-2">
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-slate-600">Quando</span>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={form.allDay} onChange={e => update('allDay', e.target.checked)} className="h-4 w-4 accent-primary" />Dia inteiro</label>
          </div>
          {form.allDay
            ? <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"><DatePickerField ariaLabel="Primeiro dia" value={form.date} onChange={chooseDate} /><span className="text-xs font-semibold text-slate-400">até</span><DatePickerField ariaLabel="Último dia" align="right" value={form.endDate} min={form.date} onChange={value => update('endDate', value)} /></div>
            : <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_minmax(0,1fr)]">
              <div className="col-span-3 sm:col-span-1"><DatePickerField ariaLabel="Data" value={form.date} onChange={chooseDate} /></div>
              <TimePickerField ariaLabel="Horário inicial" value={form.startTime} onChange={chooseStartTime} options={TIME_OPTIONS.slice(0, -1)} />
              <span aria-hidden="true" className="text-slate-400">–</span>
              <TimePickerField ariaLabel="Horário final" align="right" value={form.endTime} onChange={value => update('endTime', value)} />
            </div>}
        </div>
        {warnings.length > 0 && <div role="alert" className="col-span-2 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900"><AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" /><div className="min-w-0 space-y-2">{warnings.map(warning => <div key={warning.title}><p className="text-sm font-bold">{warning.title}</p><p className="mt-0.5 break-words text-xs leading-5">{warning.text}</p></div>)}</div></div>}
        {!isDayOff && <Field label="Local" className="col-span-2"><input maxLength={500} className={inputClass} value={form.location} onChange={e => update('location', e.target.value)} placeholder="Endereço" /></Field>}
        <div className="border-t border-slate-100 col-span-2">
          <button type="button" aria-expanded={moreOpen} aria-controls="event-more-options" onClick={toggleMoreOptions} className="flex min-h-11 w-full items-center justify-between gap-3 pt-2 text-left text-sm font-bold text-slate-700">
            <span>{type.auto ? 'Título e observações' : 'Observações'}{!moreOpen && form.description.trim() && <span className="ml-1.5 font-medium text-slate-500">(preenchidas)</span>}</span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${moreOpen ? 'rotate-180' : ''}`} />
          </button>
          {moreOpen && <div id="event-more-options" className="mt-3 grid scroll-mb-36 gap-4 sm:scroll-mb-24 sm:grid-cols-2">
            {type.auto && <Field label="Título na agenda" className="sm:col-span-2"><input ref={titleInputRef} maxLength={300} className={`${inputClass} font-semibold`} value={form.title} onChange={e => editTitle(e.target.value)} placeholder={automaticTitle || ''} /><span className="mt-1.5 block text-[11px] text-slate-500">{form.titleManual ? <>Título escrito à mão.<button type="button" onClick={restoreAutomaticTitle} className="ml-2 font-bold text-primary hover:underline">Usar o automático</button></> : 'Montado pelo tipo, imóvel, cliente e corretor. Pode ser alterado.'}</span></Field>}
            <Field label="Observações" className="sm:col-span-2"><textarea rows={3} maxLength={4000} className={`${inputClass} h-auto resize-y py-3`} value={form.description} onChange={e => update('description', e.target.value)} placeholder="Orientações e informações adicionais" /></Field>
          </div>}
        </div>
      </div>
      <footer className="sticky bottom-0 grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50/95 px-5 py-4 backdrop-blur sm:flex sm:items-center sm:px-6">
        <Button type="submit" loading={saving} loadingLabel="Salvando..." className="order-1 col-span-2 h-12 sm:order-3 sm:h-10">{submitLabel}</Button>
        <Button variant="secondary" onClick={copyFormForWhatsApp} aria-label="Copiar para WhatsApp" className="order-2 sm:order-1 sm:mr-auto"><Copy className="h-4 w-4" /><span className="sm:hidden">WhatsApp</span><span className="hidden sm:inline">Copiar para WhatsApp</span></Button>
        <Button variant="secondary" onClick={onClose} className="order-3 sm:order-2">Cancelar</Button>
      </footer>
    </form>
  </div>;
}

// "10:00, Visita - Alfa, Rua X": texto completo ao passar o mouse e para leitores de tela.
const eventLabel = event => [eventTime(event), event.title, event.location].filter(Boolean).join(', ');

function AgendaEvent({ event, onClick, compact = false, short = false }) {
  const fullLabel = eventLabel(event);
  const title = short ? shortEventTitle(event) : event.title;
  const past = isPastEvent(event);
  if (compact) {
    // Mês: hora e título sem caixa; na frente, as iniciais do corretor na cor do tipo (ou só o ponto, sem corretor).
    const tone = TYPE_PALETTE[eventCategoryIndex(event)];
    const broker = eventBroker(event);
    return <button type="button" onClick={onClick} title={fullLabel} aria-label={fullLabel} className={`flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-left text-[11px] leading-5 transition hover:bg-slate-100 dark:hover:!bg-white/[0.06] ${past ? 'text-slate-400 dark:!text-slate-500' : 'text-slate-800 dark:!text-slate-100'}`}>
      {broker
        ? <span aria-hidden="true" data-broker-avatar="" title={broker} className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none ring-1 ring-inset ${tone.soft} ${tone.text} ${tone.ring} ${past ? 'opacity-50' : ''}`}>{clientInitials(broker)}</span>
        : <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center"><span className={`h-2 w-2 rounded-full ${tone.dot} ${past ? 'opacity-40' : ''}`} /></span>}
      <span className="min-w-0 truncate">{!isAllDay(event) && <span className={`mr-1 font-medium ${past ? '' : 'text-slate-500 dark:!text-slate-400'}`}>{eventTime(event)}</span>}<span className="font-semibold">{withoutBroker(title, broker)}</span></span>
    </button>;
  }
  const broker = eventBroker(event);
  return <button type="button" onClick={onClick} title={fullLabel} aria-label={fullLabel} className={`flex w-full min-w-0 items-start gap-2 rounded-lg text-left transition hover:brightness-[0.97] dark:hover:brightness-125 min-h-11 px-3 py-2.5 lg:px-2.5 lg:py-1.5 ${eventTone(event)}`}>
    <span className="block min-w-0 flex-1">
      {!isAllDay(event) && <span className="mb-1 block text-xs font-semibold opacity-80 lg:hidden">{eventTime(event)}</span>}
      <span className="line-clamp-2 break-words text-sm font-semibold leading-5 lg:block lg:truncate">{!isAllDay(event) && <span className="mr-1 hidden font-medium opacity-70 lg:inline dark:opacity-80">{eventTime(event)}</span>}{withoutBroker(title, broker)}</span>
      {event.location && <span className="mt-1 flex items-start gap-1 text-xs leading-5 opacity-80"><MapPin className="mt-1 h-3 w-3 shrink-0" /><span className="line-clamp-2 lg:block lg:truncate">{event.location}</span></span>}
    </span>
    {broker && <BrokerAvatar name={broker} />}
  </button>;
}

// Iniciais do corretor, no formato do avatar dos clientes. Neutro, para não competir com a cor do tipo.
const AVATAR_SIZES = { xs: 'h-5 w-5 text-[9px]', sm: 'h-6 w-6 text-[10px]', md: 'h-8 w-8 text-[11px]' };
function BrokerAvatar({ name, size = 'sm' }) {
  return <span aria-hidden="true" title={name} data-broker-avatar="" className={`flex shrink-0 items-center justify-center rounded-full bg-white font-bold leading-none text-slate-600 ring-1 ring-slate-200 dark:!bg-slate-700 dark:!text-slate-100 dark:!ring-slate-600 ${AVATAR_SIZES[size]}`}>{clientInitials(name)}</span>;
}

// Folgas e compromissos de dia inteiro: faixa fina, sem disputar atenção com as visitas.
function AllDayBand({ event, onClick, size = 'sm' }) {
  const label = eventLabel(event);
  return <button type="button" onClick={onClick} title={label} aria-label={label} data-all-day="" className={`flex w-full min-w-0 items-center text-left font-semibold transition hover:brightness-[0.97] dark:hover:brightness-125 ${size === 'sm' ? 'h-5 rounded-md px-1.5 text-[10px]' : 'min-h-10 rounded-lg px-3 text-xs'} ${eventTone(event)}`}><span className="truncate">{event.title}</span></button>;
}

// Em listas: dia inteiro como faixa, os demais como cartão.
function AgendaEntry({ event, onOpen }) {
  return isAllDay(event)
    ? <AllDayBand event={event} size="md" onClick={() => onOpen(event)} />
    : <AgendaEvent event={event} onClick={() => onOpen(event)} />;
}

function DetailRow({ icon, label, children }) {
  return <div className="flex gap-3">
    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">{icon}</span>
    <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-slate-500">{label}</p><div className="mt-0.5 text-sm text-slate-700">{children}</div></div>
  </div>;
}

// Resumo do compromisso: consultar sem risco de alterar nada; editar só pelo botão.
function EventDetails({ event, properties, onClose, onEdit, onDeleted }) {
  const dialogRef = useRef(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useDialog(dialogRef, { onClose, busy: deleting });
  const category = eventCategoryIndex(event);
  const property = properties.find(item => String(item.id) === String(event.propertyId || ''));
  const visit = visitTitleDetails(event, property);
  const broker = visit.brokerName || (category === 3 ? '' : eventBroker(event));
  const allDay = isAllDay(event);
  const start = eventStart(event);
  const end = eventEnd(event);
  const lastDay = allDay ? addDays(end, -1) : end;
  const dayText = dateKey(start) === dateKey(lastDay)
    ? longDayLabel(start)
    : `${longDayLabel(start)} a ${lastDay.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}`;
  const remove = async () => {
    setDeleting(true);
    try {
      await deleteCalendarEvent(event.id);
      toast.success('Compromisso removido do Google Agenda.');
      onDeleted(event.id);
    } catch (error) {
      toast.error(error.message);
      setDeleting(false);
    }
  };
  const copy = () => copyForWhatsApp({ title: event.title, date: dateKey(start), allDay, startTime: timeValue(start), endTime: timeValue(end), location: event.location, description: event.description, sourceUrl: property?.sourceUrl });
  const linkClass = 'inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline';

  return <div className="fixed inset-0 z-[9700] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
    <button type="button" aria-label="Fechar resumo do compromisso" className="absolute inset-0" onClick={onClose} />
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="event-details-title" data-event-details="" className="mobile-safe-bottom relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl">
      <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600"><span className={`h-2 w-2 rounded-full ${EVENT_LEGEND[category].color}`} />{EVENT_LEGEND[category].label}{isPastEvent(event) ? ', já passou' : ''}</p>
          <h2 id="event-details-title" className="mt-1 break-words text-lg font-bold leading-snug text-slate-900">{event.title}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <DetailRow icon={<CalendarDays className="h-4 w-4" />} label="Quando"><p className="font-semibold text-slate-900">{dayText}</p><p>{allDay ? 'Dia inteiro' : `${timeValue(start)} às ${timeValue(end)}`}</p></DetailRow>
        {event.location && <DetailRow icon={<MapPin className="h-4 w-4" />} label="Local"><p className="break-words">{event.location}</p><a href={mapsUrl(event.location)} target="_blank" rel="noreferrer" className={`mt-1 ${linkClass}`}>Abrir no Maps<ExternalLink className="h-3 w-3" /></a></DetailRow>}
        {visit.clientName && <DetailRow icon={<UserRound className="h-4 w-4" />} label={EVENT_TYPES.find(type => type.category === category)?.person || 'Cliente'}><p className="break-words">{visit.clientName}</p></DetailRow>}
        {broker && <DetailRow icon={<UserCheck className="h-4 w-4" />} label="Corretor"><p className="break-words">{broker}</p></DetailRow>}
        {property && <DetailRow icon={<House className="h-4 w-4" />} label="Imóvel"><p className="break-words">{propertyLabel(property)}</p><div className="mt-1 flex flex-wrap gap-x-4 gap-y-1"><Link to={`/properties-map?property=${property.id}`} className={linkClass}>Ver no mapa</Link>{property.sourceUrl && <a href={property.sourceUrl} target="_blank" rel="noreferrer" className={linkClass}>Ver anúncio<ExternalLink className="h-3 w-3" /></a>}</div></DetailRow>}
        {event.description && <DetailRow icon={<FileText className="h-4 w-4" />} label="Observações"><p className="whitespace-pre-line break-words">{event.description}</p></DetailRow>}
        {confirmingDelete && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm font-semibold text-red-700">Remover definitivamente este compromisso da agenda?</p><div className="flex gap-2"><Button variant="secondary" size="sm" onClick={() => setConfirmingDelete(false)}>Voltar</Button><Button variant="danger" size="sm" loading={deleting} onClick={remove}>Confirmar</Button></div></div>}
      </div>
      <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/95 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2"><Button variant="secondary" className="flex-1 sm:flex-none" onClick={copy}><Copy className="h-4 w-4" />Copiar para WhatsApp</Button>{!confirmingDelete && <Button variant="dangerSoft" onClick={() => setConfirmingDelete(true)}><Trash2 className="h-4 w-4" />Excluir</Button>}</div>
        <Button className="w-full sm:w-auto" onClick={() => onEdit(event)}><Pencil className="h-4 w-4" />Editar</Button>
      </footer>
    </section>
  </div>;
}

function DayEventsModal({ day, events, onClose, onSelect }) {
  const dialogRef = useRef(null);
  useDialog(dialogRef, { onClose });
  return <div className="fixed inset-0 z-[9700] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
    <button type="button" aria-label="Fechar compromissos do dia" className="absolute inset-0" onClick={onClose} />
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="day-events-title" className="mobile-safe-bottom relative max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-3xl sm:p-6">
      <header className="mb-4 flex items-center justify-between gap-3">
        <div><h2 id="day-events-title" className="text-xl font-bold text-slate-900">{longDayLabel(day)}</h2></div>
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </header>
      <div className="space-y-2">{events.map(event => <AgendaEntry key={event.id} event={event} onOpen={onSelect} />)}</div>
    </section>
  </div>;
}

const WEEK_START_HOUR = 6;
const WEEK_END_HOUR = 24;
const WEEK_HOUR_HEIGHT = 64;
const WEEK_RANGE_START = WEEK_START_HOUR * 60;
const WEEK_RANGE_END = WEEK_END_HOUR * 60;
// Altura mínima de um compromisso curto; também usada para decidir quem fica lado a lado.
const WEEK_MIN_EVENT_MINUTES = 30;
const WEEK_HOURS = Array.from({ length: WEEK_END_HOUR - WEEK_START_HOUR }, (_, index) => WEEK_START_HOUR + index);
const minutesOfDay = date => date.getHours() * 60 + date.getMinutes();

// Compromissos que se cruzam ficam lado a lado, cada um na primeira coluna livre do grupo.
const layoutDayEvents = (dayEvents, dayStart) => {
  const items = dayEvents
    .map(event => {
      const start = (eventStart(event) - dayStart) / 60000;
      const end = (eventEnd(event) - dayStart) / 60000;
      return { event, start, end, visualEnd: Math.max(end, start + WEEK_MIN_EVENT_MINUTES), column: 0, columns: 1 };
    })
    .sort((a, b) => a.start - b.start || b.visualEnd - a.visualEnd);
  let group = [];
  let columnEnds = [];
  let groupEnd = -Infinity;
  const closeGroup = () => {
    group.forEach((item, order) => {
      item.columns = columnEnds.length;
      // Quem começa depois fica por cima; o grupo já está em ordem de início.
      item.layer = Math.min(order, 15);
      // Começa bem depois do que já estava em andamento: entra em cascata, deslocado só um pouco.
      item.staggered = item.column > 0 && group
        .filter(other => other.column < item.column && other.start <= item.start && other.visualEnd > item.start)
        .every(other => item.start - other.start >= WEEK_MIN_EVENT_MINUTES);
    });
    group = [];
    columnEnds = [];
  };
  for (const item of items) {
    if (group.length && item.start >= groupEnd) closeGroup();
    let column = columnEnds.findIndex(end => end <= item.start);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(item.visualEnd);
    } else columnEnds[column] = item.visualEnd;
    item.column = column;
    group.push(item);
    groupEnd = group.length === 1 ? item.visualEnd : Math.max(groupEnd, item.visualEnd);
  }
  closeGroup();
  return items;
};

function WeekView({ days, events, todayKey, keyOf, onCreate, onOpen }) {
  const totalHeight = WEEK_HOURS.length * WEEK_HOUR_HEIGHT;
  const now = new Date();
  const scrollRef = useRef(null);
  const scrolledRef = useRef('');
  const weekKey = dateKey(days[0]);
  const containsToday = days.some(day => dateKey(day) === todayKey);
  // Na semana de hoje contam só os compromissos de hoje em diante.
  const firstEventMinutes = events.reduce((first, event) => {
    if (isAllDay(event) || (containsToday && dateKey(eventStart(event)) < todayKey)) return first;
    const minutes = minutesOfDay(eventStart(event));
    return first === null ? minutes : Math.min(first, minutes);
  }, null);
  // Abre no primeiro compromisso; na semana de hoje, sem passar de 5 horas antes de agora, para a hora atual ficar à vista.
  const ready = firstEventMinutes !== null;
  const beforeNow = hours => (now.getHours() - hours) * 60;
  const firstTarget = ready ? firstEventMinutes - 30 : 8 * 60;
  const target = Math.max(WEEK_RANGE_START, containsToday ? Math.min(beforeNow(1), ready ? Math.max(firstTarget, beforeNow(5)) : beforeNow(1)) : firstTarget);
  useEffect(() => {
    const marker = `${weekKey}|${ready ? 'compromissos' : 'padrão'}`;
    if (!scrollRef.current || scrolledRef.current === marker) return;
    scrolledRef.current = marker;
    scrollRef.current.scrollTop = Math.max(0, ((target - WEEK_RANGE_START) / 60) * WEEK_HOUR_HEIGHT);
  }, [ready, target, weekKey]);

  // Cabeçalho fixo dentro da mesma rolagem: as colunas dos dias ficam sempre alinhadas com a grade.
  return <div ref={scrollRef} data-week-scroll="" className="overflow-auto" style={{ maxHeight: 'max(480px, calc(100dvh - 250px))' }}>
    <div className="min-w-[760px]">
      <div className="sticky top-0 z-40 bg-white shadow-[0_1px_0_var(--color-border)]">
      <div className="grid grid-cols-[54px_repeat(7,minmax(96px,1fr))] border-b border-slate-100">
        <div />
        {days.map(day => {
          const today = dateKey(day) === todayKey;
          return <button key={dateKey(day)} type="button" onClick={() => onCreate(day)} aria-label={`Agendar em ${longDayLabel(day)}`} className={`flex flex-col items-center gap-1 border-l border-slate-100 py-3 hover:bg-slate-50 ${today ? 'bg-sky-50/70 dark:!bg-sky-950/60' : ''}`}><span className="text-xs font-semibold text-slate-500">{WEEKDAYS[day.getDay()]}</span><span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${today ? 'bg-primary text-white' : 'text-slate-700'}`}>{day.getDate()}</span></button>;
        })}
      </div>
      <div className="grid grid-cols-[54px_repeat(7,minmax(96px,1fr))] border-b border-slate-100 bg-slate-50/60 dark:!bg-[var(--color-surface-muted)]">
        <div className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500">Dia</div>
        {days.map(day => {
          const allDayEvents = events.filter(event => isAllDay(event) && eventOccursOn(event, day));
          return <div key={dateKey(day)} className="min-h-8 space-y-1 border-l border-slate-100 p-1">{allDayEvents.map(event => <AllDayBand key={event.id} event={event} onClick={() => onOpen(event)} />)}</div>;
        })}
      </div>
      </div>
      <div>
        <div className="grid grid-cols-[54px_repeat(7,minmax(96px,1fr))] pt-2">
          <div data-week-hours="" className="relative" style={{ height: totalHeight }}>{WEEK_HOURS.map(hour => <span key={hour} className="absolute right-2 -translate-y-2 text-[10px] font-semibold text-slate-400" style={{ top: (hour - WEEK_START_HOUR) * WEEK_HOUR_HEIGHT }}>{String(hour).padStart(2, '0')}:00</span>)}</div>
          {days.map(day => {
            const key = dateKey(day);
            const today = key === todayKey;
            const dayStart = parseDateKey(key);
            const dayEvents = events.filter(event => !isAllDay(event) && eventOccursOn(event, day));
            const placed = layoutDayEvents(dayEvents, dayStart).filter(item => item.visualEnd > WEEK_RANGE_START && item.start < WEEK_RANGE_END);
            const nowMinutes = minutesOfDay(now);
            return <div key={key} className={`relative border-l border-slate-100 ${today ? 'bg-sky-50/35' : day.getDay() === 0 || day.getDay() === 6 ? 'bg-slate-50/60' : 'bg-white'}`} style={{ height: totalHeight, backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0, transparent 63px, var(--color-border) 64px)' }}>
              {WEEK_HOURS.map(hour => <button key={hour} type="button" aria-label={`Agendar em ${longDayLabel(day)} às ${String(hour).padStart(2, '0')}:00`} onClick={() => onCreate(day, `${String(hour).padStart(2, '0')}:00`)} className="absolute left-0 right-0 z-0 hover:bg-primary/5" style={{ top: (hour - WEEK_START_HOUR) * WEEK_HOUR_HEIGHT, height: WEEK_HOUR_HEIGHT }} />)}
              {placed.map(({ event, start, visualEnd, column, columns, staggered, layer }) => {
                const top = ((Math.max(start, WEEK_RANGE_START) - WEEK_RANGE_START) / 60) * WEEK_HOUR_HEIGHT;
                const bottom = ((Math.min(visualEnd, WEEK_RANGE_END) - WEEK_RANGE_START) / 60) * WEEK_HOUR_HEIGHT;
                // Cada coluna começa na sua fração, mas se estende sobre a vizinha (como no Google Agenda):
                // o seguinte fica por cima só no trecho em que os horários se cruzam.
                const width = 100 / columns;
                const left = column * (staggered ? Math.min(width, 25) : width);
                const span = column === columns - 1 ? 100 - left : Math.min(100 - left, width * 1.7);
                // Horário próximo de outro compromisso: um ícone discreto no canto (só no que ainda vai acontecer).
                const conflict = !isPastEvent(event) && dayEvents.some(other => other.id !== event.id && tooClose(event, other, keyOf));
                const label = `${eventLabel(event)}${conflict ? '. Menos de 1h30 de outro compromisso' : ''}`;
                // Avatar do corretor só nos blocos largos; nos estreitos (lado a lado), o nome continua no título.
                const broker = span >= 60 ? eventBroker(event) : '';
                // O contorno da cor do fundo separa os blocos que se sobrepõem.
                return <button key={event.id} type="button" title={label} aria-label={label} data-column={column} data-columns={columns} data-conflict={conflict ? '' : undefined} onClick={() => onOpen(event)} className={`absolute overflow-hidden rounded-md px-1.5 py-1 text-left leading-tight ring-1 ring-white transition hover:!z-30 hover:brightness-[0.97] dark:!ring-[color:var(--color-surface)] dark:hover:brightness-125 ${eventTone(event)}`} style={{ top, height: Math.max(bottom - top, 24), left: `calc(${left}% + 2px)`, width: `calc(${span}% - 4px)`, zIndex: 10 + layer }}>
                  <span className="flex items-center gap-1"><span className="min-w-0 flex-1 truncate text-[11px] font-semibold opacity-75">{eventTime(event)}</span>{conflict && <AlertTriangle aria-hidden="true" className="h-3 w-3 shrink-0 text-amber-500 dark:!text-amber-400" />}{broker && <BrokerAvatar name={broker} size="xs" />}</span>
                  <span className="mt-0.5 block break-words text-xs font-semibold leading-snug">{withoutBroker(shortEventTitle(event), broker)}</span>
                </button>;
              })}
              {today && nowMinutes >= WEEK_RANGE_START && nowMinutes <= WEEK_RANGE_END && <div className="pointer-events-none absolute left-0 right-0 z-30 h-px bg-red-500" style={{ top: ((nowMinutes - WEEK_RANGE_START) / 60) * WEEK_HOUR_HEIGHT }}><span className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-red-500" /></div>}
            </div>;
          })}
        </div>
      </div>
    </div>
  </div>;
}

function MobileWeekView({ days, events, todayKey, loading, onCreate, onOpen }) {
  const [showEarlier, setShowEarlier] = useState(false);
  if (loading) return <p className="p-10 text-center text-sm text-slate-500"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />Atualizando agenda...</p>;
  // Na semana atual, os dias que já passaram ficam recolhidos: abre direto em hoje.
  const earlier = days.some(day => dateKey(day) === todayKey) ? days.filter(day => dateKey(day) < todayKey) : [];
  const shownDays = earlier.length && !showEarlier ? days.filter(day => dateKey(day) >= todayKey) : days;
  const earlierCount = events.filter(event => earlier.some(day => eventOccursOn(event, day))).length;
  const dayName = day => `${WEEKDAYS[day.getDay()].toLocaleLowerCase('pt-BR')}, ${day.getDate()}`;
  const earlierRange = earlier.length > 1 ? `${dayName(earlier[0])} a ${dayName(earlier.at(-1))}` : earlier.length ? dayName(earlier[0]) : '';
  return <div className="divide-y divide-slate-100">
    {earlier.length > 0 && <button type="button" aria-expanded={showEarlier} onClick={() => setShowEarlier(current => !current)} className="flex min-h-12 w-full items-center justify-between gap-3 bg-slate-50 px-4 py-2.5 text-left">
      <span className="min-w-0"><span className="block text-sm font-bold text-slate-700">{showEarlier ? 'Ocultar dias anteriores' : 'Dias anteriores'}</span><span className="block text-xs text-slate-500">{earlierRange} ({earlierCount ? countLabel(earlierCount) : 'sem compromissos'})</span></span>
      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${showEarlier ? 'rotate-180' : ''}`} />
    </button>}
    {shownDays.map(day => {
    const dayEvents = events.filter(event => eventOccursOn(event, day));
    const today = dateKey(day) === todayKey;
    return <section key={dateKey(day)} className={today ? 'bg-sky-50/45 dark:!bg-sky-950/45' : 'bg-white'}>
      <header className="flex items-center justify-between gap-3 px-4 py-3"><div className="flex items-center gap-3"><span className={`flex h-10 w-10 flex-col items-center justify-center rounded-xl ${today ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700'}`}><strong className="text-sm leading-none">{day.getDate()}</strong><span className="mt-0.5 text-[10px] font-semibold">{WEEKDAYS[day.getDay()]}</span></span><div><h4 className="text-sm font-bold text-slate-800">{today ? 'Hoje' : sentenceCase(day.toLocaleDateString('pt-BR', { weekday: 'long' }))}</h4><p className="text-xs text-slate-400">{day.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</p></div></div><button type="button" onClick={() => onCreate(day)} aria-label={`Agendar em ${longDayLabel(day)}`} className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-primary"><Plus className="h-4 w-4" /></button></header>
      <div className="space-y-2 px-4 pb-4">{dayEvents.length ? dayEvents.map(event => <AgendaEntry key={event.id} event={event} onOpen={onOpen} />) : <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">Sem compromissos</p>}</div>
    </section>;
  })}</div>;
}

// Lista do mês no celular. No mês atual começa em hoje, com o que já passou recolhido; nos outros meses mostra tudo.
function MobileListView({ cursor, events, monthEvents, emptyText, onOpen }) {
  const [showEarlier, setShowEarlier] = useState(false);
  const today = parseDateKey(dateKey(new Date()));
  const current = cursor.getFullYear() === today.getFullYear() && cursor.getMonth() === today.getMonth();
  const earlier = current ? monthEvents.filter(event => eventEnd(event) <= today) : [];
  const listed = current ? events.filter(event => eventEnd(event) > today) : monthEvents;
  // O que começou antes do período (uma folga em andamento) aparece no primeiro dia mostrado.
  const groupsOf = (list, firstDay) => {
    const groups = new Map();
    for (const event of list) {
      const key = dateKey(eventStart(event) < firstDay ? firstDay : eventStart(event));
      groups.set(key, [...(groups.get(key) || []), event]);
    }
    return [...groups].map(([key, items]) => ({ key, items }));
  };
  const groups = [...(showEarlier ? groupsOf(earlier, cursor) : []), ...groupsOf(listed, current ? today : cursor)];
  return <div className="min-w-0 pb-2">
    {earlier.length > 0 && <button type="button" aria-expanded={showEarlier} onClick={() => setShowEarlier(open => !open)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-left">
      <span className="text-sm font-semibold text-slate-700">{showEarlier ? 'Ocultar dias anteriores' : `Dias anteriores (${countLabel(earlier.length)})`}</span>
      <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-slate-400 transition ${showEarlier ? 'rotate-180' : ''}`} />
    </button>}
    {groups.map(group => <section key={group.key}>
      <div className="sticky top-0 z-10 border-y border-slate-100 bg-slate-50/95 px-4 py-2 backdrop-blur"><h4 className="text-xs font-semibold text-slate-600">{upcomingDateLabel(group.key)}</h4></div>
      <div className="space-y-2 p-3">{group.items.map(event => <AgendaEntry key={event.id} event={event} onOpen={onOpen} />)}</div>
    </section>)}
    {!listed.length && <p className="p-10 text-center text-sm text-slate-500">{emptyText || (current ? 'Nenhum próximo compromisso neste mês.' : 'Nenhum compromisso neste mês.')}</p>}
  </div>;
}

function MobileMonthCalendar({ cursor, days, events, todayKey, loading, onCreate, onOpen }) {
  const defaultSelectedKey = cursor.getMonth() === new Date().getMonth() && cursor.getFullYear() === new Date().getFullYear()
    ? todayKey
    : dateKey(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
  const [selectedKey, setSelectedKey] = useState(defaultSelectedKey);

  if (loading) return <p className="p-10 text-center text-sm text-slate-500"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />Atualizando agenda...</p>;

  const selectedDay = days.find(day => dateKey(day) === selectedKey) || parseDateKey(selectedKey);
  const selectedEvents = events.filter(event => eventOccursOn(event, selectedDay));
  const selectedIsToday = selectedKey === todayKey;

  return <div className="min-w-0 bg-slate-50/50">
    <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
      {WEEKDAYS.map((day, index) => <div key={`${day}-${index}`} className={`py-1.5 text-center text-xs font-semibold ${index === 0 || index === 6 ? 'text-slate-400' : 'text-slate-500'}`}>{day.slice(0, 1)}</div>)}
    </div>
    <div className="grid grid-cols-7 bg-slate-200/70 gap-px">
      {days.map(day => {
        const key = dateKey(day);
        const dayEvents = events.filter(event => eventOccursOn(event, day));
        const currentMonth = day.getMonth() === cursor.getMonth();
        const today = key === todayKey;
        const selected = key === selectedKey;
        const categories = [...new Set(dayEvents.map(eventCategoryIndex))].sort();
        return <button key={key} type="button" onClick={() => setSelectedKey(key)} aria-label={`${longDayLabel(day)}: ${dayEvents.length ? countLabel(dayEvents.length) : 'agenda livre'}`} aria-pressed={selected} aria-current={today ? 'date' : undefined} aria-controls="calendar-day-events" className={`flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden p-1 transition focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${currentMonth ? 'bg-white' : 'bg-slate-50 dark:!bg-[var(--color-background)]'} ${selected ? 'relative z-[1] bg-sky-50 ring-2 ring-inset ring-primary/50 dark:!bg-sky-950/60' : ''}`}>
          <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${today ? 'bg-primary text-white' : currentMonth ? 'text-slate-700' : 'text-slate-400'}`}>{day.getDate()}</span>
          {/* Grade baixa: o dia mostra só os pontos dos tipos; o total fica no rótulo e na lista abaixo. */}
          <span aria-hidden="true" className="flex h-1.5 items-center justify-center gap-0.5">{categories.map(index => <span key={index} className={`h-1.5 w-1.5 rounded-full ${EVENT_LEGEND[index].color}`} />)}</span>
        </button>;
      })}
    </div>
    <section id="calendar-day-events" aria-label="Compromissos do dia selecionado" className="border-t border-slate-200 bg-white p-4">
      <header className="mb-3 flex items-center justify-between gap-3">
        <div className="min-w-0">{selectedIsToday && <p className="text-xs font-semibold text-primary">Hoje</p>}<h4 className="text-base font-bold leading-snug text-slate-900">{longDayLabel(selectedDay)}</h4><p className="text-xs text-slate-400">{selectedEvents.length ? countLabel(selectedEvents.length) : 'Agenda livre'}</p></div>
        <button type="button" onClick={() => onCreate(selectedDay)} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-white shadow-sm"><Plus className="h-4 w-4" />Agendar</button>
      </header>
      <div className="space-y-2">{selectedEvents.length ? selectedEvents.map(event => <AgendaEntry key={event.id} event={event} onOpen={onOpen} />) : <button type="button" onClick={() => onCreate(selectedDay)} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 px-3 py-5 text-sm font-semibold text-slate-400"><CalendarDays className="h-4 w-4" />Adicionar compromisso neste dia</button>}</div>
    </section>
  </div>;
}

const UPCOMING_DAYS = 30;
const UPCOMING_LIMIT = 6;
const sortByStart = list => [...list].sort((a, b) => eventStart(a) - eventStart(b));
const overlapsRangeKey = (event, key) => {
  const [timeMin, timeMax] = key.split('|');
  return eventEnd(event) > new Date(timeMin) && eventStart(event) < new Date(timeMax);
};

// Próximos compromissos: os 6 primeiros com horário; folgas e eventos de dia inteiro entram resumidos até o último deles.
const upcomingGroupsFrom = (list, now = new Date()) => {
  const horizon = addDays(now, UPCOMING_DAYS);
  const active = sortByStart(list.filter(event => eventEnd(event) > now && eventStart(event) < horizon));
  const main = active.filter(event => !isTimeExemptEvent(event)).slice(0, UPCOMING_LIMIT);
  const lastStart = main.length === UPCOMING_LIMIT ? eventStart(main.at(-1)) : horizon;
  const todayStart = parseDateKey(dateKey(now));
  const groups = new Map();
  for (const event of active) {
    if (isTimeExemptEvent(event) ? eventStart(event) > lastStart : !main.includes(event)) continue;
    const key = dateKey(eventStart(event) < todayStart ? todayStart : eventStart(event));
    if (!groups.has(key)) groups.set(key, { key, events: [] });
    groups.get(key).events.push(event);
  }
  return [...groups.values()];
};

const currentTime = () => new Date();

// "Em 35 min", "Em 2h10", "Amanhã às 09:00"; durante o compromisso, "Agora, até 10:30".
const relativeStart = (event, now) => {
  const start = eventStart(event);
  if (start <= now) return `Agora, até ${timeValue(eventEnd(event))}`;
  const minutes = Math.max(1, Math.round((start - now) / 60000));
  if (minutes < 60) return `Em ${minutes} min`;
  const days = Math.round((parseDateKey(dateKey(start)) - parseDateKey(dateKey(now))) / (24 * 60 * 60 * 1000));
  if (days === 0 && minutes < 6 * 60) return `Em ${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60).padStart(2, '0') : ''}`;
  if (days === 0) return `Hoje às ${timeValue(start)}`;
  if (days === 1) return `Amanhã às ${timeValue(start)}`;
  return `${WEEKDAYS[start.getDay()]}, ${start.getDate()} ${SHORT_MONTHS[start.getMonth()]} às ${timeValue(start)}`;
};

// O próximo compromisso em destaque, com o que se usa na hora de sair: Maps e WhatsApp.
function NextEventCard({ event, now, properties, onOpen }) {
  const category = eventCategoryIndex(event);
  const tone = TYPE_PALETTE[category];
  const start = eventStart(event);
  const end = eventEnd(event);
  const broker = eventBroker(event);
  const property = properties.find(item => String(item.id) === String(event.propertyId || ''));
  const copy = () => copyForWhatsApp({ title: event.title, date: dateKey(start), allDay: false, startTime: timeValue(start), endTime: timeValue(end), location: event.location, description: event.description, sourceUrl: property?.sourceUrl });
  const action = 'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-bold text-slate-700 shadow-sm ring-1 ring-black/5 transition hover:bg-slate-50 dark:!bg-white/10 dark:!text-slate-100 dark:!ring-white/10 dark:hover:!bg-white/15';
  return <article data-next-event="" aria-label="Próximo compromisso" className={`rounded-2xl border-l-4 p-3.5 ${tone.bar} ${tone.soft}`}>
    <div className="flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:!text-slate-300"><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />{category < 3 ? `Próxima ${EVENT_LEGEND[category].label.toLocaleLowerCase('pt-BR')}` : 'Próximo compromisso'}</span>
      <span data-next-when="" className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800 shadow-sm dark:!bg-black/30 dark:!text-white">{relativeStart(event, now)}</span>
    </div>
    <button type="button" onClick={() => onOpen(event)} title={event.title} className={`mt-2 block w-full text-left ${tone.text}`}>
      <span className="line-clamp-2 text-[15px] font-bold leading-snug">{withoutBroker(shortEventTitle(event), broker)}</span>
      <span className="mt-1.5 flex min-w-0 items-center gap-2 text-xs font-semibold"><span className="shrink-0 tabular-nums opacity-80">{timeValue(start)} – {timeValue(end)}</span>{broker && <span className="flex min-w-0 items-center gap-1.5"><BrokerAvatar name={broker} size="xs" /><span className="truncate opacity-80">{broker}</span></span>}</span>
      {event.location && <span className="mt-1 flex items-start gap-1 text-xs opacity-75"><MapPin className="mt-0.5 h-3 w-3 shrink-0" /><span className="line-clamp-2">{event.location}</span></span>}
    </button>
    <div className="mt-3 grid grid-cols-2 gap-1.5">
      {event.location && <a href={mapsUrl(event.location)} target="_blank" rel="noreferrer" title="Abrir no Maps" className={action}><MapPin className="h-3.5 w-3.5" />Maps</a>}
      <button type="button" onClick={copy} title="Copiar para WhatsApp" className={`${action} ${event.location ? '' : 'col-span-2'}`}><Copy className="h-3.5 w-3.5" />WhatsApp</button>
    </div>
  </article>;
}

// Os demais: linha leve, hora numa coluna à esquerda, barra do tipo e o corretor à direita.
function UpcomingRow({ event, onOpen }) {
  const broker = eventBroker(event);
  const fullLabel = eventLabel(event);
  return <button type="button" onClick={() => onOpen(event)} title={fullLabel} aria-label={fullLabel} className="flex w-full min-w-0 items-start gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50 dark:hover:!bg-white/[0.05]">
    <span className="w-10 shrink-0 text-xs font-bold tabular-nums leading-5 text-slate-700 dark:!text-slate-200">{eventTime(event)}</span>
    <span aria-hidden="true" className={`w-[3px] shrink-0 self-stretch rounded-full ${TYPE_PALETTE[eventCategoryIndex(event)].dot}`} />
    <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold leading-5 text-slate-800 dark:!text-slate-100">{withoutBroker(shortEventTitle(event), broker)}</span>{event.location && <span className="block truncate text-xs leading-5 text-slate-500 dark:!text-slate-400">{event.location}</span>}</span>
    {broker && <BrokerAvatar name={broker} />}
  </button>;
}

// Filtro por corretor: botão com o nome escolhido e lista com as iniciais, como nos compromissos.
function BrokerFilter({ value, people, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useCloseOnOutsideClick(rootRef, open, close);
  // Ao abrir, o foco vai para a opção atual; as setas andam pela lista.
  useEffect(() => {
    if (open) rootRef.current?.querySelector('[role="option"][aria-selected="true"]')?.focus();
  }, [open]);
  const move = event => {
    const options = [...rootRef.current.querySelectorAll('[role="option"]')];
    const current = options.indexOf(document.activeElement);
    const next = { ArrowDown: Math.min(current + 1, options.length - 1), ArrowUp: Math.max(current - 1, 0), Home: 0, End: options.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    options[next]?.focus();
  };
  const choose = next => {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus();
  };
  const selected = people.find(person => person.value === value);
  return <div ref={rootRef} className="relative shrink-0">
    <button ref={triggerRef} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={`Filtrar por corretor: ${selected?.label || 'todos'}`} onClick={() => setOpen(current => !current)} className={`inline-flex h-11 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 sm:h-9 ${selected ? 'border-primary bg-primary/10 text-primary' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
      <UserRound aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="max-w-[9rem] truncate">{selected ? selected.label : <><span className="sm:hidden">Corretores</span><span className="hidden sm:inline">Todos os corretores</span></>}</span>
      <ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 transition ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div role="listbox" aria-label="Corretores" onKeyDown={move} className="absolute left-0 top-full z-50 mt-1.5 max-h-80 w-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
      {[{ value: '', label: 'Todos os corretores' }, ...people].map(person => {
        const active = person.value === value;
        return <button key={person.value} type="button" role="option" aria-selected={active} onClick={() => choose(person.value)} className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition focus-visible:outline-none sm:min-h-10 ${active ? 'bg-primary/10 font-semibold text-primary' : 'text-slate-700 hover:bg-slate-100 focus-visible:bg-slate-100'}`}>
          {person.value ? <BrokerAvatar name={person.label} /> : <span className="flex h-6 w-6 shrink-0 items-center justify-center text-slate-500"><UsersRound aria-hidden="true" className="h-4 w-4" /></span>}
          <span className="min-w-0 flex-1 truncate">{person.label}</span>
          {active && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
        </button>;
      })}
    </div>}
  </div>;
}

function UpcomingPanel({ status, events, filtersActive, emptyText, properties, onOpen }) {
  // Redesenha a cada minuto para o "em 35 min" acompanhar o relógio.
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(tick => tick + 1), 60 * 1000);
    return () => clearInterval(timer);
  }, []);
  const now = currentTime();
  const groups = upcomingGroupsFrom(events, now);
  const next = groups.flatMap(group => group.events).find(event => !isTimeExemptEvent(event));
  const rest = groups.map(group => ({ ...group, events: group.events.filter(event => event !== next) })).filter(group => group.events.length);
  return <section aria-labelledby="upcoming-title" className="app-card p-4">
    <div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><Clock3 className="h-4 w-4" /></span><div><h3 id="upcoming-title" className="font-bold text-slate-900">Próximos compromissos</h3><p className="text-xs text-slate-500">{filtersActive ? 'A partir de agora, com os filtros' : 'A partir de agora'}</p></div></div>
    <div className="mt-4 space-y-4">
      {status === 'loading'
        ? <p className="flex items-center justify-center gap-2 p-5 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</p>
        : status === 'error'
          ? <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-400">Não foi possível carregar os próximos compromissos.</p>
          : groups.length
            ? <>
              {next && <NextEventCard event={next} now={now} properties={properties} onOpen={onOpen} />}
              {rest.map(group => <div key={group.key}>
                <p className="mb-1 px-2 text-xs font-semibold text-slate-500">{upcomingDateLabel(group.key)}</p>
                <div className="space-y-0.5">{group.events.map(event => isAllDay(event)
                  ? <div key={event.id} className="py-1"><AllDayBand event={event} size="md" onClick={() => onOpen(event)} /></div>
                  : <UpcomingRow key={event.id} event={event} onOpen={onOpen} />)}</div>
              </div>)}
            </>
            : <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-400">{emptyText}</p>}
    </div>
  </section>;
}

const VIEW_KEY = 'motive-agenda-view';
const AUTO_REFRESH_MS = 2 * 60 * 1000;
const FOCUS_REFRESH_MS = 30 * 1000;

export default function CalendarPage() {
  const mobile = useMobileLayout();
  const [searchParams, setSearchParams] = useSearchParams();
  // No computador abre na semana (ou na última escolha); no celular, na lista. O modo "month" é a lista do celular.
  const [viewMode, setViewMode] = useState(() => (mobile || window.localStorage.getItem(VIEW_KEY) === 'month' ? 'month' : 'week'));
  const [cursor, setCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [weekCursor, setWeekCursor] = useState(() => new Date());
  // Compromissos por período já carregado ("início|fim"): voltar a um deles é instantâneo e a atualização acontece por trás.
  const [periodCache, setPeriodCache] = useState(() => new Map());
  // "Próximos compromissos" tem busca própria e não depende do mês exibido.
  const [upcoming, setUpcoming] = useState({ status: 'loading', events: [] });
  const [properties, setProperties] = useState([]);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [expandedDay, setExpandedDay] = useState(null);
  const [initialDate, setInitialDate] = useState(null);
  const [initialTime, setInitialTime] = useState(null);
  const [initialPropertyId] = useState(() => searchParams.get('newProperty'));
  // Tipos escolhidos no filtro; nenhum escolhido mostra todos.
  const [categories, setCategories] = useState(() => new Set());
  const [team, setTeam] = useState([]);
  const dialogOpenRef = useRef(false);
  const quietRef = useRef(false);
  const [brokerFilter, setBrokerFilter] = useState('');

  // Só as semanas que o mês ocupa (5 ou 6 linhas).
  const grid = useMemo(() => {
    const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = addDays(monthStart, -monthStart.getDay());
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const total = Math.ceil((monthStart.getDay() + daysInMonth) / 7) * 7;
    const days = Array.from({ length: total }, (_, index) => addDays(start, index));
    return { start, end: addDays(start, total), days };
  }, [cursor]);

  const week = useMemo(() => {
    const normalized = parseDateKey(dateKey(weekCursor));
    const start = addDays(normalized, -normalized.getDay());
    return { start, end: addDays(start, 7), days: Array.from({ length: 7 }, (_, index) => addDays(start, index)) };
  }, [weekCursor]);
  const visibleRange = viewMode === 'week' ? week : grid;
  const rangeKey = `${visibleRange.start.toISOString()}|${visibleRange.end.toISOString()}`;

  useEffect(() => {
    Promise.all([fetchCalendarStatus(), fetchProperties()])
      .then(([status, propertyList]) => {
        setConfigured(Boolean(status.configured));
        const nextProperties = Array.isArray(propertyList) ? propertyList : [];
        setProperties(nextProperties);
        const property = initialPropertyId ? nextProperties.find(item => String(item.id) === initialPropertyId) : null;
        if (property) setEditor({ new: true, property });
      })
      .catch(requestError => setError(requestError.message));
  }, [initialPropertyId]);

  // Sem a lista da equipe, ficam os nomes já usados na agenda.
  useEffect(() => { fetchCalendarBrokers().then(setTeam).catch(() => {}); }, []);

  // Mudanças feitas no celular ou por outra pessoa entram sozinhas: ao voltar para a tela e a cada 2 minutos.
  // Com um compromisso aberto a atualização espera, para não atropelar o que está sendo salvo.
  useEffect(() => { dialogOpenRef.current = Boolean(editor || viewing); }, [editor, viewing]);
  useEffect(() => {
    let last = Date.now();
    const refreshAfter = minimum => {
      if (document.hidden || dialogOpenRef.current || Date.now() - last < minimum) return;
      last = Date.now();
      quietRef.current = true;
      setRevision(value => value + 1);
    };
    const onReturn = () => refreshAfter(FOCUS_REFRESH_MS);
    const timer = setInterval(() => refreshAfter(0), AUTO_REFRESH_MS);
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, []);

  useEffect(() => {
    let active = true;
    // Falha numa atualização automática não cobre a tela: os compromissos já carregados continuam.
    const quiet = quietRef.current;
    quietRef.current = false;
    const timeMin = visibleRange.start.toISOString();
    const timeMax = visibleRange.end.toISOString();
    fetchCalendarEvents(timeMin, timeMax)
      .then(result => {
        if (!active) return;
        const list = Array.isArray(result.events) ? result.events : [];
        setPeriodCache(current => new Map(current).set(`${timeMin}|${timeMax}`, list));
        setError('');
        setConfigured(true);
      })
      .catch(requestError => {
        if (!active || quiet) return;
        setError(requestError.message);
        if (/configure/i.test(requestError.message)) setConfigured(false);
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [revision, visibleRange.end, visibleRange.start]);

  useEffect(() => {
    if (mobile) return undefined;
    let active = true;
    const from = new Date();
    fetchCalendarEvents(from.toISOString(), addDays(from, UPCOMING_DAYS).toISOString())
      .then(result => active && setUpcoming({ status: 'ready', events: Array.isArray(result.events) ? result.events : [] }))
      .catch(() => active && setUpcoming(current => ({ ...current, status: current.status === 'ready' ? 'ready' : 'error' })));
    return () => { active = false; };
  }, [mobile, revision]);

  const knownEvents = useMemo(() => [...new Map([...periodCache.values()].flat().map(event => [event.id, event])).values()], [periodCache]);
  const seenBrokers = useMemo(() => [...knownEvents, ...upcoming.events].map(eventBroker).filter(Boolean), [knownEvents, upcoming.events]);
  const brokers = useMemo(() => brokerDirectory([...team, ...seenBrokers]), [seenBrokers, team]);
  // No filtro entram só os corretores com compromissos.
  const brokerOptions = useMemo(() => {
    const seen = new Set(seenBrokers.map(brokers.keyOf));
    return brokers.people.filter(person => seen.has(person.value));
  }, [brokers, seenBrokers]);

  const closeEditor = () => {
    setEditor(null);
    setInitialDate(null);
    setInitialTime(null);
    if (searchParams.has('newProperty')) {
      setSearchParams(current => {
        const next = new URLSearchParams(current);
        next.delete('newProperty');
        return next;
      }, { replace: true });
    }
  };
  const saved = event => {
    setPeriodCache(current => new Map([...current].map(([key, list]) => {
      const others = list.filter(item => item.id !== event.id);
      return [key, overlapsRangeKey(event, key) ? sortByStart([...others, event]) : others];
    })));
    setUpcoming(current => ({ ...current, events: sortByStart([...current.events.filter(item => item.id !== event.id), event]) }));
    closeEditor();
  };
  const removed = eventId => {
    setPeriodCache(current => new Map([...current].map(([key, list]) => [key, list.filter(item => item.id !== eventId)])));
    setUpcoming(current => ({ ...current, events: current.events.filter(item => item.id !== eventId) }));
    setViewing(null);
    closeEditor();
  };
  const reload = () => {
    setLoading(true);
    setRevision(value => value + 1);
  };
  const changeViewMode = nextMode => {
    if (nextMode === viewMode) return;
    // Mês e semana mostram a mesma época: ir de março para a semana abre em março, não em hoje.
    const today = new Date();
    if (nextMode === 'week') {
      setLoading(true);
      const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      if (today >= cursor && today < monthEnd) setWeekCursor(today);
      else if (week.end <= cursor || week.start >= monthEnd) setWeekCursor(cursor);
    } else if (viewMode === 'week') {
      setLoading(true);
      const reference = today >= week.start && today < week.end ? today : addDays(week.start, 3);
      setCursor(new Date(reference.getFullYear(), reference.getMonth(), 1));
    }
    setViewMode(nextMode);
    if (!mobile) window.localStorage.setItem(VIEW_KEY, nextMode === 'week' ? 'week' : 'month');
  };
  const goToPeriod = amount => {
    setLoading(true);
    if (viewMode === 'week') setWeekCursor(current => addDays(current, amount * 7));
    else setCursor(current => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  };
  const goToToday = () => {
    const today = new Date();
    setLoading(true);
    setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
    setWeekCursor(today);
  };
  const createAt = (day, time = null) => {
    setInitialDate(day);
    setInitialTime(time);
    setEditor({ new: true });
  };
  const openEvent = event => setViewing(event);
  const editEvent = event => {
    setViewing(null);
    setEditor(event);
  };
  const toggleCategory = index => setCategories(current => {
    const next = new Set(current);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    return next;
  });
  const clearFilters = () => {
    setCategories(new Set());
    setBrokerFilter('');
  };

  const todayKey = dateKey(new Date());
  const cachedEvents = periodCache.get(rangeKey);
  const stale = !cachedEvents;
  const periodLoading = stale && loading;
  const filtersActive = categories.size > 0 || Boolean(brokerFilter);
  const matchesFilters = event => (!categories.size || categories.has(eventCategoryIndex(event))) && (!brokerFilter || brokers.keyOf(eventBroker(event)) === brokerFilter);
  const shownEvents = (cachedEvents || []).filter(matchesFilters);
  const visibleEvents = shownEvents.filter(event => eventEnd(event) > visibleRange.start && eventStart(event) < visibleRange.end);
  // O contador considera só o mês (ou a semana) do título, não os dias vizinhos da grade.
  const periodStart = viewMode === 'week' ? week.start : cursor;
  const periodEnd = viewMode === 'week' ? week.end : new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  const periodAll = (cachedEvents || []).filter(event => eventEnd(event) > periodStart && eventStart(event) < periodEnd);
  const periodEvents = periodAll.filter(matchesFilters);
  const countText = periodLoading
    ? 'Carregando…'
    : filtersActive ? `${periodEvents.length} de ${countLabel(periodAll.length)}` : countLabel(periodEvents.length);
  const emptyFilteredText = 'Nenhum compromisso com os filtros escolhidos.';
  const periodTitle = viewMode === 'week'
    ? weekRangeTitle(week.start, addDays(week.end, -1))
    : `${MONTHS[cursor.getMonth()]} de ${cursor.getFullYear()}`;
  const viewButton = (mode, label, extra = '') => <button type="button" onClick={() => changeViewMode(mode)} aria-pressed={viewMode === mode} className={`min-w-0 rounded-lg text-xs font-bold transition ${extra} ${viewMode === mode ? 'bg-white text-primary shadow-sm' : 'text-slate-500'}`}>{label}</button>;
  const refreshButton = <Button variant="secondary" size="icon" aria-label="Atualizar agenda" title="Atualizar agenda" onClick={reload}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></Button>;
  const brokerChoices = brokerFilter && !brokerOptions.some(option => option.value === brokerFilter)
    ? [...brokerOptions, { value: brokerFilter, label: brokerFilter }]
    : brokerOptions;

  // A legenda é também o filtro por tipo; o corretor fica no mesmo lugar.
  const filterBar = <div role="group" aria-label="Filtros da agenda" className="flex items-center gap-2 border-b border-slate-100 bg-white px-3 py-2 sm:px-4">
    {brokerChoices.length > 0 && <BrokerFilter value={brokerFilter} people={brokerChoices} onChange={setBrokerFilter} />}
    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
      {EVENT_LEGEND.map((item, index) => {
        const pressed = categories.has(index);
        const name = item.label.toLocaleLowerCase('pt-BR');
        return <button key={item.label} type="button" aria-pressed={pressed} onClick={() => toggleCategory(index)} title={pressed ? `Tirar o filtro: ${name}` : `Mostrar só: ${name}`} className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 sm:h-9 ${pressed ? 'border-primary bg-primary/10 text-primary' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><span aria-hidden="true" className={`h-2 w-2 rounded-full ${item.color}`} />{item.label}</button>;
      })}
    </div>
    {filtersActive && <button type="button" onClick={clearFilters} className="shrink-0 rounded-md px-1 text-[13px] font-semibold text-primary hover:underline">Limpar filtros</button>}
  </div>;

  return <div className="mx-auto flex min-h-full max-w-[1600px] flex-col p-3 sm:p-4 lg:p-6">
    {!configured && <div role="alert" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900"><p className="font-bold">Falta concluir a conexão com o Google Agenda</p><p className="mt-1 text-sm">Ative a Calendar API, compartilhe a agenda com a conta de serviço e configure <code className="font-bold">GOOGLE_CALENDAR_ID</code> no servidor.</p></div>}
    {error && configured && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><span>{error}</span><button type="button" className="font-bold underline" onClick={reload}>Tentar novamente</button></div>}

    <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      {/* Altura mínima: com poucos compromissos, a lista de corretores aberta ainda cabe no quadro. */}
      <section className="app-card min-h-[33rem] min-w-0 overflow-hidden">
        {mobile ? <header className="border-b border-slate-100 p-3">
          <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
            <div className="flex items-center gap-1"><Button variant="secondary" size="sm" onClick={goToToday}>Hoje</Button><button type="button" onClick={() => goToPeriod(-1)} aria-label={viewMode === 'week' ? 'Semana anterior' : 'Mês anterior'} className="flex h-9 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-5 w-5" /></button><button type="button" onClick={() => goToPeriod(1)} aria-label={viewMode === 'week' ? 'Próxima semana' : 'Próximo mês'} className="flex h-9 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><ChevronRight className="h-5 w-5" /></button></div>
            <h3 className="min-w-0 truncate text-right text-base font-bold text-slate-900">{periodTitle}</h3>
          </div>
          <div className="mt-3 flex min-w-0 items-center gap-2">
            <div className="grid min-w-0 flex-1 grid-cols-3 rounded-xl bg-slate-100 p-1">
              {viewButton('month', 'Lista', 'px-1 py-2')}
              {viewButton('calendar', 'Calendário', 'px-1 py-2')}
              {viewButton('week', 'Semana', 'px-1 py-2')}
            </div>
            {refreshButton}
            <Button size="icon" aria-label="Agendar" title="Agendar" onClick={() => createAt(null)}><Plus className="h-5 w-5" /></Button>
          </div>
        </header> : <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="secondary" size="sm" onClick={goToToday}>Hoje</Button>
            <button type="button" onClick={() => goToPeriod(-1)} aria-label={viewMode === 'week' ? 'Semana anterior' : 'Mês anterior'} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-5 w-5" /></button>
            <button type="button" onClick={() => goToPeriod(1)} aria-label={viewMode === 'week' ? 'Próxima semana' : 'Próximo mês'} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><ChevronRight className="h-5 w-5" /></button>
            <div className="ml-1 min-w-0">
              <h3 className="truncate text-lg font-bold leading-6 text-slate-900">{periodTitle}</h3>
              <p data-period-count className="text-xs font-semibold text-slate-500">{countText}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">{viewButton('month', 'Mês', 'px-3 py-1.5')}{viewButton('week', 'Semana', 'px-3 py-1.5')}</div>
            {refreshButton}
            <Button onClick={() => createAt(null)}><Plus className="h-4 w-4" />Agendar</Button>
          </div>
        </header>}

        {filterBar}

        <div className="relative">
        {!mobile && periodLoading && <div role="status" className="pointer-events-none absolute inset-x-0 top-24 z-40 flex justify-center"><span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 shadow-lg"><Loader2 className="h-4 w-4 animate-spin text-primary" />Carregando agenda…</span></div>}
        <div className={`transition-opacity duration-200 ${!mobile && periodLoading ? 'opacity-50' : ''}`}>
        {mobile ? viewMode === 'week'
          ? <MobileWeekView key={`${dateKey(week.days[0])}-${todayKey}`} days={week.days} events={visibleEvents} todayKey={todayKey} loading={periodLoading} onCreate={createAt} onOpen={openEvent} />
          : viewMode === 'calendar'
            ? <MobileMonthCalendar key={`${cursor.getFullYear()}-${cursor.getMonth()}-${todayKey}`} cursor={cursor} days={grid.days} events={visibleEvents} todayKey={todayKey} loading={periodLoading} onCreate={createAt} onOpen={openEvent} />
            : periodLoading ? <p className="p-10 text-center text-sm text-slate-500"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />Atualizando agenda...</p>
              : <MobileListView key={dateKey(cursor)} cursor={cursor} events={visibleEvents} monthEvents={periodEvents} emptyText={filtersActive ? emptyFilteredText : ''} onOpen={openEvent} />
          : viewMode === 'week' ? <WeekView days={week.days} events={visibleEvents} todayKey={todayKey} keyOf={brokers.keyOf} onCreate={createAt} onOpen={openEvent} /> : <div>
          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50">{WEEKDAYS.map((day, index) => <div key={day} className={`px-2 py-2 text-center text-xs font-semibold text-slate-500 ${index === 0 || index === 6 ? 'bg-slate-100/70 dark:!bg-[var(--color-surface-muted)]' : ''}`}>{day}</div>)}</div>
          <div className="grid grid-cols-7">{grid.days.map(day => {
            const dayEvents = shownEvents.filter(event => eventOccursOn(event, day));
            const allDayEvents = dayEvents.filter(isAllDay);
            const timedEvents = dayEvents.filter(event => !isAllDay(event));
            const bands = allDayEvents.slice(0, 2);
            const chips = timedEvents.slice(0, allDayEvents.length ? 2 : 3);
            const hidden = dayEvents.length - bands.length - chips.length;
            const currentMonth = day.getMonth() === cursor.getMonth();
            const today = dateKey(day) === todayKey;
            const weekend = day.getDay() === 0 || day.getDay() === 6;
            return <div key={dateKey(day)} data-day={dateKey(day)} className={`group relative min-h-[112px] border-b border-r border-slate-100 p-1.5 ${today ? 'bg-sky-100/70 shadow-[inset_0_4px_0_0_rgb(14_165_233_/_0.7)] dark:!bg-sky-950/60' : currentMonth ? weekend ? 'bg-slate-50/75 dark:!bg-[var(--color-surface-muted)]' : 'bg-white' : 'bg-slate-100/60 dark:!bg-[var(--color-background)]'}`}>
              <button type="button" onClick={() => createAt(day)} aria-label={`Agendar em ${longDayLabel(day)}`} className="absolute inset-0 z-0 transition hover:bg-primary/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40" />
              <div className="pointer-events-none relative z-[1] mb-1 flex items-center justify-between">
                <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${today ? 'bg-primary text-white' : currentMonth ? 'text-slate-700' : 'text-slate-300'}`}>{day.getDate()}</span>
                <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5 text-primary opacity-0 transition group-hover:opacity-100" />
              </div>
              <div className="pointer-events-none relative z-[1] space-y-1 [&>*]:pointer-events-auto">
                {bands.map(event => <AllDayBand key={event.id} event={event} onClick={() => openEvent(event)} />)}
                {chips.map(event => <AgendaEvent key={event.id} event={event} compact short onClick={() => openEvent(event)} />)}
                {hidden > 0 && <button type="button" onClick={() => setExpandedDay({ day, events: dayEvents })} aria-label={`Ver os ${countLabel(dayEvents.length)} de ${longDayLabel(day)}`} className="rounded px-1.5 text-[11px] font-semibold text-primary hover:underline">+{hidden} mais</button>}
              </div>
            </div>;
          })}</div>
        </div>}
        </div>
        </div>
      </section>

      <aside className="hidden space-y-4 lg:block">
        <UpcomingPanel status={upcoming.status} events={upcoming.events.filter(matchesFilters)} filtersActive={filtersActive} emptyText={filtersActive ? emptyFilteredText : `Nenhum compromisso nos próximos ${UPCOMING_DAYS} dias.`} properties={properties} onOpen={openEvent} />
      </aside>
    </div>

    {viewing && <EventDetails event={viewing} properties={properties} onClose={() => setViewing(null)} onEdit={editEvent} onDeleted={removed} />}
    {editor && <EventModal event={editor.new ? null : editor} initialDate={initialDate} initialTime={initialTime} initialProperty={editor.property} properties={properties} events={knownEvents} brokers={brokers} onClose={closeEditor} onSaved={saved} />}
    {expandedDay && <DayEventsModal day={expandedDay.day} events={expandedDay.events} onClose={() => setExpandedDay(null)} onSelect={event => { setExpandedDay(null); openEvent(event); }} />}
  </div>;
}

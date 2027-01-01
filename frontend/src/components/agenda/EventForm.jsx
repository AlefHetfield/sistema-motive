import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import FancySelect from '../FancySelect';
import Button from '../ui/Button';
import { controlClass, formLabelClass, textAreaClass } from '../ui/styles';
import { fetchCalendarEvents } from '../../services/api';
import useUnsaved from '../../hooks/useUnsaved';
import { addDaysKey, atMinutes, clock, dateKey, minutesOfDay, parseDateKey, shortDateLabel } from '../../utils/agendaDates';
import {
  autoTitle, countLabel, EVENT_TYPES, eventMessage, eventTime, eventType, eventTypeInfo, followTitle, lastDayKey, occursOn, placeInTime, propertyLabel, propertyPlace, propertyPrice, swapTitleType, TITLE_TYPE_PREFIX, titlePeople,
} from '../../utils/agendaEvents';
import { freeStarts, mainStarts, suggestedStart } from '../../utils/agendaTimeline';
import { eventBroker, eventEnd, eventStart, findConflicts, isAllDay } from '../../utils/calendarRules';
import copyText from './copyText';
import { DateField, TimeField } from './DateTimeFields';
import DayRuler from './DayRuler';
import Drawer from './Drawer';
import PropertyShot from './PropertyShot';
import { TONES } from './tones';

const VISIT = 90;
const LAST_MINUTE = 24 * 60 - 15;
const OTHER_BROKER = '__outro';
const textLink = 'font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm';

const Field = ({ label, children }) => <label className="block min-w-0"><span className={formLabelClass}>{label}</span>{children}</label>;

// Corretor escolhido na lista (equipe e nomes já usados na agenda), para o mesmo nome não ser escrito de dois jeitos.
function BrokerField({ label, value, people, onChange }) {
  const [typing, setTyping] = useState(false);
  const names = people.map(person => person.label);
  if (value && !names.includes(value)) names.unshift(value);
  return <div className="min-w-0">
    <span className={`${formLabelClass} flex items-baseline justify-between gap-2`}>{label}{typing && <button type="button" onClick={() => setTyping(false)} className={textLink}>Ver lista</button>}</span>
    {typing
      ? <input autoFocus maxLength={120} aria-label={label} className={controlClass} value={value} onChange={event => onChange(event.target.value)} placeholder="Nome do corretor" />
      : <FancySelect searchable={names.length > 7} searchPlaceholder="Buscar corretor..." ariaLabel={label} value={value} onChange={next => { if (next === OTHER_BROKER) { setTyping(true); onChange(''); } else onChange(next); }} options={[{ value: '', label: 'Não informado' }, ...names.map(name => ({ value: name, label: name })), { value: OTHER_BROKER, label: 'Outro nome…' }]} />}
  </div>;
}

// Título escrito à mão, com os nomes que valiam na hora: é por eles que se acha o que trocar depois.
const write = (form, title, property) => ({ ...form, title, written: { title, clientName: form.clientName, brokerName: form.brokerName, place: propertyPlace(property) } });

const startingForm = (event, { day, minutes, broker = '', property, duration = VISIT }, propertyOf) => {
  if (!event) {
    const suggestion = suggestedStart(day);
    const start = minutes ?? suggestion.minutes;
    const identity = { eventType: 'visita', clientName: '', brokerName: broker };
    return {
      ...identity, title: autoTitle(identity, property), written: null, propertyId: String(property?.id || ''), location: property?.address || '', description: '',
      allDay: false, date: minutes === undefined ? suggestion.day : day, endDate: minutes === undefined ? suggestion.day : day, start, end: Math.min(start + duration, LAST_MINUTE),
    };
  }
  const linked = propertyOf(event);
  const people = titlePeople(event, linked);
  const identity = { eventType: eventType(event).value, clientName: people.clientName, brokerName: people.brokerName || eventBroker(event) };
  const allDay = isAllDay(event);
  const start = allDay ? suggestedStart(dateKey(eventStart(event))).minutes : minutesOfDay(eventStart(event));
  const date = dateKey(eventStart(event));
  // Título diferente do automático foi escrito à mão: não é refeito sozinho.
  const { title, written } = event.title === autoTitle(identity, linked) ? { title: event.title, written: null } : write(identity, event.title, linked);
  return {
    ...identity, title, written,
    propertyId: String(event.propertyId || ''), location: event.location || '', description: event.description || '', allDay, date,
    endDate: allDay ? lastDayKey(event) : date, start,
    end: allDay ? start + VISIT : dateKey(eventEnd(event)) === date ? minutesOfDay(eventEnd(event)) : LAST_MINUTE,
  };
};

/** Cria (`event` nulo, começando com `initial`: { day, minutes, broker, property }) ou edita um compromisso. */
export default function EventForm({ event, initial = {}, agenda, onClose, onSave, onUnsaved }) {
  const { properties, propertyOf, brokers, team } = agenda;
  const [form, setForm] = useState(() => startingForm(event, initial, propertyOf));
  useUnsaved(onUnsaved, form);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [moreOpen, setMoreOpen] = useState(() => Boolean(event?.description));
  const titleRef = useRef(null);
  const moreRef = useRef(null);

  const type = eventTypeInfo(form.eventType);
  const isDayOff = type.value === 'folga';
  const propertyFor = values => propertyOf({ propertyId: values.propertyId });
  // Folga não leva imóvel, cliente nem endereço.
  const property = isDayOff ? undefined : propertyFor(form);
  const automaticTitle = autoTitle(form, property);
  const title = form.title.trim() || automaticTitle || '';

  const withTitle = next => {
    if (next.written) return { ...next, title: followTitle(next.written, { ...next, place: propertyPlace(propertyFor(next)) }) };
    const generated = autoTitle(next, propertyFor(next));
    return generated === null ? next : { ...next, title: generated };
  };
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const setIdentity = (key, value) => setForm(current => withTitle({ ...current, [key]: value }));
  const chooseProperty = value => setForm(current => withTitle({ ...current, propertyId: value, location: propertyFor({ propertyId: value })?.address || current.location }));
  const chooseType = value => setForm(current => {
    if (current.eventType === value) return current;
    const next = { ...current, eventType: value };
    // Folga já vem como dia inteiro; ao sair dela, volta a ter horário.
    if (value === 'folga') next.allDay = true;
    else if (current.eventType === 'folga') next.allDay = false;
    if (current.written) return write(next, swapTitleType(current.title, value), propertyFor(next));
    if (!eventTypeInfo(value).auto) return { ...next, title: current.title.replace(TITLE_TYPE_PREFIX, '').trim() };
    return withTitle(next);
  });
  const chooseDate = value => setForm(current => ({ ...current, date: value, endDate: current.endDate < value ? value : current.endDate }));
  // Mudar o início leva o fim junto: a duração escolhida continua.
  const chooseStart = value => setForm(current => ({ ...current, start: value, end: Math.min(value + (current.end - current.start), LAST_MINUTE) }));
  const editTitle = value => setForm(current => (value.trim() ? write(current, value, propertyFor(current)) : { ...current, title: value, written: null }));
  const openMore = focusTitle => {
    setMoreOpen(true);
    setTimeout(() => { if (focusTitle) titleRef.current?.focus(); moreRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }, 0);
  };

  // Os dias escolhidos são conferidos no Google, mesmo que a tela ainda não tenha passado por eles.
  const lastDay = form.allDay ? form.endDate : form.date;
  const days = `${form.date}|${lastDay}`;
  const [checked, setChecked] = useState({ days: '', events: [] });
  useEffect(() => {
    let active = true;
    fetchCalendarEvents(parseDateKey(form.date).toISOString(), parseDateKey(addDaysKey(lastDay, 1)).toISOString())
      .then(result => { if (active) setChecked({ days, events: Array.isArray(result.events) ? result.events : [] }); })
      .catch(() => {});
    return () => { active = false; };
  }, [days, form.date, lastDay]);
  const dayEvents = (checked.days === days ? checked.events : agenda.events).filter(item => item.id !== event?.id);
  const broker = form.brokerName.trim();
  const timing = form.allDay
    ? { allDay: true, start: form.date, end: addDaysKey(form.endDate, 1) }
    : { allDay: false, start: atMinutes(form.date, form.start).toISOString(), end: atMinutes(form.date, form.end).toISOString() };
  const conflicts = findConflicts({
    id: event?.id, eventType: type.value, title: '', brokerName: broker,
    ...(form.allDay ? { start: { date: timing.start }, end: { date: timing.end } } : { start: { dateTime: timing.start }, end: { dateTime: timing.end } }),
  }, dayEvents, brokers.keyOf);
  const list = (items, withDay) => items.slice(0, 4).map(item => `${withDay ? `${shortDateLabel(dateKey(eventStart(item)))}, ` : ''}${eventTime(item).toLocaleLowerCase('pt-BR')} ${item.title}`).join('; ') + (items.length > 4 ? ` e mais ${items.length - 4}` : '');
  const warnings = [
    conflicts.dayOff && { title: `${broker} está de folga nesse dia`, text: 'Confirme com o corretor ou escolha outra data.' },
    conflicts.booked.length > 0 && { title: `${broker} já tem ${countLabel(conflicts.booked.length)} nesse período`, text: `${list(conflicts.booked, true)}.` },
    conflicts.nearby.length > 0 && { title: 'Horários muito próximos', text: `Menos de 1h30 de diferença: ${list(conflicts.nearby)}.` },
  ].filter(Boolean);
  const free = form.allDay ? [] : mainStarts(freeStarts({ day: form.date, events: dayEvents, broker, team, duration: form.end - form.start, keyOf: brokers.keyOf }));

  const submit = async submitted => {
    submitted.preventDefault();
    if (saving) return;
    if (!title) { setError('Informe o título do compromisso.'); return; }
    setSaving(true);
    setError('');
    try {
      const payload = {
        eventType: type.value, title, propertyId: isDayOff ? null : form.propertyId || null, clientName: isDayOff ? '' : form.clientName,
        brokerName: form.brokerName, location: isDayOff ? '' : form.location, description: form.description, ...timing,
      };
      await onSave(event, payload);
      const message = eventMessage({ title, date: form.date, allDay: form.allDay, startTime: clock(form.start), endTime: clock(form.end), location: payload.location, description: form.description, sourceUrl: property?.sourceUrl });
      toast.success(event ? 'Alterações salvas no Google Agenda.' : `${type.value === 'outro' ? 'Compromisso' : type.label} na agenda: ${placeInTime(payload)}.`, { action: isDayOff ? undefined : { label: 'Copiar', onClick: () => copyText(message) } });
      onClose();
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  };

  return <Drawer id="event-form" title={event ? 'Editar compromisso' : 'Novo compromisso'} onClose={onClose} form={submit} busy={saving} escape="pristine" dismissible={false} width="max-w-[36rem]"
    footer={<>
      {error && <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
      <p data-title-preview="" className="w-full text-[13px] leading-5 text-slate-600">Na agenda: <strong className="break-words font-semibold text-slate-900">{title || 'sem título'}</strong>{type.auto && <button type="button" onClick={() => openMore(true)} className={`${textLink} ml-2`}>Editar título</button>}</p>
      <Button variant="secondary" onClick={onClose} disabled={saving} className="ml-auto">Cancelar</Button>
      <Button type="submit" loading={saving} loadingLabel="Salvando…">{event ? 'Salvar alterações' : `Agendar ${type.value === 'outro' ? 'compromisso' : type.label.toLocaleLowerCase('pt-BR')}`}</Button>
    </>}>
    <div className="grid gap-5 px-5 pb-6 pt-1">
      <div role="group" aria-label="Tipo do compromisso" className="flex flex-wrap gap-1.5">
        {EVENT_TYPES.map((option, index) => {
          const selected = option === type;
          return <button key={option.value} type="button" aria-pressed={selected} onClick={() => chooseType(option.value)} className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 max-lg:min-h-11 ${selected ? 'border-primary bg-primary text-white' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'}`}><span aria-hidden="true" className={`h-2 w-2 rounded-full ${selected ? TONES[index].band : TONES[index].dot}`} />{option.label}</button>;
        })}
      </div>

      {!isDayOff && <div>
        <span className={formLabelClass}>Imóvel</span>
        <FancySelect searchable searchPlaceholder="Código, bairro, condomínio, proprietário ou valor…" ariaLabel="Imóvel do compromisso" value={form.propertyId} onChange={chooseProperty} placeholder={agenda.propertiesReady ? 'Sem imóvel' : 'Carregando imóveis…'}
          options={[{ value: '', label: 'Sem imóvel' }, ...properties.map(item => ({ value: String(item.id), label: propertyLabel(item), searchText: [item.propertyType, item.title, item.neighborhood, item.address, item.ownerName, item.price].filter(Boolean).join(' ') }))]} />
        {agenda.propertiesFailed && <p role="alert" className="mt-1.5 text-[13px] text-slate-700">Não foi possível carregar os imóveis. <button type="button" onClick={agenda.reload} className={textLink}>Tentar novamente</button></p>}
        {property && <div className="mt-2 flex items-center gap-3 overflow-hidden rounded-lg bg-slate-50">
          <PropertyShot property={property} className="h-20 w-28 shrink-0 [clip-path:polygon(0_0,100%_0,calc(100%_-_18px)_100%,0_100%)]" />
          <div className="min-w-0 flex-1 py-2 pr-3 text-sm leading-5">
            <p className="truncate font-semibold text-slate-900">{propertyPlace(property) || property.title}</p>
            <p className="truncate text-slate-700">{[property.code, propertyPrice(property.price)].filter(Boolean).join(', ')}</p>
            {property.sourceUrl && <a href={property.sourceUrl} target="_blank" rel="noreferrer" className={`${textLink} inline-flex items-center gap-1 text-[13px]`}>Ver anúncio<ExternalLink size={13} aria-hidden="true" /></a>}
          </div>
        </div>}
      </div>}

      <div className={`grid gap-4 ${isDayOff ? '' : 'sm:grid-cols-2'}`}>
        {!isDayOff && <Field label={type.person}><input maxLength={120} className={controlClass} value={form.clientName} onChange={change => setIdentity('clientName', change.target.value)} placeholder="Opcional" /></Field>}
        <BrokerField label={isDayOff ? 'Quem folga' : 'Corretor'} value={form.brokerName} people={brokers.people} onChange={value => setIdentity('brokerName', value)} />
      </div>
      {!type.auto && <Field label="Título"><input required maxLength={300} className={controlClass} value={form.title} onChange={change => editTitle(change.target.value)} placeholder="Ex.: Reunião na construtora" /></Field>}

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <span className={`${formLabelClass} !mb-0`}>Quando</span>
          <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[13px] text-slate-800"><input type="checkbox" checked={form.allDay} onChange={change => set('allDay', change.target.checked)} className="h-4 w-4 accent-primary" />Dia inteiro</label>
        </div>
        {form.allDay
          ? <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"><DateField label="Primeiro dia" value={form.date} onChange={chooseDate} /><span className="text-[13px] text-slate-600">até</span><DateField label="Último dia" value={form.endDate} min={form.date} onChange={value => set('endDate', value)} /></div>
          : <>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_minmax(0,1fr)]">
              <div className="col-span-3 sm:col-span-1"><DateField label="Data" value={form.date} onChange={chooseDate} /></div>
              <TimeField label="Começa" value={form.start} onChange={chooseStart} />
              <span aria-hidden="true" className="text-[13px] text-slate-600">às</span>
              <TimeField label="Termina" value={form.end} after={form.start} onChange={value => set('end', value)} />
            </div>
            <div className="mt-3"><DayRuler day={form.date} events={dayEvents.filter(item => occursOn(item, form.date))} broker={broker} keyOf={brokers.keyOf} start={form.start} end={form.end} onPick={chooseStart} /></div>
            {!isDayOff && <div role="group" aria-label="Horários livres neste dia" className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[13px] text-slate-600">{free.length ? `${broker ? `${broker} está livre às` : 'Alguém está livre às'}` : 'Nenhum horário livre neste dia.'}</span>
              {free.map(slot => <button key={slot.minutes} type="button" aria-pressed={slot.minutes === form.start} onClick={() => chooseStart(slot.minutes)} className={`min-h-8 rounded-md px-2 text-[13px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11 max-lg:px-3 ${slot.minutes === form.start ? 'bg-primary text-white' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}>{clock(slot.minutes)}</button>)}
            </div>}
          </>}
        {warnings.length > 0 && <div role="alert" className="mt-3 flex gap-3 rounded-lg bg-amber-50 p-3 text-amber-900"><AlertTriangle size={19} aria-hidden="true" className="mt-0.5 shrink-0" /><div className="min-w-0 space-y-2">{warnings.map(warning => <div key={warning.title}><p className="text-sm font-semibold">{warning.title}</p><p className="mt-0.5 break-words text-[13px] leading-5">{warning.text}</p></div>)}</div></div>}
      </div>

      {!isDayOff && <Field label="Local"><input maxLength={500} className={controlClass} value={form.location} onChange={change => set('location', change.target.value)} placeholder="Endereço" /></Field>}

      <div ref={moreRef} className="border-t border-slate-200">
        <button type="button" aria-expanded={moreOpen} aria-controls="event-more" onClick={() => (moreOpen ? setMoreOpen(false) : openMore(false))} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span>{type.auto ? 'Título e observações' : 'Observações'}{!moreOpen && form.description.trim() && <span className="font-normal text-slate-600"> (preenchidas)</span>}</span>
          <ChevronDown size={17} aria-hidden="true" className={`shrink-0 text-slate-500 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
        </button>
        {moreOpen && <div id="event-more" className="grid gap-4 pt-1">
          {type.auto && <div><Field label="Título na agenda"><input ref={titleRef} maxLength={300} className={controlClass} value={form.title} onChange={change => editTitle(change.target.value)} placeholder={automaticTitle || ''} /></Field>
            <p className="mt-1.5 text-[13px] text-slate-600">{form.written ? <>Escrito à mão. <button type="button" onClick={() => setForm(current => withTitle({ ...current, written: null }))} className={textLink}>Usar o automático</button></> : 'Montado com o tipo, o imóvel, o cliente e o corretor.'}</p></div>}
          <Field label="Observações"><textarea rows={3} maxLength={4000} className={textAreaClass} value={form.description} onChange={change => set('description', change.target.value)} placeholder="Chave, acesso, o que levar" /></Field>
        </div>}
      </div>
      <Button variant="ghost" size="sm" className="-ml-3 justify-self-start" onClick={() => copyText(eventMessage({ title, date: form.date, allDay: form.allDay, startTime: clock(form.start), endTime: clock(form.end), location: isDayOff ? '' : form.location, description: form.description, sourceUrl: property?.sourceUrl }))}><Copy size={15} aria-hidden="true" />Copiar para WhatsApp</Button>
    </div>
  </Drawer>;
}

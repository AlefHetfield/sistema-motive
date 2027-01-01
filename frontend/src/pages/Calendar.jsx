import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigationType } from 'react-router-dom';
import { DndContext, DragOverlay, MouseSensor, pointerWithin, useSensor, useSensors } from '@dnd-kit/core';
import { CalendarSearch, ChevronDown, ChevronLeft, ChevronRight, Copy, Plus, RefreshCw, Route, Search } from 'lucide-react';
import AgendaFilters from '../components/agenda/AgendaFilters';
import { PhoneMonth, PhoneWeek, PhoneWeekStrip } from '../components/agenda/AgendaPhone';
import AgendaSearch from '../components/agenda/AgendaSearch';
import BrokerAvatar from '../components/agenda/BrokerAvatar';
import copyText from '../components/agenda/copyText';
import { MonthPicker } from '../components/agenda/DateTimeFields';
import EventForm from '../components/agenda/EventForm';
import EventSheet from '../components/agenda/EventSheet';
import { LotFace } from '../components/agenda/Lot';
import MonthBoard, { MonthAxis, MonthLineFace } from '../components/agenda/MonthBoard';
import NextUp from '../components/agenda/NextUp';
import SlotFinder from '../components/agenda/SlotFinder';
import { Street, TimelineAxis } from '../components/agenda/Timeline';
import { faceOf } from '../components/agenda/tones';
import WeatherTag from '../components/agenda/WeatherTag';
import Band, { BandToggle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import DiscardPrompt from '../components/ui/DiscardPrompt';
import Popover from '../components/ui/Popover';
import { useAuth } from '../context/AuthContext';
import useAgenda from '../hooks/useAgenda';
import useLayers from '../hooks/useLayers';
import useMobileLayout from '../hooks/useMobileLayout';
import useWeather from '../hooks/useWeather';
import { addDaysKey, clock, dateKey, longDayLabel, minutesOfDay, monthGrid, monthTitle, parseDateKey, weekdayName, weekOf, weekTitle } from '../utils/agendaDates';
import { countLabel, dayMessage, EVENT_TYPES, isPast, movedPayload, occursOn, placeInTime, routeUrl } from '../utils/agendaEvents';
import { sunsetMinutes, snapMinutes, timelineRange } from '../utils/agendaTimeline';
import { eventCategoryIndex } from '../utils/calendarEventTypes';
import { eventBroker, eventEnd, eventStart, findConflicts, isAllDay, isDayOff, isTimeExemptEvent } from '../utils/calendarRules';
import { loadView, savedText, saveView } from '../utils/savedView';

const VIEW_KEY = 'motive-agenda-view';
const VIEWS = [{ value: 'week', label: 'Semana' }, { value: 'day', label: 'Dia' }, { value: 'month', label: 'Mês' }];
const NO_BROKER = '';
const validDay = value => (/^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : '');
const PLACE_KEY = 'motive-agenda-place';
const cleanPlace = saved => ({ day: validDay(savedText(saved.day)), types: Array.isArray(saved.types) ? saved.types.filter(index => EVENT_TYPES[index]) : [], broker: savedText(saved.broker) });

// O relógio da tela: a linha de agora e o "em 35 min" andam sozinhos.
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);
  return now;
}

const shiftMonth = (key, amount, today) => {
  const day = parseDateKey(key);
  const month = dateKey(new Date(day.getFullYear(), day.getMonth() + amount, 1));
  return month.slice(0, 7) === today.slice(0, 7) ? today : month;
};
// A rua embaixo do mouse; fora de todas, solta sem mudar nada.
const underPointer = args => pointerWithin(args).slice(0, 1);

function PeriodTitle({ title, cursor, onPick }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  return <>
    <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} title="Ir para uma data" onClick={() => setOpen(current => !current)} className="inline-flex min-h-10 min-w-0 items-center gap-1 rounded-lg px-2 text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white max-lg:min-h-11">
      <span data-period="" className="font-display truncate text-base font-semibold lg:text-xl">{title}</span><ChevronDown size={17} aria-hidden="true" className="shrink-0 text-marca-300" />
    </button>
    {open && <Popover anchorRef={buttonRef} label="Ir para uma data" onClose={() => setOpen(false)} className=""><MonthPicker value={cursor} onPick={day => { onPick(day); setOpen(false); buttonRef.current?.focus(); }} /></Popover>}
  </>;
}

const DayName = ({ day, today, count, weather, onOpen }) => <button type="button" onClick={onOpen} title="Ver o dia por corretor" aria-label={`${longDayLabel(day)}: ${count ? countLabel(count) : 'livre'}. Ver o dia por corretor`} className="street-day">
  <span className="street-day-week">{day === today ? 'Hoje' : weekdayName(day)}</span>
  <span className="font-display street-day-number">{parseDateKey(day).getDate()}</span>
  <WeatherTag day={weather} className="street-day-weather" />
</button>;

function PersonName({ name, day, events, onCopy }) {
  const timed = events.filter(event => !isAllDay(event));
  const route = timed.length > 1 ? routeUrl(timed) : '';
  const off = events.some(isDayOff);
  const tool = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-primary transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary compact:w-6';
  return <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 py-1.5">
    <span className="flex min-w-0 items-center gap-2">{name ? <BrokerAvatar name={name} size="md" /> : null}<span title={name || undefined} className="font-wide truncate text-[15px] font-semibold leading-5 text-slate-900">{name.split(' ')[0] || 'Sem corretor'}</span></span>
    <span className="flex min-h-8 items-center text-[13px] leading-4 text-slate-600 compact:-mr-1">
      <span className="min-w-0 flex-1 whitespace-nowrap">{timed.length ? `${timed.length} no dia` : off ? 'De folga' : 'Dia livre'}</span>
      {route && <a href={route} target="_blank" rel="noreferrer" title="Percurso no Maps" aria-label={`Percurso de ${name || 'quem ainda não tem corretor'} no Maps`} className={tool}><Route size={16} aria-hidden="true" /></a>}
      {timed.length > 0 && <button type="button" title="Copiar o dia para WhatsApp" aria-label={`Copiar o dia de ${name || 'quem ainda não tem corretor'}, ${longDayLabel(day)}`} onClick={() => onCopy(events, route)} className={tool}><Copy size={15} aria-hidden="true" /></button>}
    </span>
  </div>;
}

export default function CalendarPage() {
  const mobile = useMobileLayout();
  const now = useNow();
  const today = dateKey(now);
  const { user } = useAuth();
  // No endereço: `event` (a ficha). Janela por cima: { kind: 'form', event?, initial? }, { kind: 'slots', event? } ou { kind: 'search' }.
  const layers = useLayers();
  const { dialog, params, openDialog, closeDialog, back: goBack, replace } = layers;
  // Quem volta de outra tela encontra o dia e os filtros que escolheu; pelo menu, a agenda abre em hoje.
  const returning = useNavigationType() === 'POP';
  const [start] = useState(() => (returning ? loadView(sessionStorage, PLACE_KEY, user?.id, cleanPlace) : cleanPlace({})));
  const [view, setView] = useState(() => { const saved = window.localStorage.getItem(VIEW_KEY); return VIEWS.some(item => item.value === saved) ? saved : 'week'; });
  const [cursor, setCursor] = useState(() => validDay(params.get('date')) || start.day || dateKey(new Date()));
  // Tipos escolhidos no filtro; nenhum escolhido mostra todos.
  const [types, setTypes] = useState(() => new Set(start.types));
  const [broker, setBroker] = useState(start.broker);
  useEffect(() => saveView(sessionStorage, PLACE_KEY, user?.id, { day: cursor === today ? '' : cursor, types: [...types], broker }), [user?.id, cursor, today, types, broker]);
  // O dia pedido pelo endereço vale uma vez: depois quem manda são as setas.
  const askedDay = params.has('date');
  useEffect(() => { if (askedDay) replace({ date: null }); }, [askedDay, replace]);
  const [searched, setSearched] = useState('');
  const [removed, setRemoved] = useState([]);
  const [dragged, setDragged] = useState(null);
  const [drop, setDrop] = useState(null);

  // No celular não há a visão por corretor: o dia aparece na semana.
  const shownView = mobile && view === 'day' ? 'week' : view;
  const week = useMemo(() => weekOf(cursor), [cursor]);
  const period = useMemo(() => {
    const days = shownView === 'month' ? monthGrid(cursor) : week;
    return { from: days[0], to: addDaysKey(days.at(-1), 1) };
  }, [cursor, shownView, week]);
  const newPropertyId = params.get('newProperty');
  const eventId = params.get('event');
  const agenda = useAgenda({ ...period, paused: Boolean(dialog || eventId || newPropertyId || dragged) });
  const { brokers, propertyOf } = agenda;
  const weather = useWeather();
  const forecast = useMemo(() => {
    const days = new Map((weather?.days || []).map(day => [day.date, day]));
    if (weather) days.set(today, { date: today, kind: weather.kind, label: weather.label, max: weather.high?.temperature ?? weather.temperature, min: weather.low, rain: 0 });
    return days;
  }, [weather, today]);

  // Imóvel pedido pela ficha dele (/agenda?newProperty=ID) ou compromisso pedido pelo Dashboard (/agenda?date=…&event=ID).
  // Um compromisso achado na busca pode ser de outro período: o que ele era ao abrir fica guardado no histórico.
  const linkedProperty = newPropertyId ? propertyOf({ propertyId: newPropertyId }) : null;
  const known = layers.state.event;
  const openEvent = eventId && !removed.includes(eventId) ? agenda.events.find(event => event.id === eventId) || (known?.id === eventId ? known : null) : null;
  const panel = dialog || (linkedProperty ? { kind: 'form', initial: { property: linkedProperty } } : openEvent ? { kind: 'event' } : null);
  const closeEvent = () => { if (layers.has('event')) goBack({ event: null }); };
  const closeForm = () => { if (dialog) closeDialog(); else goBack({ newProperty: null }); };
  const missing = Boolean(eventId) && agenda.ready && !openEvent;
  useEffect(() => { if (missing) goBack({ event: null }); }, [missing, goBack, layers.key]);

  const matches = event => (!types.size || types.has(eventCategoryIndex(event))) && (!broker || brokers.keyOf(eventBroker(event)) === broker);
  const filtered = types.size > 0 || Boolean(broker);
  const shown = agenda.events.filter(matches);
  // O contador e a legenda valem para o período do título, não para os dias vizinhos da grade.
  const counted = event => (shownView === 'day' ? occursOn(event, cursor)
    : shownView === 'week' ? eventEnd(event) > parseDateKey(week[0]) && eventStart(event) < parseDateKey(addDaysKey(week[6], 1))
      : monthGrid(cursor).some(day => day.slice(0, 7) === cursor.slice(0, 7) && occursOn(event, day)));
  const inPeriod = agenda.events.filter(counted);
  const total = inPeriod.filter(matches).length;
  const countText = !agenda.ready ? (agenda.error ? '' : 'Carregando…') : filtered ? `${total} de ${countLabel(inPeriod.length)}` : inPeriod.length ? countLabel(inPeriod.length) : 'Nada marcado';
  const typeCounts = [0, 1, 2, 3, 4].map(index => inPeriod.filter(event => eventCategoryIndex(event) === index && (!broker || brokers.keyOf(eventBroker(event)) === broker)).length);
  const next = shown.find(event => !isTimeExemptEvent(event) && !isPast(event, now));
  // No filtro entram só os corretores com compromissos.
  const seen = new Set(agenda.events.map(event => brokers.keyOf(eventBroker(event))));
  const people = brokers.people.filter(person => seen.has(person.value) || person.value === broker);

  const chooseView = value => { setView(value); window.localStorage.setItem(VIEW_KEY, value); };
  const step = amount => setCursor(shownView === 'month' ? shiftMonth(cursor, amount, today) : addDaysKey(cursor, amount * (shownView === 'week' ? 7 : 1)));
  const openDay = day => { setCursor(day); chooseView('day'); };
  const open = event => layers.push({ event: event.id }, { event });
  const create = initial => openDialog({ kind: 'form', initial: { broker: brokers.people.find(person => person.value === broker)?.label || '', ...initial } });

  // Outro dia, horário ou corretor, com um aviso se ficou perto demais de outro compromisso.
  const move = (event, target) => {
    const payload = movedPayload(event, target);
    if (!payload) return;
    const name = payload.brokerName || eventBroker(event);
    const { nearby, dayOff } = findConflicts({ ...event, title: payload.title, brokerName: payload.brokerName, start: payload.allDay ? { date: payload.start } : { dateTime: payload.start }, end: payload.allDay ? { date: payload.end } : { dateTime: payload.end } }, agenda.events, brokers.keyOf);
    agenda.change(event, payload, {
      message: `Remarcado para ${placeInTime(payload, target.broker)}.`,
      note: dayOff ? `Atenção: ${name} está de folga nesse dia.` : nearby.length ? `Atenção: menos de 1h30 de ${nearby[0].title}.` : undefined,
    });
  };

  // Arrastar só com mouse; no celular se remarca pela ficha.
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }));
  const streetEvents = shownView === 'day' ? shown.filter(event => occursOn(event, cursor)) : shown;
  const range = timelineRange(streetEvents, shownView === 'day' ? [cursor] : week);
  const landing = ({ active, over, delta }) => {
    if (!over) return null;
    const event = active.data.current.event;
    const { ruler, ...target } = over.data.current;
    if (!ruler) return { over: over.id, target, event };
    const minutes = snapMinutes(minutesOfDay(eventStart(event)) + (delta.x / over.rect.width) * (range.end - range.start), range);
    return { over: over.id, target: { ...target, minutes }, minutes, duration: Math.max((eventEnd(event) - eventStart(event)) / 60000, 30) };
  };
  const stopDragging = () => { setDragged(null); setDrop(null); };
  const dragMove = event => {
    const place = landing(event);
    setDrop(current => (current?.over === place?.over && current?.minutes === place?.minutes ? current : place));
  };
  const dragEnd = event => {
    const place = landing(event);
    stopDragging();
    if (place) move(event.active.data.current.event, place.target);
  };
  const dropOn = id => (drop?.over === `street-${id}` ? drop : null);

  const title = shownView === 'month' ? monthTitle(cursor, mobile) : shownView === 'week' ? weekTitle(week, mobile) : longDayLabel(cursor);
  const unit = { month: ['Mês anterior', 'Próximo mês'], week: ['Semana anterior', 'Próxima semana'], day: ['Dia anterior', 'Próximo dia'] }[shownView];
  const nav = <div className="flex min-w-0 flex-1 items-center">
    <Button variant="bandSoft" className="mr-1 max-lg:h-11" onClick={() => setCursor(today)}>Hoje</Button>
    <Button variant="bandGhost" size={mobile ? 'touch' : 'icon'} aria-label={unit[0]} onClick={() => step(-1)}><ChevronLeft size={20} aria-hidden="true" /></Button>
    <Button variant="bandGhost" size={mobile ? 'touch' : 'icon'} aria-label={unit[1]} onClick={() => step(1)}><ChevronRight size={20} aria-hidden="true" /></Button>
    <PeriodTitle title={title} cursor={cursor} onPick={setCursor} />
    {!mobile && <p data-period-count="" className="ml-2 whitespace-nowrap text-sm text-marca-300">{countText}</p>}
  </div>;
  const toggle = <BandToggle label="Forma de ver a agenda" options={mobile ? VIEWS.filter(item => item.value !== 'day') : VIEWS} value={shownView} onChange={chooseView} className={mobile ? 'min-w-0 flex-1' : ''} />;
  const tools = <>
    {!mobile && <Button variant="bandGhost" size="icon" aria-label="Atualizar agenda" title="Atualizar agenda" onClick={agenda.reload}><RefreshCw size={17} aria-hidden="true" className={agenda.loading ? 'animate-spin' : ''} /></Button>}
    <Button variant="bandGhost" size={mobile ? 'touch' : 'icon'} aria-label="Buscar na agenda" title="Buscar na agenda" onClick={() => { setSearched(''); openDialog({ kind: 'search' }); }}><Search size={18} aria-hidden="true" /></Button>
    <Button variant={mobile ? 'bandGhost' : 'bandSoft'} size={mobile ? 'touch' : 'md'} title="Achar horário livre" onClick={() => openDialog({ kind: 'slots' })}><CalendarSearch size={18} aria-hidden="true" /><span className={mobile ? 'sr-only' : 'max-xl:sr-only'}>Achar horário</span></Button>
    <Button variant="band" size={mobile ? 'touch' : 'md'} title={mobile ? 'Agendar' : undefined} onClick={() => create(shownView === 'day' || cursor > today ? { day: cursor } : {})}><Plus size={18} aria-hidden="true" /><span className={mobile ? 'sr-only' : ''}>Agendar</span></Button>
  </>;
  const filters = <AgendaFilters types={types} counts={typeCounts} broker={broker} people={people} onBroker={setBroker} onClear={() => { setTypes(new Set()); setBroker(''); }}
    onType={index => setTypes(current => { const chosen = new Set(current); if (chosen.has(index)) chosen.delete(index); else chosen.add(index); return chosen; })} />;
  const nextUp = <NextUp event={next} status={agenda.upcomingStatus} filtered={filtered} property={next && propertyOf(next)} now={now} onOpen={open} />;

  const streetProps = { range, now, dragging: Boolean(dragged), draggable: true, propertyOf, keyOf: brokers.keyOf, onOpen: open };
  const renderWeek = () => {
    const vacant = agenda.ready && !week.some(day => shown.some(event => !isAllDay(event) && occursOn(event, day)));
    const hintDay = week.find(day => day >= today) || week[0];
    return <div className="streets">{week.map(day => {
      const events = shown.filter(event => occursOn(event, day));
      return <Street key={day} id={day} day={day} target={{ day }} events={events} drop={dropOn(day)} {...streetProps}
        name={<DayName day={day} today={today} count={events.length} weather={forecast.get(day)} onOpen={() => openDay(day)} />}
        hint={vacant && day === hintDay ? filtered ? 'Nenhum compromisso com esses filtros nesta semana.' : 'Semana livre. Clique em um horário para agendar.' : ''}
        onCreate={minutes => create({ day, minutes })} />;
    })}</div>;
  };
  const renderDay = () => {
    const names = new Map(brokers.people.map(person => [person.value, person.label]));
    const team = new Set(agenda.team.map(brokers.keyOf));
    const keys = [...names.keys()].filter(key => (broker ? key === broker : team.has(key) || streetEvents.some(event => brokers.keyOf(eventBroker(event)) === key)));
    const loose = !broker && streetEvents.some(event => !eventBroker(event));
    return <div className="streets" data-kind="team">{[...keys, ...(loose || !keys.length ? [NO_BROKER] : [])].map(key => {
      const name = names.get(key) || '';
      const events = streetEvents.filter(event => brokers.keyOf(eventBroker(event)) === key);
      return <Street key={key || 'ninguem'} id={key || 'ninguem'} day={cursor} target={{ day: cursor, broker: name }} events={events} off={events.some(isDayOff)} highlight={false} showBroker={false} drop={dropOn(key || 'ninguem')} {...streetProps}
        name={<PersonName name={name} day={cursor} events={events} onCopy={(list, route) => copyText(dayMessage(cursor, list, { broker: name, route }), `Dia de ${name || 'hoje'} copiado. É só colar no WhatsApp.`)} />}
        onCreate={minutes => create({ day: cursor, minutes, broker: name })} />;
    })}</div>;
  };
  const dayEvents = shown.filter(event => occursOn(event, cursor));
  const goToDay = day => { setCursor(day); window.setTimeout(() => document.getElementById(`agenda-day-${day}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0); };
  const phoneProps = { today, forecast, now, propertyOf, onOpen: open, onCreate: day => create({ day }) };
  const wrap = 'mx-auto w-full max-w-[1600px] px-3 lg:px-7 compact:px-4';
  const waiting = !agenda.ready && !agenda.error;

  return <section data-agenda="" aria-label="Agenda" className="agenda-page flex min-h-full min-w-0 flex-col">
    <DndContext sensors={sensors} collisionDetection={underPointer} onDragStart={({ active }) => setDragged(active.data.current.event)} onDragMove={dragMove} onDragOver={dragMove} onDragCancel={stopDragging} onDragEnd={dragEnd}>
      <Band tabs={nav} actions={!mobile && <>{toggle}{tools}</>}>
        {mobile
          ? <><div className="mt-1 flex min-w-0 items-center gap-0.5">{toggle}{tools}</div>{shownView === 'week' && <PhoneWeekStrip days={week} today={today} events={shown} onPick={goToDay} />}<div className="-mb-2 mt-1">{filters}</div></>
          : <div className="agenda-tools mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">{nextUp}{filters}</div>}
      </Band>
      {!mobile && <div className="process-band agenda-ruler sticky top-0 z-20"><div className={wrap}>{shownView === 'month' ? <MonthAxis /> : <TimelineAxis range={range} now={now} showNow={shownView === 'week' ? week.includes(today) : cursor === today} />}</div></div>}

      <div className={`${wrap} flex flex-1 flex-col pb-4 pt-1.5 max-lg:pt-3`}>
        {!agenda.configured && <div role="alert" className="mb-3 rounded-lg bg-amber-50 p-4 text-amber-900"><p className="font-semibold">Falta concluir a conexão com o Google Agenda</p><p className="mt-1 text-sm">Ative a Calendar API, compartilhe a agenda com a conta de serviço e configure <code className="font-semibold">GOOGLE_CALENDAR_ID</code> no servidor.</p></div>}
        {agenda.error && agenda.configured && <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 p-4 text-sm text-red-700"><span>{agenda.error}</span><button type="button" className="min-h-9 font-semibold underline" onClick={agenda.reload}>Tentar novamente</button></div>}
        {mobile && <div className="process-band mb-3 rounded-lg p-2">{nextUp}</div>}

        <div className="relative flex flex-1 flex-col" aria-busy={waiting}>
          {waiting && <p role="status" className="app-floating absolute left-1/2 top-24 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold text-slate-800">Carregando a agenda…</p>}
          <div className={`flex flex-1 flex-col transition-opacity ${waiting ? 'opacity-50' : ''}`}>
            {mobile
              ? shownView === 'month'
                ? <PhoneMonth cursor={cursor} events={shown} onSelect={setCursor} {...phoneProps} />
                : <PhoneWeek key={week[0]} days={week} events={shown} {...phoneProps} />
              : shownView === 'month'
                ? <MonthBoard cursor={cursor} today={today} events={shown} now={now} dropDay={drop?.target.day} draggable onOpen={open} onCreate={day => create({ day })} onDay={openDay} />
                : shownView === 'week' ? renderWeek() : renderDay()}
          </div>
        </div>

        <footer className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[13px] leading-5 text-slate-600">
          <p>{!mobile && shownView !== 'month' && `A rua escurece no pôr do sol, às ${clock(sunsetMinutes(shownView === 'day' ? cursor : week[3]))}. `}{weather && <>Previsão do tempo: <a href="https://www.met.no/en" target="_blank" rel="noopener noreferrer" className="hover:text-primary hover:underline">MET Norway</a>.</>}</p>
          {!mobile && shownView === 'day' && dayEvents.some(event => !isAllDay(event)) && <button type="button" onClick={() => copyText(dayMessage(cursor, dayEvents), 'Dia da equipe copiado. É só colar no WhatsApp.')} className="inline-flex min-h-8 items-center gap-1.5 rounded-md font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Copy size={15} aria-hidden="true" />Copiar o dia da equipe para WhatsApp</button>}
        </footer>
      </div>

      <DragOverlay dropAnimation={null}>{dragged && (shownView === 'month'
        ? <span className="month-line month-carried text-slate-900"><MonthLineFace event={dragged} /></span>
        : <span className={`lot lot-carried ${faceOf(dragged, false)}`}><LotFace event={dragged} property={propertyOf(dragged)} showBroker={shownView === 'week'} now={now} /></span>)}</DragOverlay>
    </DndContext>

    {panel?.kind === 'event' && <EventSheet key={openEvent.id} event={openEvent} property={propertyOf(openEvent)} now={now} onClose={closeEvent} onMove={move} onRemove={async event => { await agenda.remove(event); setRemoved(ids => [...ids, event.id]); }}
      onEdit={() => openDialog({ kind: 'form', event: openEvent })} onFind={() => openDialog({ kind: 'slots', event: openEvent })} />}
    {panel?.kind === 'form' && <EventForm event={panel.event || null} initial={panel.initial} agenda={agenda} onClose={closeForm} onSave={agenda.save} onUnsaved={layers.setUnsaved} />}
    {panel?.kind === 'slots' && <SlotFinder event={panel.event} broker={brokers.people.find(person => person.value === broker)?.label} agenda={agenda} now={now} onClose={closeDialog}
      onPick={slot => { if (panel.event) { layers.closeAll({ event: null }); move(panel.event, { day: slot.day, minutes: slot.minutes }); } else layers.swapDialog({ kind: 'form', initial: slot }); }} />}
    {panel?.kind === 'search' && <AgendaSearch agenda={agenda} now={now} query={searched} onQuery={setSearched} onClose={closeDialog} onOpen={open} />}
    <DiscardPrompt asking={layers.asking} message="O compromisso ainda não foi salvo." />
  </section>;
}

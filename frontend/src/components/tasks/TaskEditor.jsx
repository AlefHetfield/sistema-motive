import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, Hourglass, LockKeyhole, Plus, Star, Sun, Trash2, X } from 'lucide-react';
import FancySelect from '../FancySelect';
import TaskClientPicker from '../TaskClientPicker';
import TaskPropertyPicker from '../TaskPropertyPicker';
import Button from '../ui/Button';
import useDialog from '../ui/useDialog';
import useUnsaved from '../../hooks/useUnsaved';
import { taskApi } from '../../services/api';
import { taskDateLabel, taskDueBadge, taskToday } from '../../utils/taskDates';
import DayPicker from './DayPicker';
import TaskListForm from './TaskListForm';

const NEW_LIST = '__nova';
const dateValue = value => value?.slice(0, 10) || '';
const lower = text => text.charAt(0).toLowerCase() + text.slice(1);

const Row = ({ label, children }) => <div role="group" aria-label={label} className="grid gap-1 px-5 py-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-4">
  <span aria-hidden="true" className="text-[13px] leading-5 text-slate-600 sm:pt-2.5">{label}</span>
  <div className="min-w-0">{children}</div>
</div>;

function Mark({ icon, pressed, onClick, children }) {
  const Icon = icon;
  return <button type="button" aria-pressed={pressed} onClick={onClick} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${pressed ? 'border-primary bg-primary/10 text-primary' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
    <Icon size={15} aria-hidden="true" fill={pressed && icon === Star ? 'currentColor' : 'none'} />{children}
  </button>;
}

// Texto que cresce com o conteúdo, entre `min` e `max` linhas; depois rola.
function useGrowingText(value, min, max) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return undefined;
    const resize = () => {
      const line = Number.parseFloat(window.getComputedStyle(field).lineHeight) || 24;
      field.style.height = 'auto';
      field.style.height = `${Math.min(Math.max(field.scrollHeight, line * min), line * max)}px`;
      field.style.overflowY = field.scrollHeight > line * max ? 'auto' : 'hidden';
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [value, min, max]);
  return ref;
}

/**
 * Detalhes de uma tarefa, em um painel à direita. `task` nulo cria uma nova, começando com `initial`:
 * { title, dueDate, assigneeId, client, listId, property, social }. `onOpenTask` troca para outra tarefa.
 */
export default function TaskEditor({ task, options, days, initial = {}, onClose, onSaved, onConflict, onRemove, onListsChanged, onOpenTask, onUnsaved }) {
  const dialogRef = useRef(null);
  const notesId = useId();
  const [form, setForm] = useState(() => ({
    title: task?.title || initial.title || (initial.property ? `Publicar ${initial.property.title}`.slice(0, 250) : ''),
    category: task?.category || (initial.social ? 'SOCIAL' : 'GENERAL'), propertyId: task?.propertyId || initial.property?.id || null,
    notes: task?.notes || '', status: task?.status || 'TODO', important: task?.important || false,
    assigneeId: task?.assigneeId || initial.assigneeId || options.userId, clientId: task?.clientId || initial.client?.id || '',
    listId: task?.listId || initial.listId || '', dueDate: task ? dateValue(task.dueDate) : initial.dueDate || '', myDay: dateValue(task?.myDay),
    steps: task?.steps || [], isPrivate: task ? Boolean(task.isPrivate) : !initial.social,
  }));
  const [today, setToday] = useState(taskToday);
  useEffect(() => {
    const timer = setInterval(() => setToday(taskToday()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [client, setClient] = useState(task?.client || initial.client || null);
  const [property, setProperty] = useState(task?.property || initial.property || null);
  const [choosingClient, setChoosingClient] = useState(false);
  const [choosingProperty, setChoosingProperty] = useState(Boolean(initial.property));
  const [lists, setLists] = useState(options.lists);
  const [creatingList, setCreatingList] = useState(false);
  const [stepTitle, setStepTitle] = useState('');
  useUnsaved(onUnsaved, [form, stepTitle]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const titleRef = useGrowingText(form.title, 1, 4);
  const notesRef = useGrowingText(form.notes, 3, 14);
  useDialog(dialogRef, { onClose, escape: 'pristine', busy: saving, initialFocusRef: titleRef });

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const social = form.category === 'SOCIAL';
  const completed = form.status === 'DONE';
  const doneSteps = form.steps.filter(step => step.done).length;
  const assignee = options.users.find(user => user.id === Number(form.assigneeId));
  const ownTask = Number(form.assigneeId) === options.userId;
  const canChangePrivacy = !social && ownTask && (!task || task.createdById === options.userId);
  const inMyDay = form.myDay === today;
  const due = form.dueDate && !completed ? taskDueBadge(form.dueDate, today) : null;

  // Publicação: avisa quando o imóvel já tem outra na fila.
  const editingTaskId = task?.id;
  const [publicationCheck, setPublicationCheck] = useState(null);
  const [approvedDuplicates, setApprovedDuplicates] = useState('');
  const [checkError, setCheckError] = useState('');
  const needsDuplicateCheck = social && Boolean(form.propertyId) && (!task || task.propertyId !== form.propertyId);
  const duplicateSignature = check => `${check?.property.id}:${check?.tasks.map(item => `${item.id}:${item.version}`).sort().join(',')}`;
  useEffect(() => {
    if (!social || !form.propertyId) { setPublicationCheck(null); return undefined; }
    const controller = new AbortController();
    const refreshProperty = async () => {
      if (document.hidden) return;
      try {
        const result = await taskApi(`/properties/${form.propertyId}/publication-check${editingTaskId ? `?exclude=${editingTaskId}` : ''}`, { signal: controller.signal });
        if (!controller.signal.aborted) { setProperty(result.property); setPublicationCheck(result); setCheckError(''); }
      } catch (failure) { if (!controller.signal.aborted) setCheckError(failure.message); }
    };
    setPublicationCheck(null); setApprovedDuplicates(''); setCheckError('');
    refreshProperty();
    window.addEventListener('focus', refreshProperty);
    return () => { controller.abort(); window.removeEventListener('focus', refreshProperty); };
  }, [social, form.propertyId, editingTaskId]);
  const duplicates = needsDuplicateCheck && publicationCheck?.property.id === form.propertyId ? publicationCheck.tasks : [];

  const changeAssignee = value => {
    const next = Number(value);
    // Uma tarefa pessoal deixa de ser ao ir para outra pessoa, e a lista só acompanha se ela também puder usar.
    setForm(current => ({ ...current, assigneeId: next, isPrivate: next === options.userId ? current.isPrivate : false, listId: lists.some(item => item.id === Number(current.listId) && (item.shared || item.ownerId === next)) ? current.listId : '' }));
  };
  const addStep = () => {
    if (!stepTitle.trim() || form.steps.length >= 100) return;
    set('steps', [...form.steps, { title: stepTitle.trim(), done: false }]);
    setStepTitle('');
  };
  const save = async event => {
    event.preventDefault();
    if (saving || !form.title.trim()) return;
    setSaving(true); setError('');
    try {
      if (needsDuplicateCheck) {
        const result = await taskApi(`/properties/${form.propertyId}/publication-check${task ? `?exclude=${task.id}` : ''}`);
        setProperty(result.property); setPublicationCheck(result); setCheckError('');
        if (result.tasks.length && approvedDuplicates !== duplicateSignature(result)) return;
      }
      // A subtarefa digitada e ainda não adicionada também é salva.
      const steps = stepTitle.trim() && form.steps.length < 100 ? [...form.steps, { title: stepTitle.trim(), done: false }] : form.steps;
      const body = { ...form, steps, assigneeId: Number(form.assigneeId), listId: form.listId ? Number(form.listId) : null,
        dueDate: form.dueDate || null, myDay: form.myDay || null, ...(task ? { version: task.version } : {}) };
      if (options.canReadClients) body.clientId = form.clientId ? Number(form.clientId) : null;
      else delete body.clientId;
      const saved = await taskApi(task ? `/${task.id}` : '', { method: task ? 'PATCH' : 'POST', body });
      onSaved(saved, { created: !task });
      onClose();
    } catch (failure) { setError(failure.message); } finally { setSaving(false); }
  };

  const listOptions = [{ value: '', label: 'Nenhuma lista' }, ...lists.filter(item => item.shared || item.ownerId === Number(form.assigneeId)).map(item => ({ value: String(item.id), label: `${item.name}${item.shared ? ' (equipe)' : ''}` })), { value: NEW_LIST, label: '+ Criar lista' }];
  const heading = social ? (task ? 'Publicação' : 'Nova publicação') : task ? 'Tarefa' : 'Nova tarefa';

  return <div className="fixed inset-0 z-[70] flex justify-end bg-gray-950/50" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving && !task && !form.title.trim()) onClose(); }}>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="task-editor-title" className="task-page mobile-safe-bottom flex h-full w-full max-w-[34rem] flex-col bg-white shadow-xl">
      <header className="flex items-center justify-between py-3 pl-5 pr-3">
        <h2 id="task-editor-title" className="font-wide text-base font-semibold text-gray-900">{heading}</h2>
        <button type="button" onClick={onClose} disabled={saving} aria-label="Fechar detalhes" className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={19} aria-hidden="true" /></button>
      </header>
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <fieldset disabled={saving} className="min-h-0 flex-1 overflow-y-auto pb-4">
          <div className="space-y-3 px-5 empty:hidden">
            {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700"><p>{error}</p>{task && <button type="button" className="mt-1 min-h-9 font-semibold underline" onClick={() => { onConflict(); onClose(); }}>Fechar e atualizar as tarefas</button>}</div>}
            {needsDuplicateCheck && checkError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Não foi possível verificar a fila: {checkError} Vamos tentar novamente ao salvar.</p>}
            {duplicates.length > 0 && <section aria-label="Publicações já na fila" className="rounded-xl bg-amber-50 p-3">
              <p className="text-sm font-semibold text-amber-800">Este imóvel já tem publicação pendente.</p>
              <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto">{duplicates.map(item => <li key={item.id}><button type="button" onClick={() => onOpenTask(item.id)} className="w-full rounded-lg bg-white p-2.5 text-left text-sm text-gray-700 hover:text-primary"><span className="block font-semibold">{item.title}</span><span className="block text-[13px]">{item.assignee.nome}, {item.dueDate ? lower(taskDateLabel(item.dueDate)) : 'sem data prevista'}</span></button></li>)}</ul>
              {approvedDuplicates === duplicateSignature(publicationCheck) ? <p className="mt-2 text-[13px] text-amber-800">Você escolheu manter as duas. Salve para confirmar.</p> : <button type="button" onClick={() => setApprovedDuplicates(duplicateSignature(publicationCheck))} className="mt-1 min-h-9 text-sm font-semibold text-amber-800 underline">{task ? 'Manter este imóvel mesmo assim' : 'Criar outra mesmo assim'}</button>}
            </section>}
          </div>
          <div className="flex items-start gap-3 px-5 pb-3 pt-1">
            <button type="button" data-task-meta onClick={() => set('status', completed ? 'TODO' : 'DONE')} aria-label={completed ? 'Marcar como pendente' : 'Concluir tarefa'} aria-pressed={completed} className={`relative mt-[5px] flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full before:absolute before:-inset-[11px] before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${completed ? 'bg-primary text-white' : 'border-2 border-slate-400 text-transparent hover:border-primary'}`}><Check size={14} strokeWidth={3} aria-hidden="true" /></button>
            <textarea ref={titleRef} autoFocus aria-label="Título da tarefa" required maxLength={250} rows={1} placeholder={social ? 'O que vai ser publicado?' : 'O que precisa ser feito?'} value={form.title} onChange={event => set('title', event.target.value)} onKeyDown={event => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }} className={`min-w-0 flex-1 resize-none border-0 bg-transparent p-0 text-xl font-semibold leading-8 outline-none focus:ring-0 placeholder:font-normal placeholder:text-slate-500 ${completed ? 'text-slate-500 line-through' : 'text-slate-900'}`} />
          </div>
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            <Row label={social ? 'Publicar em' : 'Quando'}>
              <DayPicker key={form.dueDate} days={days} value={form.dueDate === today ? 'today' : form.dueDate} onPick={value => set('dueDate', value === 'today' ? today : value)} dateLabel={social ? 'Outra data para publicar' : 'Outra data para a tarefa'} />
              {form.dueDate && <p className="mt-1 flex min-h-9 items-center justify-between gap-3 text-[13px]"><span className={due?.tone === 'overdue' ? 'font-semibold text-amber-700' : 'text-slate-600'}>{due?.tone === 'overdue' ? `${due.label}, era para ${taskDateLabel(form.dueDate, today)}` : (due?.title || `Prazo: ${taskDateLabel(form.dueDate, today)}`)}</span><button type="button" onClick={() => set('dueDate', '')} className="shrink-0 rounded-md px-1.5 font-semibold text-primary hover:underline">Tirar prazo</button></p>}
            </Row>
            {options.canManageAll && <Row label="Quem">
              <FancySelect ariaLabel="Responsável" value={String(form.assigneeId)} onChange={changeAssignee} options={options.users.filter(user => user.isActive || user.id === Number(form.assigneeId)).map(user => ({ value: String(user.id), label: `${user.nome}${user.id === options.userId ? ' (você)' : ''}${user.isActive ? '' : ' (inativo)'}`, disabled: !user.isActive }))} />
            </Row>}
            <Row label="Marcar">
              <div className="flex flex-wrap gap-2">
                <Mark icon={Star} pressed={form.important} onClick={() => set('important', !form.important)}>Importante</Mark>
                {!completed && !social && <Mark icon={Hourglass} pressed={form.status === 'WAITING'} onClick={() => set('status', form.status === 'WAITING' ? 'TODO' : 'WAITING')}>Aguardando retorno</Mark>}
                {/* Com prazo para hoje ou vencido, a tarefa já está no dia de hoje. */}
                {!completed && !(form.dueDate && form.dueDate <= today) && <Mark icon={Sun} pressed={inMyDay} onClick={() => set('myDay', inMyDay ? '' : today)}>{ownTask ? 'Fazer hoje' : `No dia de ${assignee?.nome?.split(' ')[0] || 'quem faz'}`}</Mark>}
                {canChangePrivacy && <Mark icon={LockKeyhole} pressed={form.isPrivate} onClick={() => set('isPrivate', !form.isPrivate)}>Só eu vejo</Mark>}
              </div>
              {canChangePrivacy && !form.isPrivate && <p className="mt-1.5 text-[13px] leading-5 text-slate-600">Os administradores também veem esta tarefa.</p>}
            </Row>
            {social && <Row label="Imóvel">
              {property && !choosingProperty ? <div className="flex min-h-10 items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate font-medium text-slate-900">{[property.code, property.title].filter(Boolean).join(', ')}</span><button type="button" onClick={() => setChoosingProperty(true)} className="min-h-9 shrink-0 font-semibold text-primary hover:underline">Ver ou trocar</button></div>
                : <TaskPropertyPicker property={property} onSelect={item => { setProperty(item); set('propertyId', item?.id || null); setChoosingProperty(true); }} />}
            </Row>}
            {!social && options.canReadClients && <Row label="Cliente">
              {choosingClient ? <TaskClientPicker client={client} onSelect={item => { setClient(item); set('clientId', item?.id || ''); }} />
                : <button type="button" onClick={() => setChoosingClient(true)} className={`flex min-h-10 w-full items-center justify-between gap-3 text-left text-sm ${client ? 'font-medium text-slate-900' : 'font-semibold text-primary hover:underline'}`}><span className="min-w-0 truncate">{client ? client.nome : 'Vincular um cliente'}</span>{client && <span className="shrink-0 font-semibold text-primary">Trocar</span>}</button>}
            </Row>}
            {!social && <Row label="Subtarefas">
              {form.steps.length > 0 && <ul className="mb-1">{form.steps.map((step, index) => <li key={index} className="flex items-start gap-2">
                <label className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-start gap-2.5 py-2 text-sm leading-5">
                  <input type="checkbox" aria-label={`${step.done ? 'Reabrir' : 'Concluir'} subtarefa ${step.title}`} checked={step.done} onChange={event => set('steps', form.steps.map((item, position) => (position === index ? { ...item, done: event.target.checked } : item)))} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-primary" />
                  <span className={`min-w-0 flex-1 break-words ${step.done ? 'text-slate-500 line-through' : 'text-slate-800'}`}>{step.title}</span>
                </label>
                <button type="button" aria-label={`Remover subtarefa ${step.title}`} onClick={() => set('steps', form.steps.filter((_, position) => position !== index))} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={15} aria-hidden="true" /></button>
              </li>)}</ul>}
              <div className="flex items-center gap-1">
                <input aria-label="Nova subtarefa" placeholder={form.steps.length ? 'Mais uma subtarefa' : 'Dividir em partes menores'} maxLength={250} value={stepTitle} onChange={event => setStepTitle(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addStep(); } }} className="h-10 min-w-0 flex-1 rounded-lg border-0 bg-slate-50 px-3 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-primary" />
                <button type="button" aria-label="Adicionar subtarefa" disabled={!stepTitle.trim() || form.steps.length >= 100} onClick={addStep} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:text-slate-300"><Plus size={18} aria-hidden="true" /></button>
              </div>
              {form.steps.length > 0 && <p className="mt-1 text-[13px] text-slate-600">{doneSteps} de {form.steps.length} {form.steps.length === 1 ? 'concluída' : 'concluídas'}</p>}
            </Row>}
            <div className="grid gap-1 px-5 py-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-4">
              <label htmlFor={notesId} className="text-[13px] leading-5 text-slate-600 sm:pt-2">Anotação</label>
              <textarea id={notesId} ref={notesRef} rows={3} maxLength={10000} value={form.notes} onChange={event => set('notes', event.target.value)} placeholder={social ? 'Texto do post, ideias, o que não esquecer' : 'O que vale lembrar sobre esta tarefa'} className="block w-full resize-none rounded-lg border-0 bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-900 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-primary" />
            </div>
            {!social && <Row label="Lista">
              {creatingList ? <TaskListForm canShare={options.canManageAll} onCancel={() => setCreatingList(false)} onCreated={list => { setLists(current => [...current, list]); set('listId', list.id); setCreatingList(false); onListsChanged(); }} />
                : <FancySelect ariaLabel="Lista" value={String(form.listId)} onChange={value => { if (value === NEW_LIST) setCreatingList(true); else set('listId', value); }} options={listOptions} />}
            </Row>}
          </div>
        </fieldset>
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-200 px-5 py-3">
          {task ? <Button variant="ghost" disabled={saving} onClick={() => { onClose(); onRemove(task); }} className="-ml-3 !text-red-700"><Trash2 size={16} aria-hidden="true" />Excluir</Button> : <span className="text-[13px] text-slate-600">Só o título é obrigatório.</span>}
          <span className="flex items-center gap-3">
            {task && <span className="text-[13px] text-slate-600 max-sm:hidden">Criada em {new Date(task.createdAt).toLocaleDateString('pt-BR')}</span>}
            <Button type="submit" loading={saving} loadingLabel="Salvando…">Salvar</Button>
          </span>
        </footer>
      </form>
    </section>
  </div>;
}

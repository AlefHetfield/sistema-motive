import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { taskApi } from '../services/api';
import { taskToday, addTaskDays, taskDateLabel } from '../utils/taskDates';
import FancySelect from './FancySelect';
import Button from './ui/Button';
import { controlClass, formLabelClass } from './ui/styles';

export default function ClientTasks({ clientId, clientName }) {
  const [data,setData]=useState(null);
  const [error,setError]=useState('');
  const [revision, setRevision] = useState(0);
  const [creating, setCreating] = useState(false);
  const [options, setOptions] = useState(null);
  const [title, setTitle] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  useEffect(()=>{
    const controller=new AbortController();
    taskApi(`?clientId=${clientId}`,{signal:controller.signal}).then(result => { setData(result); setError(''); }).catch(err=>{if(!controller.signal.aborted)setError(err.message);});
    return()=>controller.abort();
  },[clientId, revision]);
  useEffect(() => {
    if (!creating) return;
    const controller = new AbortController();
    taskApi('/options', { signal: controller.signal }).then(result => {
      setOptions(result);
      if (!result.canManageAll) setAssigneeId(String(result.userId));
    }).catch(err => { if (!controller.signal.aborted) setFormError(err.message); });
    return () => controller.abort();
  }, [creating]);
  const create = async event => {
    event.preventDefault();
    if (saving || !options) return;
    setSaving(true); setFormError('');
    try {
      await taskApi('', { method: 'POST', body: { title, assigneeId: Number(assigneeId), clientId, dueDate: dueDate || null } });
      setTitle(''); setDueDate(''); setAssigneeId(''); setCreating(false); setRevision(value => value + 1);
      toast.success('Tarefa criada e vinculada ao cliente.');
    } catch (err) { setFormError(err.message); } finally { setSaving(false); }
  };
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-base font-semibold text-slate-900 font-wide">Tarefas vinculadas</h3>
      <Button variant="primarySoft" size="sm" onClick={() => { setCreating(true); setFormError(''); }}><Plus size={16} aria-hidden="true" />Criar tarefa</Button>
    </div>
    {creating && <form onSubmit={create} className="mt-4 space-y-4 rounded-lg bg-slate-50 p-4">
      <p className="text-xs text-gray-500">Cliente vinculado: <strong>{clientName || `#${clientId}`}</strong></p>
      {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
      <fieldset disabled={saving || !options} className="space-y-3">
        <label className="block"><span className={formLabelClass}>O que precisa ser feito?</span><input autoFocus required maxLength={250} className={controlClass} placeholder="Ex.: Solicitar FGTS" value={title} onChange={e => setTitle(e.target.value)} /></label>
        <label className="block"><span className={formLabelClass}>Responsável</span><FancySelect disabled={!options?.canManageAll} ariaLabel="Responsável" value={String(assigneeId)} onChange={setAssigneeId} placeholder="Selecione quem vai cumprir" options={(options?.users || []).filter(user => user.isActive).map(user => ({ value: String(user.id), label: `${user.nome}${user.id === options.userId ? ' (eu)' : ''}` }))} /></label>
        <div><p className={formLabelClass}>Prazo (opcional)</p><div className="mb-2 flex flex-wrap gap-2">{[['Hoje', 0], ['Amanhã', 1], ['Próxima semana', 7]].map(([label, days]) => <button key={label} type="button" onClick={() => setDueDate(addTaskDays(taskToday(), days))} className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-primary hover:text-primary">{label}</button>)}</div>
          <input type="date" aria-label="Prazo da tarefa" className={controlClass} value={dueDate} onChange={e => setDueDate(e.target.value)} />{dueDate && <div className="mt-1 flex items-center justify-between text-xs text-gray-500"><span>{taskDateLabel(dueDate)}</span><button type="button" onClick={() => setDueDate('')} className="text-red-600">Remover prazo</button></div>}
        </div>
      </fieldset>
      <div className="flex items-center justify-end gap-2"><Button variant="ghost" size="sm" disabled={saving} onClick={() => setCreating(false)}>Cancelar</Button><Button type="submit" size="sm" disabled={!options} loading={saving} loadingLabel="Criando…">{options ? 'Criar tarefa' : 'Carregando…'}</Button></div>
    </form>}
    {error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> : !data ? <p className="mt-3 text-sm text-slate-500">Carregando…</p> : <><p className="mt-1 text-sm text-slate-500">{data.total} pendente(s)</p><ul className="mt-2 divide-y divide-slate-100">{data.tasks.slice(0,5).map(task => <li key={task.id} className="text-sm"><Link to={`/tasks?client=${clientId}&task=${task.id}`} className="block py-2.5 hover:text-primary"><span className="block break-words font-medium text-slate-800">{task.title}</span><span className="mt-1 flex flex-wrap items-center gap-2 text-xs"><span className="font-medium text-slate-700">{task.assignee.nome}</span>{task.dueDate && <span className="text-gray-500">{taskDateLabel(task.dueDate)}</span>}</span></Link></li>)}</ul></>}
    <Link className="mt-3 inline-block text-sm font-semibold text-primary" to={`/tasks?client=${clientId}`}>Ver todas as tarefas do cliente</Link>
  </div>;
}

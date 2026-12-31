import { useState } from 'react';
import { toast } from 'sonner';
import { taskApi } from '../../services/api';
import Button from '../ui/Button';
import { compactControlClass } from '../ui/styles';

// Criar uma lista ali mesmo. Não é um <form>: também aparece dentro do formulário da tarefa.
export default function TaskListForm({ canShare, onCreated, onCancel }) {
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [saving, setSaving] = useState(false);
  const create = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try { onCreated(await taskApi('/lists', { method: 'POST', body: { name: name.trim(), shared } })); }
    catch (failure) { toast.error(failure.message); setSaving(false); }
  };
  return <div role="group" aria-label="Nova lista" className="space-y-2">
    <input autoFocus maxLength={80} aria-label="Nome da lista" placeholder="Nome da lista" value={name} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); create(); } }} className={compactControlClass} />
    <div className="flex flex-wrap items-center gap-2">
      {canShare && <label className="mr-auto flex min-h-9 items-center gap-2 text-[13px] text-gray-700"><input type="checkbox" checked={shared} onChange={event => setShared(event.target.checked)} className="h-4 w-4 accent-primary" />A equipe toda usa</label>}
      <Button variant="ghost" size="sm" onClick={onCancel}>Cancelar</Button>
      <Button size="sm" disabled={!name.trim()} loading={saving} onClick={create}>Criar lista</Button>
    </div>
  </div>;
}

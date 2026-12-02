import { taskToday } from './taskDates';

export function clientInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts.at(-1)[0]).toUpperCase();
}

// "Cadastrado há 103 dias · 21/08/2026", ou null sem data válida.
export function clientCreatedLabel(createdAt, now = new Date()) {
  const created = createdAt ? new Date(createdAt) : null;
  if (!created || Number.isNaN(created.getTime()) || created > now) return null;
  const days = Math.round((Date.parse(`${taskToday(now)}T00:00:00Z`) - Date.parse(`${taskToday(created)}T00:00:00Z`)) / 86400000);
  const age = days === 0 ? 'hoje' : `há ${days} ${days === 1 ? 'dia' : 'dias'}`;
  return `Cadastrado ${age} · ${created.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`;
}

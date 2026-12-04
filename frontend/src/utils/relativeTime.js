// "agora", "há 5 min", "há 3 h", "há 2 dias": quanto tempo passou desde `value` (data ou texto ISO).
export function formatRelativeTime(value, now = Date.now()) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return 'agora';
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 1440) return `há ${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / 1440);
  return `há ${days} dia${days === 1 ? '' : 's'}`;
}

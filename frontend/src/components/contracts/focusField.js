const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Leva ao campo do formulário, de onde quer que a pessoa esteja (folha, régua ou barra de baixo). */
export default function focusField(field) {
  const box = document.querySelector(`[data-field="${field}"]`);
  if (!box) return;
  box.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  box.querySelector('input, textarea, button')?.focus({ preventScroll: true });
}

export function showPart(id) {
  document.getElementById(`parte-${id}`)?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
}

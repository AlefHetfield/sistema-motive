// O que uma tela estava mostrando (aba, filtros, busca e ordem), para ela voltar como a pessoa a deixou.
// Fica só nesta janela do navegador (sessionStorage) e só para quem estava usando.

/** `clean` recebe o que foi guardado, ou `{}`, e devolve só o que ainda existe na tela. */
export function loadView(storage, key, userId, clean) {
  let saved = null;
  try { saved = JSON.parse(storage.getItem(key)); } catch { /* começa do zero */ }
  return clean(saved && typeof saved === 'object' && saved.userId === userId ? saved : {});
}
export function saveView(storage, key, userId, view) {
  try { storage.setItem(key, JSON.stringify({ userId, ...view })); } catch { /* só não fica guardado */ }
}
export const savedText = value => (typeof value === 'string' ? value : '');
/** O valor guardado, se ainda for uma das opções; senão, a primeira escolha. */
export const savedChoice = (value, options, first) => (options.includes(value) ? value : first);

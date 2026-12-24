// Tamanho da interface. "Compacto" reduz a medida base (rem) no computador: fontes, botões e espaços encolhem juntos.
// O index.html repete esta regra para a página já abrir no tamanho certo; o teste confere os dois.
import { useSyncExternalStore } from 'react';

export const INTERFACE_SIZE_KEY = 'motive-interface-size';
// Notebooks: largura até 1399px ou pouca altura (Full HD com escala de 125% sobra perto de 730px). Celular fica fora.
export const SMALL_SCREEN_QUERY = '(min-width: 1024px) and (max-width: 1399px), (min-width: 1024px) and (max-height: 759px)';

const SIZES = ['auto', 'compact', 'comfortable'];
const normalize = value => (SIZES.includes(value) ? value : 'auto');
const readSaved = () => {
  try { return normalize(window.localStorage.getItem(INTERFACE_SIZE_KEY)); }
  catch { return 'auto'; }
};

let size = 'auto';
let media = null;
const listeners = new Set();

const isCompact = () => (size === 'auto' ? Boolean(media?.matches) : size === 'compact');
const apply = () => {
  document.documentElement.dataset.density = isCompact() ? 'compact' : 'comfortable';
  listeners.forEach(listener => listener());
};

// Chamado uma vez, antes de montar o React.
export function startInterfaceSize() {
  media = window.matchMedia(SMALL_SCREEN_QUERY);
  size = readSaved();
  media.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key !== INTERFACE_SIZE_KEY && event.key !== null) return;
    size = normalize(event.newValue);
    apply();
  });
  apply();
}

export const getInterfaceSize = () => size;

export function setInterfaceSize(value) {
  size = normalize(value);
  try { window.localStorage.setItem(INTERFACE_SIZE_KEY, size); }
  catch { /* Vale até fechar a página quando o navegador bloqueia o armazenamento. */ }
  apply();
}

export function subscribeInterfaceSize(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInterfaceSize() {
  return {
    size: useSyncExternalStore(subscribeInterfaceSize, getInterfaceSize),
    compact: useSyncExternalStore(subscribeInterfaceSize, isCompact),
    setSize: setInterfaceSize,
  };
}

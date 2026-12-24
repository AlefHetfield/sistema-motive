export const API_BASE_URL = import.meta.env.PROD
  ? window.location.origin
  : (import.meta.env.VITE_API_URL || 'http://localhost:3000');

// A API fica sempre ligada e responde em bem menos de 1 segundo. Uma espera longa costuma ser a internet
// de quem usa: a tela avisa depois de alguns segundos, e a checagem de sessão desiste com um erro recuperável.
export const SESSION_CHECK_TIMEOUT_MS = 20_000;
export const SLOW_CONNECTION_HINT_DELAY_MS = 4_000;
export const SLOW_CONNECTION_HINT = 'Está demorando mais que o normal. Verifique sua conexão com a internet.';


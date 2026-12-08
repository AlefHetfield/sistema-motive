export const API_BASE_URL = import.meta.env.PROD
  ? window.location.origin
  : (import.meta.env.VITE_API_URL || 'http://localhost:3000');

// O backend de produção (Render) adormece depois de um tempo sem uso, e a primeira requisição
// seguinte espera até ~1 minuto enquanto ele liga. A checagem de sessão precisa esperar esse tanto
// (com folga) em vez de dar erro, e a tela explica a demora depois de alguns segundos.
export const SERVER_WAKE_TIMEOUT_MS = 70_000;
export const SLOW_SERVER_HINT_DELAY_MS = 4_000;
export const SLOW_SERVER_HINT = 'O servidor pode estar iniciando depois de um tempo sem uso. Isso leva até 1 minuto.';


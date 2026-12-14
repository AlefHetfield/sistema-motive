// Preferências de cada pessoa guardadas neste navegador (a marca d'água, como as fotos saem do editor). O valor
// lido passa sempre pelo sanitize: o que estiver estragado ou faltando volta ao padrão.

export const userSettingKey = (prefix, userId) => `${prefix}:${userId ?? 'sem-usuario'}`;

// Como as fotos saem do editor: realçadas (o padrão) ou originais, sem nenhuma edição.
export const PHOTO_OUTPUT_STORAGE = 'motive:editor-fotos:saida:v1';
export const sanitizePhotoOutput = value => (value === 'original' ? 'original' : 'enhanced');

export function readUserSetting(key, sanitize, storage = globalThis.localStorage) {
  try {
    return sanitize(JSON.parse(storage?.getItem(key) || 'null'));
  } catch {
    return sanitize(null);
  }
}

export function saveUserSetting(key, value, storage = globalThis.localStorage) {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // navegador sem espaço ou em modo privado: vale só até fechar a página
  }
}

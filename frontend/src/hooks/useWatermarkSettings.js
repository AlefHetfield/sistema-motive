import { useCallback } from 'react';
import watermarkLogo from '../assets/marca-dagua-motive.png';
import { WATERMARK_STORAGE, sanitizeWatermark } from '../utils/watermark';
import useUserSetting from './useUserSetting';

// Endereço completo do logo: o worker que exporta as fotos busca por ele.
export const WATERMARK_LOGO_URL = typeof window === 'undefined' ? watermarkLogo : new URL(watermarkLogo, window.location.href).href;

// Marca d'água de quem está usando: ligada ou não, e o jeito (posição, tamanho, opacidade). Fica guardada neste
// navegador para cada usuário. update recebe só o que mudou.
export default function useWatermarkSettings() {
  const [settings, save] = useUserSetting(WATERMARK_STORAGE, sanitizeWatermark);
  const update = useCallback(changes => save(current => ({ ...current, ...changes })), [save]);
  return [settings, update];
}

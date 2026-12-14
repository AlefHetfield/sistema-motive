import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import watermarkLogo from '../assets/marca-dagua-motive.png';
import { readWatermark, sanitizeWatermark, saveWatermark, watermarkStorageKey } from '../utils/watermark';

// Endereço completo do logo: o worker que exporta as fotos busca por ele.
export const WATERMARK_LOGO_URL = typeof window === 'undefined' ? watermarkLogo : new URL(watermarkLogo, window.location.href).href;

// Marca d'água de quem está usando: ligada ou não, e o jeito (posição, tamanho, opacidade). Fica guardada neste
// navegador para cada usuário, e muda junto nas outras abas abertas (o editor e a ficha do imóvel).
export default function useWatermarkSettings() {
  const { user } = useAuth();
  const userId = user?.id;
  const [state, setState] = useState(() => ({ userId, settings: readWatermark(userId) }));
  const settings = state.userId === userId ? state.settings : readWatermark(userId);

  useEffect(() => {
    const key = watermarkStorageKey(userId);
    const sync = event => {
      if (event.key === key) setState({ userId, settings: readWatermark(userId) });
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [userId]);

  const update = useCallback(changes => {
    setState(current => {
      const base = current.userId === userId ? current.settings : readWatermark(userId);
      const next = sanitizeWatermark({ ...base, ...(typeof changes === 'function' ? changes(base) : changes) });
      saveWatermark(userId, next);
      return { userId, settings: next };
    });
  }, [userId]);

  return [settings, update];
}

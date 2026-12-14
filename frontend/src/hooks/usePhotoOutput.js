import { PHOTO_OUTPUT_STORAGE, sanitizePhotoOutput } from '../utils/userSettings';
import useUserSetting from './useUserSetting';

// Como as fotos saem do editor para quem está usando: 'enhanced' (realçadas, o padrão) ou 'original' (sem nenhuma
// edição, só com a marca d'água, se ligada). Fica guardado neste navegador para cada usuário.
export default function usePhotoOutput() {
  return useUserSetting(PHOTO_OUTPUT_STORAGE, sanitizePhotoOutput);
}

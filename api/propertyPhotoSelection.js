// Ordem e escolha das fotos do anúncio, feitas no editor de fotos e guardadas no imóvel. As regras são as mesmas do
// editor (frontend/src/utils/photoSelection.js).
import { sanitizePhotoSelection } from '../frontend/src/utils/photoSelection.js';

export { sanitizePhotoSelection };

// Como a ordem volta para o navegador. null: ordem da pasta, com todas as fotos.
export function photoSelectionResponse(record) {
  const selection = sanitizePhotoSelection(record?.photos);
  return selection ? { ...selection, updatedAt: record.updatedAt, updatedByName: record.updatedByName || '' } : null;
}

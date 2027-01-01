import { isContractDraft } from '../utils/contractForm';
import useSavedDraft, { readSavedDraft } from './useSavedDraft';

const keyOf = userId => `motive.contract-draft.v1.${userId}`;

/** O contrato que a pessoa deixou pela metade neste navegador, ou null. */
export function readContractDraft(userId) {
  const draft = readSavedDraft(keyOf(userId));
  return isContractDraft(draft) ? draft : null;
}

/** Guarda o contrato em andamento. `draft` null: não há nada para guardar. Devolve se o navegador recusou. */
export default function useContractDraft(userId, draft) {
  return useSavedDraft(keyOf(userId), draft);
}

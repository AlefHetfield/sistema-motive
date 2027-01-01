import { useEffect, useState } from 'react';
import { fetchMatriculaMetadata, fetchMatriculaPlan } from '../services/api';
import { requestOf } from '../utils/matriculaQuery';
import { prepareStreetCatalog } from '../utils/matriculaStreets';

const EMPTY = { streets: [], neighborhoods: [], cities: [], total: 0, source: '' };

/** As ruas, os bairros e as cidades da base. Sem eles a busca ainda funciona, só não sugere nomes. */
export function useMatriculaCatalog() {
  const [state, setState] = useState({ catalog: EMPTY, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchMatriculaMetadata(controller.signal)
      .then(data => { if (!controller.signal.aborted) setState({ catalog: { ...data, neighborhoods: data.neighborhoods || [], streets: prepareStreetCatalog(data.streets) }, failed: false }); })
      .catch(() => { if (!controller.signal.aborted) setState({ catalog: EMPTY, failed: true }); });
    return () => controller.abort();
  }, [attempt]);
  return { ...state, retry: () => setAttempt(value => value + 1) };
}

/**
 * A planta da busca que está no endereço (`search`, ou nulo). Enquanto outra carrega, `data` continua com a anterior; `filters` diz
 * a que busca ela responde.
 */
export function useMatriculaPlan(search) {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState(null);
  const [failure, setFailure] = useState(null);
  const key = search && `${JSON.stringify(search.filters)}#${attempt}`;
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    const filters = JSON.parse(key.slice(0, key.lastIndexOf('#')));
    fetchMatriculaPlan(requestOf(filters), controller.signal)
      .then(data => { if (!controller.signal.aborted) setAnswer({ key, filters, data }); })
      .catch(error => { if (!controller.signal.aborted) setFailure({ key, message: error.message }); });
    return () => controller.abort();
  }, [key]);
  const error = key && failure?.key === key ? failure.message : '';
  return { answer: key && !error ? answer : null, loading: Boolean(key) && !error && answer?.key !== key, error, retry: () => setAttempt(value => value + 1) };
}

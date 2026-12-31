import { createContext, useContext } from 'react';

/** O que falta ou está errado, por campo; `revealed`: a pessoa já tentou gerar. `active`: o campo em que ela está. */
export const ContractFormContext = createContext({ problems: new Map(), revealed: false, active: '' });

// O que falta só é cobrado depois de tentar gerar; o que está errado, assim que a pessoa sai do campo.
export function useProblem(field) {
  const { problems, revealed, active } = useContext(ContractFormContext);
  const problem = problems.get(field);
  if (!problem || (problem.missing ? !revealed : active === field && !revealed)) return null;
  return problem;
}

export const inputTone = problem => (!problem ? '' : problem.missing ? '!border-amber-500' : '!border-red-500');

export const linkClass = 'rounded text-[13px] font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11';

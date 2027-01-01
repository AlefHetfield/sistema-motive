import { useContext } from 'react';
import { ContractFormContext } from './formState';

/** O pedaço do texto que um campo escreve. Clicar nele leva ao campo. `optional`: vazio, não impede de gerar. */
export default function Slot({ field, text, label, optional = false }) {
  const { problems, active } = useContext(ContractFormContext);
  const filled = String(text ?? '').trim();
  const state = !filled ? (optional ? 'optional' : 'missing') : problems.has(field) ? 'wrong' : 'filled';
  return <span data-slot={field} data-state={state} data-active={active === field || undefined}>{filled || label}</span>;
}

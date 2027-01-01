import { useId, useState } from 'react';
import FormWindow from '../ui/FormWindow';
import { controlClass, formLabelClass } from '../ui/styles';

/** Pede a senha de um PDF. Cancelar deixa o arquivo de fora. */
export default function PasswordDialog({ name, wrong, answer }) {
  const id = useId();
  const [password, setPassword] = useState('');
  return <FormWindow title="Este PDF tem senha" action="Abrir" onSubmit={() => { if (password) answer(password); }} onClose={() => answer(null)}>
    <p className="text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">Digite a senha de <strong className="font-semibold text-slate-900">{name}</strong>. Em holerites e extratos, costuma ser uma parte do CPF.</p>
    <div><label htmlFor={id} className={formLabelClass}>Senha</label><input id={id} type="text" autoFocus autoComplete="off" autoCapitalize="none" spellCheck="false" value={password} onChange={event => setPassword(event.target.value)} aria-invalid={wrong || undefined} aria-describedby={wrong ? `${id}-wrong` : undefined} className={controlClass} />
      {wrong && <p id={`${id}-wrong`} role="alert" className="mt-1.5 text-[13px] font-medium text-red-700">A senha não abriu o arquivo. Confira e tente de novo.</p>}</div>
  </FormWindow>;
}

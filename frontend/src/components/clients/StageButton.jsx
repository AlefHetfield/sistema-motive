import { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { stageName } from '../../utils/clientPath';
import StageMenu from './StageMenu';

/** O nome da etapa; ao clicar, deixa escolher outra. Em espera, só mostra: primeiro é preciso retomar. */
export default function StageButton({ client, onStage, align, className = '', band = false }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const name = stageName(client);
  if (client.emEspera || !onStage) return <span className={`truncate font-semibold ${className}`}>{name}</span>;
  return <>
    <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Etapa de ${client.nome}: ${name}. Mudar`} title="Mudar de etapa" onClick={() => setOpen(value => !value)}
      className={`group/stage inline-flex min-w-0 items-center gap-0.5 rounded font-semibold focus-visible:outline-none focus-visible:ring-2 ${band ? 'focus-visible:ring-white' : 'text-slate-900 hover:text-primary focus-visible:ring-primary'} ${className}`}>
      <span className="truncate">{name}</span><ChevronDown size={band ? 18 : 14} aria-hidden="true" className={`shrink-0 ${band ? 'text-marca-200' : 'text-slate-500 group-hover/stage:text-primary'}`} />
    </button>
    {open && <StageMenu client={client} anchorRef={buttonRef} align={align} onPick={stage => onStage(client, stage)} onClose={() => setOpen(false)} />}
  </>;
}

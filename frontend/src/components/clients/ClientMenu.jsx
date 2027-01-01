import { useRef, useState } from 'react';
import { Archive, ArrowRight, Copy, FilePenLine, MessageCircle, MoreHorizontal, PauseCircle, PenLine, PlayCircle, RotateCcw, Trash2 } from 'lucide-react';
import Popover from '../ui/Popover';
import { clientTab, nextStage } from '../../utils/clientPath';

const item = 'flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary max-lg:min-h-11';

/** Tudo o que dá para fazer com um cliente, na ordem em que se usa. `actions` vem da página. */
export default function ClientMenu({ client, actions, showEdit = true, className = '' }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const tab = clientTab(client);
  const next = nextStage(client);
  const act = run => () => { setOpen(false); run(client); };
  return <>
    <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Ações de ${client.nome}`} onClick={() => setOpen(value => !value)}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11 max-lg:w-11 ${className || 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'}`}><MoreHorizontal size={19} aria-hidden="true" /></button>
    {open && <Popover anchorRef={buttonRef} align="right" label={`Ações de ${client.nome}`} onClose={() => setOpen(false)} className="w-72 p-1.5">
      {next?.finish && <button type="button" className={item} onClick={act(actions.finish)}><PenLine size={16} aria-hidden="true" />Concluir o processo</button>}
      {next?.stage && <button type="button" className={item} onClick={act(() => actions.stage(client, next.stage))}><ArrowRight size={16} aria-hidden="true" className="shrink-0" /><span className="min-w-0">Passar para {next.stage}</span></button>}
      {showEdit && <button type="button" className={item} onClick={act(actions.edit)}><FilePenLine size={16} aria-hidden="true" />Editar cadastro</button>}
      <button type="button" className={item} onClick={act(actions.send)}><MessageCircle size={16} aria-hidden="true" />Mandar andamento no WhatsApp</button>
      <button type="button" className={item} onClick={act(actions.copy)}><Copy size={16} aria-hidden="true" />Copiar andamento</button>
      {tab === 'active' && (client.emEspera
        ? <button type="button" className={item} onClick={act(actions.resume)}><PlayCircle size={16} aria-hidden="true" />Retomar atendimento</button>
        : <button type="button" className={item} onClick={act(actions.pause)}><PauseCircle size={16} aria-hidden="true" />Colocar em espera</button>)}
      {tab === 'signed' && <button type="button" className={item} onClick={act(actions.archive)}><Archive size={16} aria-hidden="true" />Arquivar</button>}
      {tab === 'archived' && <button type="button" className={item} onClick={act(actions.backToSigned)}><RotateCcw size={16} aria-hidden="true" />Voltar para Assinados</button>}
      {tab !== 'active' && <button type="button" className={item} onClick={act(actions.backToActive)}><RotateCcw size={16} aria-hidden="true" />Voltar para Ativos</button>}
      <div className="my-1 border-t border-slate-200" />
      <button type="button" className={`${item} !text-red-600 hover:!bg-red-50`} onClick={act(actions.remove)}><Trash2 size={16} aria-hidden="true" />Excluir cliente</button>
    </Popover>}
  </>;
}

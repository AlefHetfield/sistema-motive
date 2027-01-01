import { useId, useRef, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { clientProgressText } from '../../utils/clientMessage';
import { progressText } from '../../utils/clientPath';
import { phoneDigits } from '../../utils/leadOptions';
import { formatPhone, typePhone, whatsappUrl } from '../../utils/phone';
import Button from '../ui/Button';
import CopyAction from '../ui/CopyAction';
import { controlClass, formLabelClass, optionClass, textAreaClass } from '../ui/styles';
import useDialog from '../ui/useDialog';

const READERS = [{ value: 'client', label: 'Para o cliente' }, { value: 'broker', label: 'Para o corretor' }];

/**
 * O andamento pronto para mandar no WhatsApp, em duas versões: para o cliente, em palavras simples, e para o corretor, com as
 * etapas do processo. O texto pode ser mudado antes. `onPhone(numero)` guarda o WhatsApp que ainda não estava no cadastro.
 */
export default function ProgressDialog({ client, onPhone, onClose }) {
  const [reader, setReader] = useState('client');
  const [texts, setTexts] = useState(() => ({ client: clientProgressText(client), broker: progressText(client) }));
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState(false);
  const ref = useRef(null);
  const phoneRef = useRef(null);
  const id = useId();
  useDialog(ref, { onClose, escape: 'pristine' });
  const toClient = reader === 'client';
  const typed = phoneDigits(phone);
  const incomplete = toClient && !client.telefone && Boolean(phone.trim()) && !typed;
  const open = event => {
    if (incomplete) { event.preventDefault(); setProblem(true); phoneRef.current?.focus(); return; }
    if (toClient && !client.telefone && typed) onPhone(typed);
    onClose();
  };

  return <div className="mobile-safe-overlay fixed inset-0 z-[80] flex items-end justify-center bg-gray-950/50 sm:items-center sm:p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
      <header className="flex shrink-0 items-center justify-between gap-3 py-2.5 pl-5 pr-3">
        <h2 id={id} className="font-wide min-w-0 truncate text-base font-semibold text-slate-900">Mandar andamento</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-5 pt-1">
        <div role="group" aria-label="Para quem é a mensagem" className="grid grid-cols-2 gap-2">{READERS.map(item => <button key={item.value} type="button" aria-pressed={reader === item.value} onClick={() => setReader(item.value)} className={`${optionClass(reader === item.value)} min-h-11 px-3 !text-center text-sm font-semibold text-slate-900`}>{item.label}</button>)}</div>
        {!toClient
          ? <p className="text-[13px] leading-5 text-slate-600">O WhatsApp abre com o texto pronto e você escolhe a conversa{client.corretor ? ` de ${client.corretor}` : ''}.</p>
          : client.telefone
            ? <p className="text-[13px] leading-5 text-slate-600">Abre a conversa com <span className="whitespace-nowrap font-semibold text-slate-900">{formatPhone(client.telefone)}</span>.</p>
            : <div><label htmlFor={`${id}-phone`} className={formLabelClass}>WhatsApp de {client.nome || 'cliente'}</label>
              <input ref={phoneRef} id={`${id}-phone`} type="tel" inputMode="tel" autoComplete="off" placeholder="(19) 99999-0000" value={phone} onChange={event => { setPhone(typePhone(event.target.value)); setProblem(false); }} aria-describedby={`${id}-note`} aria-invalid={problem || undefined} className={controlClass} />
              <p id={`${id}-note`} role={problem ? 'alert' : undefined} className={`mt-1.5 text-[13px] leading-5 ${problem ? 'text-red-700' : 'text-slate-600'}`}>{problem ? 'Complete o número com o DDD.' : 'O número fica salvo no cadastro. Em branco, o WhatsApp abre e você escolhe a conversa.'}</p></div>}
        <div><label htmlFor={`${id}-text`} className={formLabelClass}>Mensagem</label><textarea id={`${id}-text`} rows={toClient ? 9 : 6} value={texts[reader]} onChange={event => { const { value } = event.target; setTexts(current => ({ ...current, [reader]: value })); }} className={`${textAreaClass} min-h-36 [field-sizing:content]`} /></div>
      </div>
      <footer className="flex shrink-0 items-center gap-2 border-t border-slate-200 px-5 py-3 sm:justify-end">
        <CopyAction as={Button} variant="ghost" className="max-lg:h-11" text={texts[reader]}>Copiar</CopyAction>
        <a href={whatsappUrl(toClient ? client.telefone || typed : '', texts[reader])} target="_blank" rel="noreferrer" onClick={open} className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 max-lg:h-11 max-sm:flex-1"><MessageCircle size={18} aria-hidden="true" className="shrink-0" />Abrir no WhatsApp</a>
      </footer>
    </div>
  </div>;
}

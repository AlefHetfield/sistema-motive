import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, UserRoundSearch } from 'lucide-react';
import useRemoteList from '../../hooks/useRemoteList';
import { fetchLeads } from '../../services/api';
import { leadWish, unbroken } from '../../utils/leadList';
import { leadsFor, offerMessage } from '../../utils/leadMatch';
import { WhatsAppLink } from '../leads/parts';
import Button from '../ui/Button';
import { OFFERED_STATUSES } from './propertyConstants';

const SHOWN = 5;
const load = async () => (await fetchLeads()).leads;

function Person({ lead, asked, reason, property, showOwner }) {
  const offered = OFFERED_STATUSES.includes(property.status);
  const note = asked ? 'Já perguntou por este imóvel' : reason && reason[0].toLocaleUpperCase('pt-BR') + reason.slice(1);
  return <li className="flex items-center gap-3 py-2">
    <div className="min-w-0 flex-1 text-[13px] leading-5 text-slate-600">
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2"><Link to={`/interessados?lead=${lead.id}`} className="rounded-sm text-sm font-semibold leading-6 text-slate-900 underline-offset-2 [overflow-wrap:anywhere] hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{lead.name}</Link>{showOwner && <span>Com {lead.ownerName}</span>}</p>
      {leadWish(lead) && <p>{unbroken(leadWish(lead))}</p>}
      {note && <p className="font-semibold text-slate-900">{unbroken(note)}</p>}
    </div>
    {/* Fora de oferta não se manda o imóvel: abre só a conversa. */}
    <WhatsAppLink lead={lead} {...(offered ? { text: offerMessage(lead, property, { reason, asked }), hint: `Mandar este imóvel para ${lead.name} no WhatsApp` } : {})}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11 max-lg:w-11 max-lg:border max-lg:border-gray-300" />
  </li>;
}

/** Quem procura um imóvel como este, entre os interessados que a pessoa pode ver. `showOwner`: diz quem atende cada um. */
export default function PropertyLeads({ property, showOwner }) {
  const list = useRemoteList(load, 'leads');
  const people = useMemo(() => leadsFor(property, list.items || []), [property, list.items]);
  const [all, setAll] = useState(false);
  const hidden = all ? 0 : people.length - SHOWN;
  const headline = list.failed ? 'Não carregou' : !list.items ? 'Consultando…' : people.length === 1 ? '1 pessoa' : people.length ? `${people.length} pessoas` : 'Ninguém';
  return <details open={people.length > 0 || list.failed} aria-label="Interessados neste imóvel" className="group">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-3 text-slate-800 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden">
      <span className="flex items-center gap-2 text-sm font-semibold"><UserRoundSearch size={17} className="shrink-0 text-primary" aria-hidden="true" />Interessados</span>
      <span className="flex items-center gap-2"><span className={`text-xs font-semibold tabular-nums ${people.length ? 'text-primary' : 'text-slate-500'}`}>{headline}</span><ChevronRight size={16} className="shrink-0 text-slate-400 transition-transform group-open:rotate-90" aria-hidden="true" /></span>
    </summary>
    <div className="pb-3">
      {list.failed ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-red-700">Os interessados não carregaram.<Button size="sm" variant="secondary" onClick={list.retry}>Tentar de novo</Button></div>
        : people.length ? <>
          <ul className="divide-y divide-slate-100">{(hidden > 0 ? people.slice(0, SHOWN) : people).map(item => <Person key={item.lead.id} {...item} property={property} showOwner={showOwner} />)}</ul>
          {hidden > 0 && <Button variant="ghost" className="-ml-3 max-lg:h-11" onClick={() => setAll(true)}>{hidden === 1 ? 'Ver o outro' : `Ver os outros ${hidden}`}</Button>}
        </> : list.items && <p className="text-sm leading-6 text-slate-600">Ninguém procura um assim agora.</p>}
    </div>
  </details>;
}

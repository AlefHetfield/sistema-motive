import { PhoneCall } from 'lucide-react';
import { clientPropertyLabel } from '../../utils/clientProperty';
import { offersLabel } from '../../utils/leadMatch';
import { contactDay, lastContact, leadMoney, leadTab, leadWish, unbroken } from '../../utils/leadList';
import { STAGE_LABELS } from '../../utils/leadOptions';
import { taskDayDiff, taskShortDate, taskToday } from '../../utils/taskDates';
import Button from '../ui/Button';
import { StageMark, WhatsAppLink } from './parts';

/** O que a pessoa procura é a linha em destaque; o resto ajuda a lembrar quem é. */
function LeadRow({ lead, today, showOwner, twin, offers, actions }) {
  const open = leadTab(lead) === 'open';
  const wish = leadWish(lead);
  const diff = taskDayDiff(lead.nextContactAt, today);
  const extras = [leadMoney(lead), lead.property && `Viu ${clientPropertyLabel(lead.property)}`].filter(Boolean);
  return <li data-lead={lead.id} className="relative border-t border-slate-200 transition-colors first:border-t-0 hover:bg-slate-50">
    <div className="mx-auto grid max-w-[1600px] gap-y-2.5 px-4 py-4 lg:grid-cols-[14rem_minmax(0,1fr)_11.5rem_auto] lg:items-center lg:gap-x-7 lg:px-7 compact:px-4">
      <div className="min-w-0">
        <button type="button" onClick={() => actions.open(lead)} className="max-w-full truncate rounded-sm text-left text-sm font-semibold leading-6 text-slate-900 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary">{lead.name}</button>
        {(lead.source || showOwner) && <p className="truncate text-[13px] leading-5 text-slate-600">{showOwner ? `Com ${lead.ownerName}` : lead.source}</p>}
        {twin && <p className="text-[13px] font-medium leading-5 text-amber-800">Mesmo WhatsApp de {twin.name}{showOwner && twin.ownerId !== lead.ownerId && `, com ${twin.ownerName}`}</p>}
      </div>
      <div className="min-w-0">
        <p className={wish ? 'font-wide text-[17px] font-semibold leading-6 text-slate-900' : 'text-sm leading-6 text-slate-600'}>{unbroken(wish) || 'Ainda não disse o que procura'}</p>
        {extras.length > 0 && <p className="mt-0.5 text-[13px] leading-5 text-slate-600">{unbroken(extras.join('. '))}</p>}
        {offers && offersLabel(offers) && <p className="mt-1 flex flex-wrap gap-x-3 text-[13px] leading-5 text-slate-600"><span className={offers.fits.length ? 'font-semibold text-slate-900' : ''}>{offersLabel(offers)}</span>{offers.news > 0 && <span className="font-semibold text-primary">{offers.news === 1 ? '1 novidade' : `${offers.news} novidades`}</span>}</p>}
      </div>
      {open ? <div className="flex flex-wrap items-center gap-x-4 gap-y-1 lg:block">
        <p className={`text-sm font-semibold leading-6 ${diff === null || diff < 0 ? 'text-amber-800' : 'text-slate-900'}`}>{contactDay(lead.nextContactAt, today)}</p>
        <StageMark stage={lead.stage} />
        <p className="text-[13px] leading-5 text-slate-600 max-lg:w-full">{lastContact(lead, today)}</p>
      </div> : <p className="text-sm leading-6 text-slate-700">{STAGE_LABELS[lead.stage]}{lead.closedAt && ` em ${taskShortDate(taskToday(new Date(lead.closedAt)), today)}`}{lead.lostReason && <span className="block text-[13px] leading-5 text-slate-600">{lead.lostReason}</span>}</p>}
      {open && <div className="relative z-10 flex items-center gap-2 lg:w-[14.5rem] lg:justify-end">
        <WhatsAppLink lead={lead} className="flex h-10 w-10 items-center justify-center rounded-xl text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:order-2 max-lg:h-11 max-lg:w-11 max-lg:border max-lg:border-gray-300" />
        <Button variant="secondary" className="max-lg:h-11 max-lg:flex-1" aria-label={`Registrar contato com ${lead.name}`} onClick={() => actions.contact(lead)}><PhoneCall size={16} aria-hidden="true" />Registrar contato</Button>
      </div>}
    </div>
  </li>;
}

/** `offers`: o que serve para cada um, por id. */
export default function LeadRows({ groups, today, showOwner, twins, offers, actions }) {
  return <div className="pb-6">{groups.map(group => <section key={group.key} aria-label={group.label || undefined}>
    {group.label && <h2 className="mx-auto flex max-w-[1600px] items-baseline gap-2.5 px-4 pb-2.5 pt-6 lg:px-7 compact:px-4"><span className={`font-wide text-lg font-semibold leading-6 ${group.alert ? 'text-amber-800' : 'text-slate-900'}`}>{group.label}</span><span className="text-sm tabular-nums text-slate-600">{group.leads.length}</span></h2>}
    <ul className="border-y border-slate-200 bg-white">{group.leads.map(lead => <LeadRow key={lead.id} lead={lead} today={today} showOwner={showOwner} twin={twins[lead.id]} offers={offers[lead.id]} actions={actions} />)}</ul>
  </section>)}</div>;
}

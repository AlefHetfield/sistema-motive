import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { offerMessage, offersFor, wishGaps } from '../../utils/leadMatch';
import { leadWish, unbroken } from '../../utils/leadList';
import { propertyFacts, propertyName, propertyPrice } from '../../utils/propertyShare';
import { ListState, Section } from '../clients/SheetParts';
import PropertyPhoto from '../properties/PropertyPhoto';
import Button from '../ui/Button';
import { WhatsAppLink } from './parts';

const SHOWN = { fits: 4, near: 3 }, MORE = 10;
const textButton = 'rounded-sm font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const list = new Intl.ListFormat('pt-BR');

function Offer({ lead, property, reason, news }) {
  const name = propertyName(property);
  const where = [property.neighborhood, property.city].filter(place => place && place !== name);
  return <li data-offer={property.id} className="relative -mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50">
    <span className="h-16 w-[5.25rem] shrink-0 overflow-hidden rounded bg-slate-100"><PropertyPhoto property={property} label={false} /></span>
    <div className="min-w-0 flex-1 text-[13px] leading-5 text-slate-600">
      <p className="flex flex-wrap items-baseline gap-x-2.5"><span className="font-wide text-[15px] font-semibold tabular-nums leading-6 text-slate-900">{propertyPrice(property)}</span>
        {news && <span className="font-semibold text-primary">{unbroken(news)}</span>}{property.id === lead.propertyId && <span className="font-medium text-slate-900">Chamou a atenção</span>}</p>
      <Link to={`/properties-map?property=${property.id}`} className="block truncate rounded-sm text-sm font-medium text-slate-900 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary">{[property.code, name].filter(Boolean).join(', ')}</Link>
      <p className="truncate">{[...where, ...propertyFacts(property)].join(', ')}</p>
      {reason && <p className="font-semibold text-slate-900">{unbroken(reason[0].toLocaleUpperCase('pt-BR') + reason.slice(1))}</p>}
    </div>
    <WhatsAppLink lead={lead} text={offerMessage(lead, property, { reason })} hint={`Mandar ${property.code || name} para ${lead.name} no WhatsApp`} className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11 max-lg:w-11 max-lg:border max-lg:border-gray-300 max-lg:bg-white" />
  </li>;
}

function Offers({ lead, items, shown }) {
  const [count, setCount] = useState(shown);
  const hidden = items.length - count;
  return <>
    <ul className="space-y-1">{items.slice(0, count).map(item => <Offer key={item.property.id} lead={lead} {...item} />)}</ul>
    {hidden > 0 && <Button variant="ghost" className="-ml-3 mt-1 max-lg:h-11" onClick={() => setCount(count + MORE)}>{hidden === 1 ? 'Ver o outro' : hidden > MORE ? `Ver mais ${MORE}` : `Ver os outros ${hidden}`}</Button>}
  </>;
}

/** Os imóveis para esta pessoa: os que servem e, à parte, os que quase servem, com o que falta. `properties`: { items, failed, retry }. */
export default function LeadOffers({ lead, properties, onEdit }) {
  const { fits, near } = useMemo(() => offersFor(lead, properties.items || []), [lead, properties.items]);
  const gaps = wishGaps(lead);
  if (!leadWish(lead)) return <Section title="Imóveis que servem"><div className="flex flex-wrap items-center justify-between gap-3">
    <p className="max-w-[24rem] text-sm leading-6 text-slate-600">Com o tipo, a cidade ou o valor que a pessoa procura, os imóveis aparecem aqui.</p>
    <Button variant="secondary" className="max-lg:h-11" onClick={() => onEdit(lead)}>Anotar o que procura</Button>
  </div></Section>;
  return <Section title="Imóveis que servem" action={fits.length > 0 && <span className="text-sm tabular-nums text-slate-600">{fits.length}</span>}>
    <ListState list={properties} error="Os imóveis não carregaram." empty="Nenhum imóvel cadastrado.">
      {fits.length ? <Offers lead={lead} items={fits} shown={SHOWN.fits} /> : <p className="text-sm leading-6 text-slate-600">Nenhum imóvel à venda serve agora. Quando entrar um, ele aparece aqui como novidade.</p>}
      {near.length > 0 && <div className="mt-5"><h4 className="mb-1.5 text-sm font-semibold text-slate-900">Quase servem</h4><Offers lead={lead} items={near} shown={SHOWN.near} /></div>}
    </ListState>
    {gaps.length > 0 && <p className="mt-3 text-[13px] leading-5 text-slate-600">Para acertar mais, <button type="button" onClick={() => onEdit(lead)} className={textButton}>anote também {list.format(gaps)}</button>.</p>}
  </Section>;
}

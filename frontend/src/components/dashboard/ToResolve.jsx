import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import { ProcessSteps } from '../ProcessTrack';
import { CLIENT_STATUS_PHASES, clientNeedsAttention, clientPhaseIndex } from '../../utils/clientStatus';
import { STALLED_CLIENT_DAYS } from '../../utils/clientStatusAge';
import { SIGNED_STAGE_STEPS, signedStepIndex } from '../../utils/signedStage';

const VISIBLE = 8;
// Esconder um ou dois clientes não vale um clique: só encurta a lista a partir daqui.
const COLLAPSE_FROM = 11;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// Há quantos dias o cliente está na etapa: é o que ordena a lista, por isso abre a linha.
function StageDays({ days }) {
  if (days === null) return <span className="w-14 shrink-0 text-[13px] text-gray-500" title="Tempo nesta etapa não registrado">sem data</span>;
  if (days === 0) return <span className="w-14 shrink-0 text-sm font-semibold text-gray-700" title="Nesta etapa desde hoje">hoje</span>;
  return <span className={`w-14 shrink-0 ${days >= STALLED_CLIENT_DAYS ? 'text-amber-700' : 'text-gray-700'}`} title={`Nesta etapa há ${plural(days, 'dia', 'dias')}`}>
    <span className="font-display block text-[1.375rem] font-semibold leading-6 tabular-nums">{days}</span>
    <span className="block text-xs leading-4">{days === 1 ? 'dia' : 'dias'}</span>
  </span>;
}

function ClientRow({ client, signed, days }) {
  const steps = signed ? SIGNED_STAGE_STEPS : CLIENT_STATUS_PHASES;
  const current = signed ? signedStepIndex(client.etapaPosAssinatura) : clientPhaseIndex(client.status);
  const owner = client.responsavel || client.corretor;
  return <li>
    <Link to={`/clients?client=${client.id}`} className="group flex min-h-16 items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:gap-5 lg:px-5 compact:min-h-14 compact:py-2">
      <StageDays days={days} />
      <span className="min-w-0 flex-[1.3]">
        <span className="block truncate text-[15px] font-semibold leading-5 text-gray-900 group-hover:text-primary">{client.nome || 'Cliente sem nome'}</span>
        <span className="mt-0.5 block truncate text-[13px] text-gray-600">{signed ? `${client.etapaPosAssinatura} (já assinado)` : client.status}</span>
      </span>
      <span className="hidden min-w-0 flex-1 text-[13px] md:block">
        <span className="block truncate leading-5 text-gray-700" title={client.imovel || undefined}>{client.imovel || 'Imóvel não informado'}</span>
        {owner && <span className="mt-0.5 block truncate text-gray-500">Com {owner}</span>}
      </span>
      <span className="flex w-12 shrink-0 justify-start"><ProcessSteps steps={steps} current={current} attention={signed || clientNeedsAttention(client)} /></span>
    </Link>
  </li>;
}

const REVIEW_LABELS = {
  stale: count => [plural(count, 'imóvel', 'imóveis'), 'para confirmar a disponibilidade'],
  confirming: count => [plural(count, 'imóvel', 'imóveis'), 'com a disponibilidade sendo confirmada'],
};

function ReviewRow({ item }) {
  const [amount, rest] = REVIEW_LABELS[item.key](item.count);
  return <Link to={item.to} className="group flex min-h-12 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:gap-5 lg:px-5">
    <span className="w-14 shrink-0 text-gray-500"><Home size={20} aria-hidden="true" /></span>
    <span className="min-w-0 flex-1 text-gray-600"><span className="font-semibold text-gray-900 group-hover:text-primary">{amount}</span> {rest}</span>
    <ChevronRight size={17} aria-hidden="true" className="shrink-0 text-gray-400 group-hover:text-primary" />
  </Link>;
}

/**
 * O que está esperando alguém agir: clientes parados ou com pendência e imóveis para confirmar. `clients` e
 * `properties` vêm de utils/dashboard.js, já em ordem; null quando não puderam ser carregados.
 */
export default function ToResolve({ clients, properties, className = '' }) {
  const [showAll, setShowAll] = useState(false);
  const long = clients?.length >= COLLAPSE_FROM;
  const shown = long && !showAll ? clients.slice(0, VISIBLE) : clients;
  return <section aria-labelledby="to-resolve-title" className={`rounded-2xl bg-white pb-2 ${className}`}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-3 pb-2 pt-4 lg:px-5 lg:pt-5 compact:pt-4">
      <h2 id="to-resolve-title" className="font-display text-lg font-semibold leading-7 text-gray-900">Para resolver</h2>
      {clients?.length > 0 && <p className="text-[13px] text-gray-600">Quem está há mais tempo na mesma etapa vem primeiro</p>}
    </div>
    {!clients && <p className="px-3 py-8 text-sm text-gray-600 lg:px-5">Não foi possível conferir os clientes agora.</p>}
    {clients?.length === 0 && <p className="px-3 pb-6 pt-2 text-sm leading-6 text-gray-600 lg:px-5">
      <span className="block font-semibold text-gray-900">Nenhum cliente esperando por você.</span>
      Ninguém com pendência nem parado há {STALLED_CLIENT_DAYS} dias ou mais.
    </p>}
    {clients?.length > 0 && <ul id="to-resolve-list">{shown.map(item => <ClientRow key={item.client.id} {...item} />)}</ul>}
    {long && <button type="button" aria-expanded={showAll} aria-controls="to-resolve-list" onClick={() => setShowAll(value => !value)} className="mx-3 min-h-11 rounded-lg px-3 text-sm font-semibold text-primary transition-colors hover:bg-gray-50 sm:ml-[4.75rem] lg:ml-[5.75rem]">
      {showAll ? 'Mostrar menos' : `Mostrar os ${clients.length} clientes`}
    </button>}
    {properties?.length > 0 && <div className="mx-3 mt-2 border-t border-gray-200 pt-2 lg:mx-5"><div className="-mx-3 lg:-mx-5">{properties.map(item => <ReviewRow key={item.key} item={item} />)}</div></div>}
  </section>;
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronRight, Home } from 'lucide-react';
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
  if (days === null) return <span className="w-12 shrink-0 text-center text-xs text-gray-500" title="Tempo nesta etapa não registrado">sem data</span>;
  if (days === 0) return <span className="w-12 shrink-0 text-center text-sm font-semibold text-gray-700" title="Nesta etapa desde hoje">hoje</span>;
  return (
    <span className={`w-12 shrink-0 text-center ${days >= STALLED_CLIENT_DAYS ? 'text-amber-700' : 'text-gray-700'}`} title={`Nesta etapa há ${plural(days, 'dia', 'dias')}`}>
      <span className="font-display block text-xl font-semibold leading-6 tabular-nums">{days}</span>
      <span className="block text-xs leading-3">{days === 1 ? 'dia' : 'dias'}</span>
    </span>
  );
}

function PriorityRow({ client, signed, days }) {
  const steps = signed ? SIGNED_STAGE_STEPS : CLIENT_STATUS_PHASES;
  const current = signed ? signedStepIndex(client.etapaPosAssinatura) : clientPhaseIndex(client.status);
  const owner = client.responsavel || client.corretor;
  return (
    <li>
      <Link to={`/clients?client=${client.id}`} className="group flex min-h-[60px] items-center gap-3 px-3 py-2 transition-colors hover:bg-gray-50 sm:gap-4 sm:px-4">
        <StageDays days={days} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-gray-900">{client.nome || 'Cliente sem nome'}</span>
          <span className="mt-0.5 block truncate text-[13px] text-gray-600">{signed ? `${client.etapaPosAssinatura} (já assinado)` : client.status}</span>
        </span>
        {owner && <span className="hidden w-36 shrink-0 truncate text-[13px] text-gray-500 md:block" title={`Responsável: ${owner}`}>{owner}</span>}
        <span className="flex w-12 shrink-0 justify-start">
          <ProcessSteps steps={steps} current={current} attention={signed || clientNeedsAttention(client)} />
        </span>
        <ChevronRight size={16} aria-hidden="true" className="hidden shrink-0 text-gray-300 group-hover:text-primary sm:block" />
      </Link>
    </li>
  );
}

const reviewLabel = ({ confirming, days }) => (confirming ? 'Precisa ser confirmada' : days === null ? 'Nunca revisada' : `Sem revisão há ${plural(days, 'dia', 'dias')}`);

// Os imóveis ficam numa linha só, que abre a lista: não disputam espaço com os clientes.
function PropertyReview({ items }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-gray-100">
      <button type="button" aria-expanded={open} aria-controls="property-review" onClick={() => setOpen(value => !value)} className="flex min-h-[52px] w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-gray-50 sm:gap-4 sm:px-4">
        <span className="flex w-12 shrink-0 justify-center text-gray-500"><Home size={18} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 text-sm font-semibold text-gray-900">
          {plural(items.length, 'imóvel', 'imóveis')} para revisar <span className="font-normal text-gray-600">a disponibilidade</span>
        </span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-gray-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id="property-review" className="max-h-80 divide-y divide-gray-100 overflow-y-auto border-t border-gray-100">
          {items.map(item => (
            <li key={item.property.id}>
              <Link to={`/properties-map?property=${item.property.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-2 pl-[4.5rem] pr-4 text-sm transition-colors hover:bg-gray-50 sm:pl-20">
                <span className="min-w-0 truncate text-gray-900">{item.property.title || item.property.code || 'Imóvel sem título'}</span>
                <span className="text-[13px] text-gray-500">{reviewLabel(item)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Quem precisa de atenção hoje. `clients` e `properties` vêm de utils/dashboard.js, já em ordem;
 * null quando não puderam ser carregados.
 */
export default function ClientPriorities({ clients, properties, className = '' }) {
  const [showAll, setShowAll] = useState(false);
  const long = clients?.length >= COLLAPSE_FROM;
  const shown = long && !showAll ? clients.slice(0, VISIBLE) : clients;
  return (
    <section aria-labelledby="priorities-title" className={`app-card overflow-hidden rounded-2xl border bg-white ${className}`}>
      <div className="flex items-baseline justify-between gap-4 px-4 pb-3 pt-4">
        <div>
          <h2 id="priorities-title" className="text-base font-semibold text-gray-900">Prioridades de hoje</h2>
          <p className="mt-0.5 text-[13px] text-gray-600">Quem está na mesma etapa há mais tempo vem primeiro</p>
        </div>
        {clients?.length > 0 && <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-700">{plural(clients.length, 'cliente', 'clientes')}</span>}
      </div>

      {!clients && <p className="px-6 py-12 text-center text-sm text-gray-500">Não foi possível conferir os clientes agora.</p>}
      {clients?.length === 0 && (
        <div className="px-6 py-12 text-center">
          <CheckCircle2 size={28} aria-hidden="true" className="mx-auto text-emerald-500" />
          <p className="mt-2 text-sm font-semibold text-gray-800">Nenhum cliente esperando por você</p>
          <p className="mt-1 text-[13px] text-gray-600">Ninguém com pendência nem parado há {STALLED_CLIENT_DAYS} dias ou mais.</p>
        </div>
      )}
      {clients?.length > 0 && <ul id="priorities-list" className="divide-y divide-gray-100 border-t border-gray-100">{shown.map(item => <PriorityRow key={item.client.id} {...item} />)}</ul>}
      {long && (
        <button type="button" aria-expanded={showAll} aria-controls="priorities-list" onClick={() => setShowAll(value => !value)} className="min-h-11 w-full border-t border-gray-100 px-4 text-sm font-semibold text-primary transition-colors hover:bg-gray-50">
          {showAll ? 'Mostrar menos' : `Mostrar os ${clients.length} clientes`}
        </button>
      )}

      {properties?.length > 0 && <PropertyReview items={properties} />}
    </section>
  );
}

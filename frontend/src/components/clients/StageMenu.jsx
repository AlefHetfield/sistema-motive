import { Check } from 'lucide-react';
import Popover from '../ui/Popover';
import { getStatusDefinition, statusToneIconClasses } from '../ui/statusDefinitions';
import { clientTab } from '../../utils/clientPath';
import { CLIENT_STATUS_PHASES } from '../../utils/clientStatus';
import { NO_SIGNED_STAGE_LABEL, SIGNED_STAGE_PHASES } from '../../utils/signedStage';

const COLUMNS = {
  active: [CLIENT_STATUS_PHASES.slice(0, 3), CLIENT_STATUS_PHASES.slice(3)],
  signed: [[{ label: 'Assinatura', statuses: [null] }, ...SIGNED_STAGE_PHASES]],
};

/** Todas as etapas, por fase, para escolher uma. Nos assinados há também "sem etapa" (null). */
export default function StageMenu({ client, anchorRef, align, onPick, onClose }) {
  const tab = clientTab(client);
  const current = (tab === 'signed' ? client.etapaPosAssinatura : client.status) || null;
  const columns = COLUMNS[tab];
  const move = event => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const options = [...event.currentTarget.querySelectorAll('button')];
    options[Math.min(options.length - 1, Math.max(0, options.indexOf(document.activeElement) + step))]?.focus();
  };
  return <Popover anchorRef={anchorRef} align={align} label={`Etapa de ${client.nome}`} onClose={onClose} className={`p-1.5 ${columns.length > 1 ? 'w-[33rem]' : 'w-64'}`}>
    <div className={`grid gap-x-2 ${columns.length > 1 ? 'sm:grid-cols-2' : ''}`} onKeyDown={move}>
      {columns.map(phases => <div key={phases[0].label}>
        {phases.map(phase => <div key={phase.label} role="group" aria-label={phase.label} className="pb-1">
          <p aria-hidden="true" className="px-2.5 pb-0.5 pt-2 text-xs font-semibold text-slate-600">{phase.label}</p>
          {phase.statuses.map(status => {
            const { icon: Icon, tone } = getStatusDefinition(status || 'Assinado');
            const selected = status === current;
            return <button key={status || 'none'} type="button" aria-pressed={selected} data-autofocus={selected ? '' : undefined} onClick={() => { onClose(); if (!selected) onPick(status); }}
              className={`flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary max-lg:min-h-11 ${selected ? 'bg-primary/10 font-semibold text-primary' : 'text-slate-800 hover:bg-slate-100'}`}>
              <Icon size={16} aria-hidden="true" className={`shrink-0 ${statusToneIconClasses[tone] || 'text-gray-500'}`} />
              <span className="min-w-0 flex-1">{status || `${NO_SIGNED_STAGE_LABEL}, sem etapa`}</span>
              {selected && <Check size={16} aria-hidden="true" className="shrink-0" />}
            </button>;
          })}
        </div>)}
      </div>)}
    </div>
  </Popover>;
}

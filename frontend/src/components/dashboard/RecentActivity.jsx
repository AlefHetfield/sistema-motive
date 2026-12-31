import { Link } from 'react-router-dom';
import { formatRelativeTime } from '../../utils/relativeTime';
import { NO_SIGNED_STAGE_LABEL } from '../../utils/signedStage';

const ACTION_LABELS = {
  created: 'cadastrou',
  updated: 'atualizou',
  status_changed: 'mudou a etapa de',
  stage_changed: 'mudou a etapa de',
  deleted: 'moveu para a lixeira',
  restored: 'restaurou da lixeira',
  purged: 'apagou de vez',
  paused: 'colocou em espera',
  resumed: 'retomou o atendimento de',
  simulation_created: 'salvou uma simulação de',
  simulation_deleted: 'excluiu uma simulação de',
  contract_created: 'gerou um contrato de',
  contract_deleted: 'excluiu um contrato de',
};

const change = ({ action, statusAntes, statusDepois, etapaAntes, etapaDepois }) => {
  if (action === 'status_changed') return `${statusAntes || 'Sem status'} → ${statusDepois || 'Sem status'}`;
  if (action === 'stage_changed') return `${etapaAntes || NO_SIGNED_STAGE_LABEL} → ${etapaDepois || NO_SIGNED_STAGE_LABEL}`;
  return null;
};

export default function RecentActivity({ activities }) {
  return (
    <section aria-labelledby="activity-title" className="app-card rounded-2xl border bg-white">
      <h2 id="activity-title" className="px-4 pb-1 pt-4 text-base font-semibold text-gray-900">Atividade recente</h2>
      {activities?.length > 0 ? (
        <ul className="grid gap-x-4 px-2 pb-3 md:grid-cols-2 xl:grid-cols-3">
          {activities.map(activity => (
            <li key={activity.id} className="min-w-0">
              <Link to={`/clients?client=${activity.clientId}`} className="block rounded-lg px-2 py-2.5 transition-colors hover:bg-gray-50">
                <span className="block text-sm text-gray-600"><span className="font-semibold text-gray-900">{activity.userName}</span> {ACTION_LABELS[activity.action] || 'atualizou'} <span className="font-semibold text-gray-900">{activity.clientNome}</span></span>
                {change(activity) && <span className="mt-0.5 block truncate text-xs text-gray-600" title={change(activity)}>{change(activity)}</span>}
                <span className="mt-0.5 block text-xs text-gray-500">{formatRelativeTime(activity.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="px-4 py-6 text-sm text-gray-500">{activities ? 'Nenhuma atividade recente.' : 'Não foi possível carregar as atividades agora.'}</p>}
    </section>
  );
}

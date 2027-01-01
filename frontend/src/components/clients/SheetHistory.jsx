import { moment } from '../../utils/clientFormat';
import { stageStays } from '../../utils/clientPath';
import { NO_SIGNED_STAGE_LABEL, SIGNED_CLIENT_STATUSES } from '../../utils/signedStage';
import { ListState, Section } from './SheetParts';

const status = value => (SIGNED_CLIENT_STATUSES.includes(value) ? 'Assinado' : value || 'Sem etapa');
const ACTIONS = {
  created: 'Cliente cadastrado', deleted: 'Movido para a lixeira', restored: 'Restaurado da lixeira', paused: 'Colocado em espera', resumed: 'Atendimento retomado',
  simulation_created: 'Simulação salva', simulation_deleted: 'Simulação excluída', contract_created: 'Contrato gerado', contract_deleted: 'Contrato excluído',
};
const describe = item => {
  if (item.action === 'status_changed') return `Passou para ${status(item.statusDepois)}`;
  if (item.action === 'stage_changed') return `Passou para ${item.etapaDepois || NO_SIGNED_STAGE_LABEL}`;
  if (item.action === 'renamed') return `Nome alterado. Antes: ${item.clientNome}`;
  if (item.action === 'property_renamed') return `Imóvel reescrito. Antes: ${item.clientNome}`;
  if (item.action === 'city_renamed') return `Cidade reescrita. Antes: ${item.clientNome}`;
  return ACTIONS[item.action] || 'Cadastro alterado';
};
const stayed = ({ days, stage }) => `${days === 0 ? 'Menos de um dia' : `${days} ${days === 1 ? 'dia' : 'dias'}`} em ${status(stage)}`;

/** O que aconteceu com o cliente, do mais novo ao mais antigo. Entre duas etapas, quanto tempo ele ficou na anterior. */
export default function SheetHistory({ activities }) {
  const stays = stageStays(activities.items || []);
  return <Section title="Histórico">
    <ListState list={activities} empty="Nada registrado ainda." error="Não foi possível carregar o histórico.">
      <ol>{activities.items?.map(item => {
        const stay = stays.get(item.id);
        const step = ['created', 'status_changed', 'stage_changed'].includes(item.action);
        return <li key={item.id} className="relative pb-4 pl-6 last:pb-0">
          <span aria-hidden="true" className="absolute bottom-0 left-[5px] top-2 w-px bg-slate-200" />
          <span aria-hidden="true" className={`absolute left-0 top-[5px] h-[11px] w-[11px] -skew-x-[24deg] rounded-[1px] ${step ? 'bg-primary' : 'bg-slate-400'}`} />
          <p className={`text-sm leading-5 text-slate-900 ${step ? 'font-semibold' : ''}`}>{describe(item)}</p>
          <p className="text-[13px] leading-5 text-slate-600">{moment(item.createdAt)}, por {item.userName}</p>
          {stay && <p data-stay className="mt-3 text-[13px] leading-5 text-slate-600">{stayed(stay)}</p>}
        </li>;
      })}</ol>
    </ListState>
  </Section>;
}

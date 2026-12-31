import { today } from '../../hooks/useContract';
import { DateField } from '../agenda/DateTimeFields';
import { PROPERTY_CITY_PRIORITY } from '../properties/propertyConstants';
import { formLabelClass, optionClass } from '../ui/styles';
import { Problem, SuggestField } from './fields';
import { linkClass, useProblem } from './formState';

const Choice = ({ pressed, title, note, onClick }) => <button type="button" aria-pressed={pressed} onClick={onClick} className={`px-3.5 py-2.5 ${optionClass(pressed)}`}>
  <span className={`block text-sm font-semibold ${pressed ? 'text-primary' : 'text-slate-900'}`}>{title}</span>
  <span className="block text-[13px] leading-5 text-slate-600">{note}</span>
</button>;

/** Cidade, data e onde o contrato fica guardado. `canRegister`: pode cadastrar o comprador como cliente ao gerar. */
export default function ClosingFields({ contrato, onChange, client, linked, canRegister, register, onRegister }) {
  const problem = useProblem('contrato.data');
  const now = today();
  return <div className="space-y-6">
    <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
      <SuggestField field="contrato.cidade" label="Cidade" value={contrato.cidade} onChange={cidade => onChange({ cidade })} options={PROPERTY_CITY_PRIORITY} maxLength={100} />
      <div data-field="contrato.data" className="min-w-0">
        <span className={formLabelClass}>Data do contrato</span>
        <DateField label="Data do contrato" value={contrato.data || now} onChange={data => onChange({ data })} />
        <Problem id="contrato-data-problem" problem={problem} />
        {contrato.data !== now && <button type="button" onClick={() => onChange({ data: now })} className={`mt-1.5 ${linkClass}`}>Usar a data de hoje</button>}
      </div>
    </div>
    <div>
      <h3 className={formLabelClass}>Onde o contrato fica guardado</h3>
      {linked ? <p className="text-sm leading-6 text-slate-800">No histórico de <strong className="font-semibold">{client?.nome || 'um cliente'}</strong>, na ficha do cliente.</p>
        : canRegister ? <div className="grid gap-2 sm:grid-cols-2">
          <Choice pressed={!register} title="Contrato avulso" note="Fica só em Gerados." onClick={() => onRegister(false)} />
          <Choice pressed={register} title="Cadastrar o comprador" note="Cria a ficha dele em Clientes." onClick={() => onRegister(true)} />
        </div>
          : <p className="text-sm leading-6 text-slate-800">Em Gerados, junto dos seus outros contratos.</p>}
    </div>
  </div>;
}

import { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { propertyOption } from '../../utils/clientProperty';
import FancySelect from '../FancySelect';
import { formLabelClass } from '../ui/styles';

const byName = new Intl.Collator('pt-BR');

/** De onde o contrato pode vir pronto: um cliente e um imóvel do mapa. `clients` null: ainda carregando. */
export default function Sources({ contract, clientAccess }) {
  const { clients, properties, failed, filling, clientId, data } = contract;
  const clientOptions = useMemo(() => [
    { value: '', label: 'Nenhum cliente', muted: true },
    ...[...(clients || [])].sort((a, b) => byName.compare(a.nome || '', b.nome || '')).map(client => ({ value: String(client.id), label: client.nome || 'Cliente sem nome', hint: client.imovel, searchText: `${client.cpf || ''} ${client.imovel || ''}` })),
  ], [clients]);
  const propertyOptions = useMemo(() => [{ value: '', label: 'Nenhum imóvel', muted: true }, ...(properties || []).map(propertyOption)], [properties]);
  const pickClient = value => { if (value !== String(clientId || '')) contract.chooseClient(clients.find(client => String(client.id) === value) || null); };
  const pickProperty = value => { if (value !== String(data.imovel.propertyId || '')) contract.chooseProperty(properties.find(property => String(property.id) === value) || null); };
  return <div>
    <h2 className="deed-part">Preencher a partir de</h2>
    <div className={`grid gap-4 ${clientAccess ? 'sm:grid-cols-2' : ''}`}>
      {clientAccess && <div className="min-w-0">
        <span className={formLabelClass}>Cliente</span>
        <FancySelect floating searchable ariaLabel="Cliente" options={clientOptions} value={String(clientId || '')} onChange={pickClient} disabled={!clients || filling} placeholder={failed.clients ? 'Lista indisponível' : 'Carregando…'} searchPlaceholder="Nome, CPF ou imóvel" />
      </div>}
      <div className="min-w-0">
        <span className={formLabelClass}>Imóvel do mapa</span>
        <FancySelect floating searchable ariaLabel="Imóvel do mapa" options={propertyOptions} value={String(data.imovel.propertyId || '')} onChange={pickProperty} disabled={!properties || failed.properties} placeholder={failed.properties ? 'Lista indisponível' : 'Carregando…'} searchPlaceholder="Código, bairro, condomínio ou proprietário" />
      </div>
    </div>
    <p role="status" className="mt-2.5 text-[13px] leading-5 text-slate-600">
      {filling ? <span className="inline-flex items-center gap-1.5"><Loader2 size={14} aria-hidden="true" className="animate-spin" />Buscando o que já se sabe deste cliente…</span>
        : failed.clients || failed.properties ? 'Não foi possível carregar uma das listas. Dá para preencher à mão.'
          : contract.draftFailed ? 'Este navegador não deixou guardar o rascunho: gere o contrato antes de sair.'
            : 'Ou preencha à mão. O rascunho fica guardado neste navegador.'}
    </p>
  </div>;
}

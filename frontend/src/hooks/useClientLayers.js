import useLayers from './useLayers';

const number = value => Number(value) || null;

/** As camadas da página Clientes. No endereço: `client` (a ficha), `new=1` e `edit` (o cadastro). */
export default function useClientLayers() {
  const layers = useLayers();
  const { params, state, push, replace, back, has } = layers;
  return {
    ...layers, lead: state.lead, part: state.part || 'record', field: state.field || '',
    clientId: number(params.get('client')), editId: number(params.get('edit')), isNew: params.get('new') === '1',
    // `field`: o campo que a ficha já abre para preencher.
    open: (id, field) => push({ client: id }, { part: undefined, field }),
    // Outro cliente na mesma ficha, ou outra parte dela: voltar continua fechando a ficha.
    show: id => replace({ client: id }, { field: undefined }),
    showPart: part => replace({}, { part, field: undefined }),
    closeClient: () => { if (has('client')) back({ client: null }); },
    create: () => push({ new: '1' }),
    edit: id => push({ edit: id }),
    closeForm: () => { if (has('new') || has('edit')) back({ new: null, edit: null }); },
    formToClient: id => replace({ new: null, edit: null, client: id }, { part: undefined, field: undefined, lead: undefined }),
    // O cliente pedido não existe mais: sai da ficha e do cadastro.
    drop: () => back({ client: null, edit: null }),
  };
}

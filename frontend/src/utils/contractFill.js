// Preencher o contrato a partir do que o sistema já sabe: cliente, imóvel do mapa e o último contrato da mesma pessoa.
import { paymentGap } from './contractForm.js';
import { formatCPF } from './cpf.js';

export const emptyPerson = () => ({ nome: '', cpf: '', rg: '', orgaoEmissor: 'SSP', ufRg: 'SP', estadoCivil: '', genero: 'M', endereco: '' });
export const emptyContract = today => ({
  vendedores: [emptyPerson()],
  compradores: [emptyPerson()],
  imovel: { categoria: '', matricula: '', cartorio: '', endereco: '', descricao: '' },
  valores: { valorImovel: 0, sinal: 0, fgts: 0, recursosProprios: 0, financiamento: 0, reservaDocumentacao: 0, banco: 'Caixa Econômica Federal', prazoDias: 120 },
  contrato: { cidade: 'Sumaré', data: today },
});

const digits = value => String(value || '').replace(/\D/g, '');
const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
/** A mesma pessoa: pelo CPF, quando os dois lados têm; senão, pelo nome. */
export function samePerson(a, b) {
  if (digits(a?.cpf) && digits(b?.cpf)) return digits(a.cpf) === digits(b.cpf);
  return Boolean(plain(a?.nome)) && plain(a?.nome) === plain(b?.nome);
}

/** Quem já foi digitado continua; de outra pessoa não sobra documento nenhum. */
const replacePerson = (current, person) => ({ ...(samePerson(current, person) || !(plain(current.nome) || digits(current.cpf)) ? current : emptyPerson()), ...person });
const DOCUMENTS = ['rg', 'estadoCivil', 'endereco'];
const withDocuments = (person, known) => (known && DOCUMENTS.every(key => !person[key]) ? { ...person, ...Object.fromEntries([...DOCUMENTS, 'orgaoEmissor', 'ufRg', 'genero'].map(key => [key, known[key] || person[key]])) } : person);

const CATEGORIES = [[/apartamento|kitnet|flat/i, 'apartamento'], [/terreno|lote/i, 'terreno'], [/casa|sobrado|ch[áa]cara/i, 'casa']];
const categoryOf = type => CATEGORIES.find(([pattern]) => pattern.test(type || ''))?.[1] || '';

/** O imóvel do mapa: endereço, tipo, proprietário e valor. Trocar de imóvel limpa os dados do cartório do anterior. */
export function fillFromProperty(data, property) {
  const before = data.imovel;
  const kept = before.propertyId && before.propertyId !== property.id ? { ...before, matricula: '', cartorio: '', descricao: '' } : before;
  return {
    ...data,
    imovel: { ...kept, propertyId: property.id, endereco: property.address || before.endereco, categoria: categoryOf(property.propertyType) || before.categoria },
    vendedores: property.ownerName ? [replacePerson(data.vendedores[0], { nome: property.ownerName }), ...data.vendedores.slice(1)] : data.vendedores,
    valores: property.price ? { ...data.valores, valorImovel: Number(property.price) } : data.valores,
  };
}

/**
 * O cliente como comprador, com o imóvel e os valores dele. `simulation`: a mais recente; `contract`: os dados do último
 * contrato, de onde vêm RG, estado civil e endereço da mesma pessoa.
 */
export function fillFromClient(data, { client, property, simulation, contract }) {
  let next = property ? fillFromProperty(data, property) : data;
  const buyer = { nome: client.nome || '', cpf: client.cpf ? formatCPF(client.cpf) : '' };
  const first = replacePerson(next.compradores[0], Object.fromEntries(Object.entries(buyer).filter(([, value]) => value)));
  next = { ...next, compradores: [withDocuments(first, contract?.compradores?.find(person => samePerson(person, first))), ...next.compradores.slice(1)] };
  next.imovel = { ...next.imovel, endereco: (!property?.address && client.imovel) || next.imovel.endereco, matricula: client.matricula || next.imovel.matricula };
  const valorImovel = Number(simulation?.propertyValue) || next.valores.valorImovel;
  const financiamento = Number(simulation?.financed) || Number(client.valorFinanciado) || next.valores.financiamento;
  next.valores = { ...next.valores, valorImovel, financiamento, ...(simulation ? { banco: simulation.bank === 'BRADESCO' ? 'Banco Bradesco' : 'Caixa Econômica Federal' } : {}) };
  // O que não é financiado sai do bolso, até alguém dizer o contrário.
  if (paymentGap(next.valores) > 0) next.valores = closeGap(next.valores, 'recursosProprios');
  next.contrato = { ...next.contrato, cidade: client.cidade || next.contrato.cidade };
  return next;
}

/** Põe (ou tira) a diferença em uma das fontes. Sem espaço para tirar, devolve null. */
export function closeGap(valores, key) {
  const value = Math.round((Number(valores[key] || 0) + paymentGap(valores)) * 100) / 100;
  return value < 0 ? null : { ...valores, [key]: value };
}

const MARITAL = ['solteiro', 'casado', 'divorciado', 'viúvo', 'separado judicialmente'];
const feminine = text => text.replace(/^(\p{L}+)o\b/u, '$1a');
export const maritalOptions = genero => [...MARITAL.map(text => (genero === 'F' ? feminine(text) : text)), 'em união estável'];
/** "casado" vira "casada" quando o tratamento muda; o que não é da lista fica como a pessoa escreveu. */
export function agreeMarital(text, genero) {
  const written = text.trim().replace(/\([ao]\)/, '');
  const known = MARITAL.find(item => [item, feminine(item)].some(option => plain(written).startsWith(plain(option))));
  return known ? `${genero === 'F' ? feminine(known) : known}${written.slice(known.length)}` : text;
}

export const hasContent = data => [...data.vendedores, ...data.compradores].some(person => person.nome || person.cpf || person.rg || person.endereco) || Boolean(data.imovel.endereco || data.imovel.matricula || data.imovel.descricao || data.valores.valorImovel);

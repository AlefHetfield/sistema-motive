// Como um registro da base de matrículas é escrito na tela e copiado.
import { clientName } from './clientName.js';
import { hasHouseNumber } from './matriculaPlan.js';
import { mapsUrl } from './agendaEvents.js';

const filled = value => { const text = value?.trim(); return text && text !== '0' ? text : ''; };
export const count = (value, one, many) => `${value.toLocaleString('pt-BR')} ${value === 1 ? one : many}`;
export const entries = value => count(value, 'registro', 'registros');
const listed = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

/** "226740" vira "226.740"; o que não é só número fica como está na base. */
export const registrationLabel = record => (!record.matriculaDisponivel ? 'Não informada' : /^[1-9]\d{3,}$/.test(record.matricula) ? Number(record.matricula).toLocaleString('pt-BR') : record.matricula);
const SHORT = { r: 'Rua', av: 'Avenida', trav: 'Travessa', jd: 'Jardim', pq: 'Parque', vl: 'Vila', res: 'Residencial' };
/** Nomes de rua e bairro: a base mistura maiúsculas, abreviações ("R. das Flores") e "Rua" repetido. */
export const title = name => clientName(name.trim().replace(/^([a-z]+)\.?(?= )/i, (start, word) => SHORT[word.toLowerCase()] || start)).replace(/^(\S+) \1(?= )/i, '$1');
export const titles = names => listed.format(names.map(title));
/** Um campo da busca como a pessoa deve ler: nomes no padrão, quadra e lote em maiúsculas. */
export const fieldText = (field, value) => (field === 'street' || field === 'neighborhood' ? title(value) : field === 'block' || field === 'lot' ? value.toUpperCase() : value);
export const streetLine = record => [title(filled(record.endereco)) || 'Rua não informada', hasHouseNumber(record) ? record.numero.trim() : 'sem número'].join(', ');
export const placeLine = record => [title(filled(record.bairro)), filled(record.cidade) && title(record.cidade)].filter(Boolean).join(', ') || 'Bairro não informado';
export const lotLine = record => [filled(record.quadra) && `Quadra ${record.quadra.trim()}`, filled(record.lote) && `${/^\d|^.{1,2}$/.test(record.lote.trim()) ? 'lote ' : ''}${record.lote.trim()}`].filter(Boolean).join(', ');

/** O registro para colar em uma mensagem: só o que a base tem. */
export const recordText = record => [
  ['Matrícula', record.matriculaDisponivel ? record.matricula : 'Não informada'],
  ['Endereço', [filled(record.endereco), hasHouseNumber(record) && record.numero.trim()].filter(Boolean).join(', ')],
  ['Bairro', title(filled(record.bairro))], ['Cidade', title(filled(record.cidade))], ['Quadra', filled(record.quadra)], ['Lote', filled(record.lote)], ['Indicador fiscal', filled(record.indicadorFiscal)],
].filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n');

/** Vários registros em colunas, para colar em uma planilha. */
export const recordsTable = records => [['Matrícula', 'Endereço', 'Número', 'Quadra', 'Lote', 'Bairro', 'Cidade', 'Indicador fiscal'],
  ...records.map(record => [record.matriculaDisponivel ? record.matricula : '', filled(record.endereco), hasHouseNumber(record) ? record.numero : '', filled(record.quadra), filled(record.lote), title(filled(record.bairro)), title(filled(record.cidade)), filled(record.indicadorFiscal)])]
  .map(row => row.map(value => value.replace(/\s+/g, ' ').trim()).join('\t')).join('\n');

export const mapLink = record => (filled(record.endereco) ? mapsUrl([filled(record.endereco), hasHouseNumber(record) && record.numero.trim(), filled(record.bairro), filled(record.cidade), 'SP'].filter(Boolean).join(', ')) : '');

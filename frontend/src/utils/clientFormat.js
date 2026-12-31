// Dinheiro, datas e nomes como aparecem na página Clientes.
const wholeReais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Sem centavos, para as listas. */
export const shortMoney = value => wholeReais.format(Number(value) || 0);
export const money = value => reais.format(Number(value) || 0);
/** Vazio quando não há valor. */
export const moneyOrBlank = value => (Number(value) ? money(value) : '');
export const moment = value => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
export const clientsText = count => plural(count, 'cliente', 'clientes');
export const PAYMENTS = { remuneracaoPaga: 'Remuneração', comissaoPaga: 'Comissão' };

/**
 * O que guardar quando o preço de um imóvel muda, para mostrar a quem procura que ele baixou. Queda de mais da metade é um
 * número corrigido, não desconto. `price` undefined: o preço não veio nesta gravação.
 */
export function priceDrop(before, price, now = new Date()) {
  const [old, next] = [Number(before) || 0, Number(price) || 0];
  if (price === undefined || next === old) return {};
  return next < old && next >= old / 2 ? { previousPrice: old, priceDroppedAt: now } : { previousPrice: null, priceDroppedAt: null };
}

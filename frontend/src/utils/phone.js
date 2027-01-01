// Telefone na tela e no WhatsApp. No banco ficam só os números, com DDD (phoneDigits).
import { phoneDigits } from './leadOptions.js';

export function formatPhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits && `(${digits}`;
  const number = digits.slice(2), cut = digits.length === 11 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${number.length > cut ? `${number.slice(0, cut)}-${number.slice(cut)}` : number}`;
}

/** O número como vai sendo digitado ou colado: "+55 19…" perde o 55. */
export const typePhone = value => formatPhone(phoneDigits(value) || value);

/** A conversa com o número, já com o texto escrito. Sem número, o WhatsApp abre e a pessoa escolhe a conversa. */
export const whatsappUrl = (phone, text = '') => `https://wa.me/${phone ? `55${phone}` : ''}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

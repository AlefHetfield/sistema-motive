// Como o nome dos clientes é escrito: cada palavra com a primeira letra maiúscula, e "de", "da", "dos" e "e" em minúsculas.
// Usado também pela API (Dockerfile).
const PARTICLES = ['de', 'da', 'do', 'das', 'dos'];
const NUMERALS = ['ii', 'iii', 'iv'];
const WORDS = /[\p{L}\p{M}]+/gu;
const HAS_LETTER = /\p{L}/u;

const lower = text => text.toLocaleLowerCase('pt-BR');
const upper = text => text.toLocaleUpperCase('pt-BR');
const plain = value => String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const oneCase = text => lower(text) !== upper(text) && (text === upper(text) || text === lower(text));

// Uma palavra sozinha no meio do nome: "MARIA E SILVA" tem o "e", mas "MARIA E. SILVA" e "D'ÁVILA" não.
const inTheMiddle = (text, start, end) => /\s/.test(text[start - 1] || '') && /\s/.test(text[end] || '') && HAS_LETTER.test(text.slice(0, start)) && HAS_LETTER.test(text.slice(end));

const capitalize = text => text.replace(WORDS, (word, start) => {
  const small = lower(word);
  if ((small === 'e' || PARTICLES.includes(small)) && inTheMiddle(text, start, start + word.length)) return small;
  if (NUMERALS.includes(small) && HAS_LETTER.test(text.slice(0, start))) return upper(word);
  return upper(small[0]) + small.slice(1);
});
const fixParticles = text => text.replace(WORDS, (word, start) => (PARTICLES.includes(lower(word)) && inTheMiddle(text, start, start + word.length) ? lower(word) : word));

/**
 * O nome no padrão. Só muda as letras de quem está todo em maiúsculas ou todo em minúsculas: "McDonald" fica como alguém
 * escreveu. O que está entre parênteses é visto à parte.
 */
export function clientName(value) {
  const name = plain(value);
  if (oneCase(name)) return capitalize(name);
  const parts = name.split(/(\([^)]*\)?)/);
  const outside = parts.filter((_, index) => index % 2 === 0).join(' ');
  return parts.map((part, index) => (index % 2 ? part : oneCase(outside) ? capitalize(part) : fixParticles(part))).join('');
}

/** Os clientes com o nome fora do padrão: como está (`from`) e como fica (`to`). */
export const nameFixes = clients => clients
  .filter(client => client.nome && clientName(client.nome) !== plain(client.nome))
  .map(client => ({ id: client.id, from: client.nome, to: clientName(client.nome) }))
  .sort((a, b) => a.to.localeCompare(b.to, 'pt-BR'));

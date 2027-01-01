// Como o nome dos clientes é escrito: cada palavra com a primeira letra maiúscula, e "de", "da", "dos" e "e" em minúsculas.
// Usado também pela API (Dockerfile).
const PARTICLES = ['e', 'de', 'da', 'do', 'das', 'dos'];
const NUMERALS = ['ii', 'iii', 'iv'];
const WORDS = /[\p{L}\p{M}]+/gu;
const HAS_LETTER = /\p{L}/u;
// "Ana" já está certa, e "McDonald" fica como alguém escreveu.
export const CHOSEN = /^\p{Lu}\p{M}*\p{Ll}/u;

export const lower = text => text.toLocaleLowerCase('pt-BR');
export const upper = text => text.toLocaleUpperCase('pt-BR');

// Uma palavra sozinha no meio do nome: "MARIA E SILVA" tem o "e", mas "MARIA E. SILVA" e "D'ÁVILA" não.
export const inTheMiddle = (text, start, end) => /\s/.test(text[start - 1] || '') && /\s/.test(text[end] || '') && HAS_LETTER.test(text.slice(0, start)) && HAS_LETTER.test(text.slice(end));

/** O nome no padrão. Cada palavra é vista sozinha: "ana EXEMPLO de Souza" vira "Ana Exemplo de Souza". */
export function clientName(value) {
  const name = String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  return name.replace(WORDS, (word, start) => {
    const small = lower(word);
    if (PARTICLES.includes(small) && inTheMiddle(name, start, start + word.length)) return small;
    if (NUMERALS.includes(small) && HAS_LETTER.test(name.slice(0, start))) return upper(word);
    return CHOSEN.test(word) ? word : upper(small[0]) + small.slice(1);
  });
}

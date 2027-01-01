// Como o imóvel dos clientes é escrito: a primeira letra de cada palavra maiúscula, sem mexer em códigos e siglas.
// Usado também pela API (Dockerfile).
import { CHOSEN, inTheMiddle, lower, upper } from './clientName.js';

const TOKENS = /[\p{L}\p{M}\p{N}]+/gu;
const LINKING = ['a', 'o', 'as', 'os', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas', 'ao', 'aos', 'à', 'às', 'com', 'sem', 'para', 'por', 'não'];
const CAPITALS = ['cdhu', 'cohab', 'mrv', 'mcmv', 'sbpe', 'fgts', 'bnh', 'ii', 'iii', 'iv', 'vi', 'vii', 'viii', 'ix', 'xi', 'xii', 'xv', 'xx', 'xxiii'];
// Abreviações, que sem esta lista pareceriam siglas: "JD EXEMPLO" é "Jd Exemplo", e "HM EXEMPLO" continua "HM Exemplo".
const SHORTENED = ['jd', 'jds', 'pq', 'vl', 'cj', 'qd', 'qdr', 'lt', 'bl', 'pç', 'dr', 'sr', 'st', 'tr', 'ch'];
const VOWEL = /[aeiouáàâãéêíóôõúü]/iu;
// Depois destas palavras, uma letra sozinha é o nome: "Bloco E Apto 12".
const LETTERED = /(?:^|[^\p{L}])(?:bloco|bl|torre|tr|quadra|qd|lote|lt|setor|ala|rua|avenida|av)[\s.:]+$/iu;
const STATES = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
// "CA9001", "CA-902" e "CA9003-EXT", no começo.
const CODE = /^[a-z]{2}-?\d{3,}(?:-[a-z]{2,5})?(?![\p{L}\d])/iu;
// Descrições e links não são nomes.
const LONGEST_NAME = 120;
const isText = value => value.length > LONGEST_NAME || /\n|:\/\/|www\./i.test(value);

// "ApÊ": a maiúscula com acento no meio da palavra é o Shift que ficou apertado. "McDonald" não tem acento.
const withoutSlips = word => word.replace(/(?<=\p{Ll})\p{Lu}/gu, letter => (letter.normalize('NFD') === letter ? letter : lower(letter)));

const isState = (text, word, before, end) => STATES.includes(upper(word)) && (before.endsWith('/') || (end === text.length && /[-–,]\s*$/.test(before)));

function oneLetter(text, word, start, end) {
  const small = lower(word), before = text.slice(0, start);
  if (text[end] === '/' || before.endsWith('/')) return word;
  if (small === 'n' && text[end] === '°') return small;
  if (/\p{L}['’]$/u.test(before)) return small;
  return LINKING.includes(small) && !LETTERED.test(before) && inTheMiddle(text, start, end) ? small : upper(word);
}

/** O imóvel no padrão: "CONDOMÍNIO DAS ACÁCIAS - APTO 12" vira "Condomínio das Acácias - Apto 12". */
export function propertyName(value) {
  const written = String(value ?? '').normalize('NFC');
  if (isText(written.trim())) return written;
  const text = written.replace(/\s+/g, ' ').trim();
  const code = text.match(CODE)?.[0] || '';
  return upper(code) + text.replace(TOKENS, (word, start) => {
    const end = start + word.length, small = lower(word), before = text.slice(0, start);
    if (start < code.length) return word;
    if (/\p{N}/u.test(word)) return /^\d*m[²2]$/i.test(word) ? small : word;
    if (small === 'nº' || (LINKING.includes(small) && small.length > 1 && inTheMiddle(text, start, end))) return small;
    if (CAPITALS.includes(small) || isState(text, word, before, end)) return upper(word);
    if (small.length === 1) return oneLetter(text, word, start, end);
    if (CHOSEN.test(word)) return withoutSlips(word);
    if (word === upper(word) && !VOWEL.test(word) && !SHORTENED.includes(small)) return word;
    return upper(small[0]) + small.slice(1);
  }).slice(code.length);
}

// A mesa do Editor de PDF: os arquivos que vão sair e as folhas de cada um, sem tela e sem navegador.
// Arquivo: { id, name, pages }; `name` vazio é o nome automático. Folha: { id, source, number, turn }, com `turn` em quartos de volta.

const POINTS_PER_PIXEL = 0.75;
const MARGIN = 24;
export const A4 = { width: 595.28, height: 841.89 };
export const SIZE_LIMITS = [0, 10, 5, 2, 1].map(mb => ({ value: mb * 1024 * 1024, label: mb ? `Até ${mb} MB` : 'Sem limite' }));

let count = 0;
const nextId = kind => { count += 1; return `${kind}${count}`; };
const newFile = pages => ({ id: nextId('file'), name: '', pages });
const filled = files => files.filter(file => file.pages.length);

export const sheetsOf = source => source.sizes.map((_, index) => ({ id: nextId('page'), source: source.id, number: index + 1, turn: 0 }));
export const allPages = files => files.flatMap(file => file.pages);

/** As folhas novas entram no fim de `fileId` ou, sem ele, do último arquivo. */
export function addPages(files, pages, fileId) {
  if (!pages.length) return files;
  const target = files.find(file => file.id === fileId) || files.at(-1);
  return target ? files.map(file => (file === target ? { ...file, pages: [...file.pages, ...pages] } : file)) : [newFile(pages)];
}

/** Leva as folhas para antes de `before` ou para o fim de `fileId`. Sem nenhum dos dois, elas viram um arquivo novo. */
export function movePages(files, ids, { before = null, fileId = null } = {}) {
  const wanted = new Set(ids);
  const moving = allPages(files).filter(page => wanted.has(page.id));
  if (!moving.length) return files;
  // A folha de destino pode estar entre as que se movem: vale a próxima que fica.
  const home = files.find(file => file.pages.some(page => page.id === before));
  const anchor = home?.pages.slice(home.pages.findIndex(page => page.id === before)).find(page => !wanted.has(page.id))?.id;
  const target = home?.id || fileId;
  const next = files.map(file => {
    const kept = file.pages.filter(page => !wanted.has(page.id));
    if (file.id !== target) return kept.length === file.pages.length ? file : { ...file, pages: kept };
    const at = anchor ? kept.findIndex(page => page.id === anchor) : kept.length;
    return { ...file, pages: [...kept.slice(0, at), ...moving, ...kept.slice(at)] };
  });
  if (!target) next.push(newFile(moving));
  const result = filled(next);
  const shape = list => list.map(file => file.pages.map(page => page.id).join()).join('|');
  return shape(result) === shape(files) ? files : result;
}

/** Corta antes da folha: dela em diante, é outro arquivo. */
export function cutBefore(files, pageId) {
  return files.flatMap(file => {
    const at = file.pages.findIndex(page => page.id === pageId);
    return at > 0 ? [{ ...file, pages: file.pages.slice(0, at) }, newFile(file.pages.slice(at))] : [file];
  });
}
/** Junta com o arquivo de cima, que fica com o nome. */
export function joinUp(files, fileId) {
  const at = files.findIndex(file => file.id === fileId);
  if (at < 1) return files;
  const above = { ...files[at - 1], pages: [...files[at - 1].pages, ...files[at].pages] };
  return [...files.slice(0, at - 1), above, ...files.slice(at + 1)];
}
export const joinAll = files => (files.length > 1 ? [{ ...files[0], pages: allPages(files) }] : files);
/** Um arquivo para cada documento que entrou, na ordem em que aparecem. */
export function splitBySource(files) {
  const groups = new Map();
  allPages(files).forEach(page => groups.set(page.source, [...(groups.get(page.source) || []), page]));
  return groups.size > 1 ? [...groups.values()].map(newFile) : files;
}

export function removePages(files, ids) {
  const wanted = new Set(ids);
  return filled(files.map(file => ({ ...file, pages: file.pages.filter(page => !wanted.has(page.id)) })));
}
export function turnPages(files, ids, quarters) {
  const wanted = new Set(ids);
  // `turn` não volta a zero sozinho: a folha gira sempre para o lado pedido, sem dar a volta inteira na tela.
  return files.map(file => ({ ...file, pages: file.pages.map(page => (wanted.has(page.id) ? { ...page, turn: page.turn + quarters } : page)) }));
}
export const renameFile = (files, fileId, name) => files.map(file => (file.id === fileId ? { ...file, name } : file));
export const quarterTurns = turn => ((turn % 4) + 4) % 4;

/** O nome de cada arquivo: o que a pessoa escreveu, o do documento de onde veio ou "Documentos". Os automáticos não se repetem. */
export function fileNames(files, sources) {
  const used = new Set(files.map(file => file.name.trim().toLocaleLowerCase('pt-BR')).filter(Boolean));
  return files.map(file => {
    if (file.name.trim()) return file.name.trim();
    const origins = new Set(file.pages.map(page => page.source));
    const base = (origins.size === 1 && baseName(sources[file.pages[0].source]?.name)) || 'Documentos';
    let name = base;
    for (let number = 2; used.has(name.toLocaleLowerCase('pt-BR')); number += 1) name = `${base} ${number}`;
    used.add(name.toLocaleLowerCase('pt-BR'));
    return name;
  });
}
export const baseName = name => String(name || '').replace(/\.[a-z0-9]{2,5}$/i, '').trim();
/** Nome aceito em Windows, Mac e celular. */
export const pdfFileName = name => `${[...String(name || '')].map(character => (character < ' ' || '\\/:*?"<>|'.includes(character) ? ' ' : character)).join('').replace(/\s+/g, ' ').trim().replace(/^\.+|\.pdf$/gi, '').slice(0, 90).trim() || 'Documentos'}.pdf`;

/** O peso aproximado, antes de gerar: cada folha leva a parte dela do documento de onde veio. */
export const roughSize = (pages, sources) => pages.reduce((sum, page) => { const source = sources[page.source]; return sum + (source ? source.size / source.sizes.length : 0); }, 0);
const megabytes = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const formatSize = bytes => (bytes < 1000 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${megabytes.format(bytes / 1024 / 1024)} MB`);

/** A folha A4 de uma foto e o lugar dela na folha, em pontos. Foto pequena não é esticada. */
export function placeImage(width, height) {
  const sheet = width > height ? { width: A4.height, height: A4.width } : A4;
  const scale = Math.min((sheet.width - MARGIN * 2) / width, (sheet.height - MARGIN * 2) / height, POINTS_PER_PIXEL);
  const box = { width: width * scale, height: height * scale };
  return { sheet, box: { ...box, x: (sheet.width - box.width) / 2, y: (sheet.height - box.height) / 2 } };
}
/** O tamanho da folha como ela aparece, já girada. */
export function sheetSize(page, source) {
  const { width, height } = source.sizes[page.number - 1];
  return quarterTurns(page.turn) % 2 ? { width: height, height: width } : { width, height };
}

/** Onde a folha arrastada entra, pelo meio dela em relação à folha de baixo do cursor. `over`: { type, pageId, fileId, rect }. */
export function dropTarget(files, over, centerX) {
  if (!over || over.type === 'new') return over ? {} : null;
  if (over.type === 'end') return { fileId: over.fileId };
  const file = files.find(item => item.pages.some(page => page.id === over.pageId));
  if (!file) return null;
  if (centerX < over.rect.left + over.rect.width / 2) return { before: over.pageId };
  const next = file.pages[file.pages.findIndex(page => page.id === over.pageId) + 1];
  return next ? { before: next.id } : { fileId: file.id };
}

/** Dois arquivos com o mesmo nome não cabem no mesmo .zip: o segundo vira "Nome (2).pdf". */
export function uniqueNames(names) {
  const used = new Set();
  return names.map(name => {
    let unique = name;
    for (let number = 2; used.has(unique.toLocaleLowerCase('pt-BR')); number += 1) unique = name.replace(/\.pdf$/, ` (${number}).pdf`);
    used.add(unique.toLocaleLowerCase('pt-BR'));
    return unique;
  });
}

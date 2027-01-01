import { useState } from 'react';
import { buildPdf } from '../utils/pdfBuild';
import { pdfFileName, uniqueNames } from '../utils/pdfDesk';
import { pdfEngine } from '../utils/pdfEngine';
import { createZip, saveBlob } from '../utils/photoDownload';

const stamp = () => new Date().toLocaleDateString('sv-SE');

/** Um PDF sai como está; vários, em um .zip. */
export function savePdfs(results) {
  if (results.length === 1) { saveBlob(new Blob([results[0].bytes], { type: 'application/pdf' }), results[0].name); return results[0].name; }
  const name = `documentos-${stamp()}.zip`;
  saveBlob(createZip(results.map(({ name: entry, bytes }) => ({ name: entry, data: bytes }))), name);
  return name;
}

/** Gera os PDFs da mesa. `run([{ name, pages }])` devolve [{ name, bytes, asImage, reduced, fits }]. */
export default function usePdfExport(sources, limit) {
  const [progress, setProgress] = useState(null); // { done, total } em páginas
  const run = async list => {
    const total = list.reduce((sum, file) => sum + file.pages.length, 0);
    const names = uniqueNames(list.map(file => pdfFileName(file.name)));
    const results = [];
    setProgress({ done: 0, total });
    try {
      let before = 0;
      for (const [index, file] of list.entries()) {
        const start = before;
        const result = await buildPdf(file.pages, sources, { engine: pdfEngine, title: names[index].replace(/\.pdf$/, ''), limit, onProgress: done => setProgress({ done: start + done, total }) });
        results.push({ ...result, name: names[index] });
        before += file.pages.length;
      }
      return results;
    } finally { setProgress(null); }
  };
  return { progress, run };
}

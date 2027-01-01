import { useCallback, useEffect, useRef, useState } from 'react';
import { addPages, sheetsOf } from '../utils/pdfDesk';
import { pdfEngine } from '../utils/pdfEngine';
import { releaseImages } from '../utils/pdfImages';
import { openSource } from '../utils/pdfSource';
import useUndoable from './useUndoable';

// A mesa fica na memória da aba enquanto a pessoa passeia pelo sistema. Nada vai para o servidor nem para o disco, e
// outra pessoa que entre no mesmo computador encontra a mesa vazia.
const kept = { user: null, files: [], sources: {} };
function clearKept(user) {
  Object.values(kept.sources).forEach(source => { releaseImages(source.id); source.close(); });
  Object.assign(kept, { user, files: [], sources: {} });
}
function deskOf(user) {
  if (kept.user !== user) clearKept(user);
  return { files: kept.files, sources: kept.sources };
}

/**
 * Os arquivos da mesa (com desfazer) e os documentos abertos. `add(files, fileId)` abre um por vez e devolve
 * { opened, failures }; PDF com senha vira uma pergunta em `question`, respondida com `question.answer(senha ou null)`.
 */
export default function usePdfDesk(userId) {
  const [start] = useState(() => deskOf(userId));
  const { value: files, change, undo, redo, canUndo, canRedo } = useUndoable(start.files);
  const [sources, setSources] = useState(start.sources);
  const [reading, setReading] = useState(null);
  const [question, setQuestion] = useState(null);
  const line = useRef(Promise.resolve());
  const alive = useRef(true);

  useEffect(() => { kept.files = files; kept.sources = sources; }, [files, sources]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; if (!kept.files.length) clearKept(kept.user); };
  }, []);

  const askPassword = useCallback(asked => new Promise(resolve => {
    setQuestion({ ...asked, answer: password => { setQuestion(null); resolve(password); } });
  }), []);
  const add = useCallback((list, fileId) => {
    const incoming = [...list];
    const read = async () => {
      const opened = [], failures = [];
      for (const [index, file] of incoming.entries()) {
        if (!alive.current) break;
        setReading({ name: file.name, number: index + 1, total: incoming.length });
        try {
          const source = await openSource(file, { engine: pdfEngine, askPassword });
          if (source) opened.push(source);
        } catch (error) { failures.push({ name: file.name, message: error.friendly ? error.message : 'Não foi possível abrir o arquivo. Tente de novo.' }); }
      }
      setReading(null);
      if (!alive.current) { opened.forEach(source => source.close()); return { opened: [], failures: [] }; }
      if (opened.length) {
        const pages = opened.flatMap(sheetsOf);
        setSources(current => ({ ...current, ...Object.fromEntries(opened.map(source => [source.id, source])) }));
        change(current => addPages(current, pages, fileId));
      }
      return { opened, failures };
    };
    // Quem chega enquanto outros abrem espera a vez.
    const turn = line.current.then(read);
    line.current = turn.catch(() => {});
    return turn;
  }, [askPassword, change]);

  return { files, sources, change, undo, redo, canUndo, canRedo, add, reading, question };
}

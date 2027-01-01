import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { Download, Link2, Plus, ShieldAlert } from 'lucide-react';
import { formatSize, roughSize } from '../../utils/pdfDesk';
import { linkButton, quietButton } from './classes';
import Sheet from './Sheet';

// O nome só vale ao terminar de escrever: apagar tudo volta para o automático.
function FileName({ name, onRename }) {
  const [draft, setDraft] = useState(null);
  const text = draft ?? name;
  const finish = () => { if (draft !== null && draft.trim() !== name) onRename(draft.trim()); setDraft(null); };
  return <span className="flex min-w-0 items-baseline">
    <span className="pdf-name font-wide text-xl font-semibold text-slate-900"><span aria-hidden="true">{text || ' '}</span><input type="text" size={1} aria-label="Nome do arquivo" title="Mudar o nome" value={text} maxLength={90} autoComplete="off" spellCheck="false" onFocus={event => event.target.select()} onChange={event => setDraft(event.target.value)} onBlur={finish}
      onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); else if (event.key === 'Escape') { event.stopPropagation(); setDraft(null); } }} className="min-h-11 lg:min-h-10" /></span>
    <span aria-hidden="true" className="text-sm text-slate-600">.pdf</span>
  </span>;
}

function notesOf(pages, sources) {
  const origins = [...new Set(pages.map(page => page.source))].map(id => sources[id]);
  return [
    ...origins.filter(source => source.signed).map(source => `${source.name} tem assinatura digital. A cópia não vale como original assinado: mande também o arquivo que você recebeu.`),
    ...origins.filter(source => source.locked).map(source => `${source.name} tinha senha. As páginas saem como imagem e sem senha.`),
  ];
}

function More({ fileId, onAdd }) {
  const { setNodeRef, isOver } = useDroppable({ id: `end:${fileId}`, data: { type: 'end', fileId } });
  return <li className="pdf-sheet"><button ref={setNodeRef} type="button" data-over={isOver || undefined} onClick={onAdd} className="pdf-space pdf-more !place-items-center text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><span className="flex flex-col items-center gap-1.5"><Plus size={20} aria-hidden="true" />Adicionar aqui</span></button></li>;
}

/** Um arquivo que vai sair: o nome, as folhas e, quando há outro em cima, o corte que dá para desfazer. */
export default function PdfFile({ file, name, first, alone, sources, picked, drop, busy, actions }) {
  return <section aria-label={`${name}.pdf`} data-file={file.id}>
    {!first && <div className="pdf-joint mb-5 mt-8"><button type="button" onClick={() => actions.join(file.id)} className={linkButton}><Link2 size={16} aria-hidden="true" />Juntar com o de cima</button></div>}
    <header className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-0.5">
      <FileName name={name} onRename={value => actions.rename(file.id, value)} />
      <p className="text-sm tabular-nums text-slate-600">{file.pages.length} {file.pages.length === 1 ? 'página' : 'páginas'}, cerca de {formatSize(roughSize(file.pages, sources))}</p>
      {!alone && <button type="button" disabled={busy} onClick={() => actions.download(file.id)} className={`${quietButton} max-lg:-ml-2.5 lg:-mr-2.5 lg:ml-auto`}><Download size={16} aria-hidden="true" />Baixar só este</button>}
    </header>
    {notesOf(file.pages, sources).map(note => <p key={note} className="mb-3 flex max-w-[70ch] items-start gap-2 text-[13px] leading-5 text-amber-800"><ShieldAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />{note}</p>)}
    <ol className="pdf-sheets">
      {file.pages.map((page, index) => <Sheet key={page.id} page={page} number={index + 1} source={sources[page.source]} fileName={name} picked={picked.has(page.id)} picking={picked.size > 0} drop={drop?.[page.id]} actions={actions} />)}
      <More fileId={file.id} onAdd={() => actions.add(file.id)} />
    </ol>
  </section>;
}

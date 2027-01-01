import { FilePlus2, Scissors } from 'lucide-react';
import Button from '../ui/Button';

/** A mesa antes dos documentos. */
export default function EmptyDesk({ reading, onAdd }) {
  return <div className="grid items-center gap-x-16 gap-y-10 py-6 lg:min-h-[60vh] lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
    <div className="max-lg:order-2">
      <h2 className="font-wide text-2xl font-semibold leading-8 text-slate-900 lg:text-[28px] lg:leading-9"><span className="max-lg:hidden">Solte aqui os</span><span className="lg:hidden">Junte aqui os</span> documentos do cliente</h2>
      <p className="mt-3 max-w-[46ch] text-base leading-7 text-slate-700">Fotos de documentos e PDFs viram um arquivo só, com as páginas em pé e na ordem que você quiser. Corte entre duas páginas para sair em arquivos separados.</p>
      <Button size="lg" className="mt-6 max-sm:w-full" loading={Boolean(reading)} loadingLabel="Abrindo…" onClick={onAdd}><FilePlus2 size={18} aria-hidden="true" />Escolher arquivos</Button>
      <p className="mt-4 max-w-[46ch] text-[13px] leading-5 text-slate-600">PDF, JPG, PNG ou WebP. <span className="max-lg:hidden">Dá para colar com Ctrl+V. </span>Tudo é feito neste aparelho: os documentos não são enviados.</p>
    </div>
    <div className="pdf-sample max-w-[48rem] max-lg:px-2" aria-hidden="true"><i data-kind="photo" /><i /><i data-kind="table" /><b><span><Scissors size={18} /></span></b><i data-kind="table" /></div>
  </div>;
}

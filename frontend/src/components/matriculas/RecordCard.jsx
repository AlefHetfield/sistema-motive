import { ChevronLeft, ChevronRight, ClipboardList, Link2, MapPin, X } from 'lucide-react';
import { lotsOf, sidesOf } from '../../utils/matriculaPlan';
import { lotLine, mapLink, recordText, registrationLabel, streetLine, title, titles } from '../../utils/matriculaText';
import { Fact } from '../clients/SheetParts';
import Button from '../ui/Button';
import { quietButton } from '../ui/styles';
import CopyAction from '../ui/CopyAction';

const step = 'flex min-h-11 min-w-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-marca-200 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:invisible';

/** A matrícula em destaque e o passeio pelos lotes vizinhos. */
export function RecordHeader({ choice, onStep, onClose }) {
  const { record, block, lot } = choice;
  const lots = block ? lotsOf(block.records) : [];
  const at = lots.findIndex(item => item.key === lot?.key);
  const [before, after] = [lots[at - 1], lots[at + 1]];
  return <header className="process-band shrink-0 px-5 pb-3 pt-3">
    <div className="flex min-h-9 items-center justify-between gap-2">
      <p id="matricula-title" className="text-sm text-marca-200">Matrícula<span className="sr-only"> {registrationLabel(record)}</span></p>
      {onClose && <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-marca-200 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><X size={20} aria-hidden="true" /></button>}
    </div>
    <p aria-live="polite" className={`font-wide font-semibold tabular-nums text-white [overflow-wrap:anywhere] ${record.matriculaDisponivel ? 'text-[40px] leading-[3rem]' : 'text-2xl leading-9'}`}>{registrationLabel(record)}</p>
    <p className="mt-0.5 text-sm leading-6 text-marca-200">{record.matriculaDisponivel ? lotLine(record) || streetLine(record) : 'A base tem este lote, mas não o número da matrícula.'}</p>
    {record.matriculaDisponivel && <CopyAction as={Button} variant="band" className="mt-3 h-11 w-full" text={record.matricula} done="Matrícula copiada" size={17}>Copiar matrícula</CopyAction>}
    {at >= 0 && lots.length > 1 && <nav aria-label="Lotes da quadra" className="-mx-2 mt-2 flex items-center justify-between gap-2">
      <button type="button" className={step} disabled={!before} onClick={() => onStep(block, before)} aria-label={`Lote anterior: ${before?.label}`}><ChevronLeft size={18} aria-hidden="true" className="shrink-0" /><span className="truncate">{before?.label}</span></button>
      <span className="text-[13px] text-marca-200">Lotes vizinhos</span>
      <button type="button" className={step} disabled={!after} onClick={() => onStep(block, after)} aria-label={`Próximo lote: ${after?.label}`}><span className="truncate">{after?.label}</span><ChevronRight size={18} aria-hidden="true" className="shrink-0" /></button>
    </nav>}
  </header>;
}

// Duas ruas no mesmo lado da quadra: em geral, o nome antigo e o atual.
function otherNames({ block, lot, record }) {
  if (!block || !lot) return [];
  const side = sidesOf(lotsOf(block.records)).find(item => item.lots.some(other => other.key === lot.key));
  return side && !side.areas ? side.names.filter(name => title(name) !== title(record.endereco)).slice(0, 2) : [];
}

/** O resto da ficha. `link`: o endereço da busca deste lote. */
export function RecordDetails({ choice, link, onRecord }) {
  const { record, lot } = choice;
  const others = lot ? lot.records.filter(item => item.id !== record.id) : [];
  const names = otherNames(choice);
  const map = mapLink(record);
  return <div className="px-5 py-4">
    {others.length > 0 && <div className="mb-4 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm leading-6 text-amber-900">
      <p>Este lote tem mais de uma matrícula na base. Confira qual é a do imóvel.</p>
      <ul>{others.map(item => <li key={item.id}><button type="button" onClick={() => onRecord(item)} className="min-h-9 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11"><span className="font-semibold underline underline-offset-2">{registrationLabel(item)}</span>, {streetLine(item)}</button></li>)}</ul>
    </div>}
    <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
      <div className="col-span-2"><Fact label="Endereço">{streetLine(record)}</Fact></div>
      <Fact label="Bairro">{title(record.bairro)}</Fact>
      <Fact label="Cidade">{record.cidade !== '0' && title(record.cidade)}</Fact>
      <Fact label="Quadra">{record.quadra}</Fact>
      <Fact label="Lote">{record.lote}</Fact>
      <Fact label="Imóvel">{record.imovel}</Fact>
      {record.indicadorFiscal && record.indicadorFiscal !== '0' && <div className="col-span-2"><Fact label="Indicador fiscal">{record.indicadorFiscal}<CopyAction text={record.indicadorFiscal} done="Indicador fiscal copiado" size={14} aria-label="Copiar indicador fiscal" title="Copiar" className="-my-2 ml-1 inline-flex h-8 w-8 items-center justify-center rounded-md align-middle text-slate-500 hover:bg-slate-100 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:h-11 max-lg:w-11" /></Fact></div>}
    </dl>
    {names.length > 0 && <p className="mt-4 text-[13px] leading-5 text-slate-600">No mesmo lado da quadra também aparece {titles(names)}. Costuma ser o nome antigo ou o atual da mesma rua.</p>}
    <div className="-mx-2.5 mt-3 flex flex-wrap">
      <CopyAction className={quietButton} text={recordText(record)} icon={ClipboardList} done="Dados copiados">Copiar dados</CopyAction>
      <CopyAction className={quietButton} text={link} icon={Link2} done="Link copiado" title="Abre para quem usa o sistema">Copiar link</CopyAction>
      {map && <a href={map} target="_blank" rel="noreferrer" className={quietButton}><MapPin size={16} aria-hidden="true" />Ver no mapa</a>}
    </div>
    <p className="mt-2 text-xs leading-5 text-slate-600">Linha {record.sourceRow.toLocaleString('pt-BR')} da planilha importada.</p>
  </div>;
}

import { formatarMoeda } from '../../utils/taxCalculations';
import { validCnpj } from '../../utils/cnpj';
import { MoneyField, TextField } from '../contracts/fields';
import { linkClass } from '../contracts/formState';
import { optionClass } from '../ui/styles';

const Part = ({ title, children }) => <section aria-label={title} className="receipt-part"><h2 className="deed-part">{title}</h2>{children}</section>;

// Buscar só é oferecido quando ainda pode ajudar: sem empresa ou com os campos dela abertos.
function CnpjNote({ lookup, offer, onFind }) {
  const { state, message } = lookup;
  if (state === 'loading') return <p role="status" className="mt-1.5 text-[13px] leading-5 text-slate-600">Buscando a empresa…</p>;
  if (state === 'failed') return <p role="alert" className="mt-1.5 text-[13px] leading-5 text-amber-700">{message} <button type="button" onClick={onFind} className={linkClass}>Tentar de novo</button></p>;
  return state === 'idle' && offer ? <button type="button" onClick={onFind} className={`mt-1.5 ${linkClass}`}>Buscar empresa</button> : null;
}

/** `open`: os campos da empresa à mostra. Fechados, fica só o resumo do que já se sabe. */
export function CompanyPart({ receipt, lookup, open, onOpen, onChange, onCnpj, onFind }) {
  const text = key => ({ field: key, value: receipt[key], onChange: value => onChange({ [key]: value }) });
  const known = receipt.empresa.trim();
  return <Part title="Empresa">
    <TextField field="cnpj" label="CNPJ" placeholder="00.000.000/0000-00" autoCapitalize="characters" spellCheck={false} value={receipt.cnpj} onChange={onCnpj} className="tabular-nums" note={<CnpjNote lookup={lookup} offer={validCnpj(receipt.cnpj) && (open || !known)} onFind={onFind} />} />
    {open ? <div className="mt-4 grid grid-cols-6 gap-x-3 gap-y-4">
      <TextField {...text('empresa')} label="Nome da empresa" maxLength={160} className="col-span-6" />
      <TextField {...text('endereco')} label="Endereço (opcional)" maxLength={160} className="col-span-6" />
      <TextField {...text('cidade')} label="Cidade / UF (opcional)" maxLength={80} className="col-span-6 sm:col-span-4" />
      <TextField {...text('cep')} label="CEP (opcional)" inputMode="numeric" maxLength={9} className="col-span-6 sm:col-span-2" />
    </div> : known ? <div data-field="empresa" className="mt-3 flex items-start justify-between gap-3">
      <p className="min-w-0 text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]"><strong className="font-semibold text-slate-900">{known}</strong>{[receipt.endereco, [receipt.cep, receipt.cidade].filter(Boolean).join(' ')].filter(Boolean).map(line => <span key={line} className="block">{line}</span>)}</p>
      <button type="button" aria-label="Corrigir dados da empresa" onClick={onOpen} className={`shrink-0 leading-6 ${linkClass}`}>Corrigir</button>
    </div> : lookup.state !== 'loading' && <button type="button" onClick={onOpen} className={`mt-2 ${linkClass}`}>Preencher à mão</button>}
  </Part>;
}

export function PartnerPart({ receipt, onChange }) {
  return <Part title="Quem recebe">
    <div className="grid gap-4">
      <TextField field="socio" label="Nome do sócio" maxLength={120} value={receipt.socio} onChange={socio => onChange({ socio })} />
      <TextField field="funcao" label="Função" maxLength={80} value={receipt.funcao} onChange={funcao => onChange({ funcao })} />
    </div>
  </Part>;
}

/** O bruto inteiro em uma barra: o que fica com o sócio e o que vai para INSS e IR. */
function Split({ amounts }) {
  const pieces = [
    { key: 'liquido', label: 'Líquido a receber', value: amounts.liquido },
    { key: 'inss', label: 'INSS', value: amounts.inss.valor },
    { key: 'ir', label: 'Imposto de renda', value: amounts.ir.valor },
  ];
  return <div className="mt-5">
    <div aria-hidden="true" className="pay-bar">{pieces.filter(piece => piece.value > 0).map(piece => <i key={piece.key} data-piece={piece.key} style={{ flexGrow: piece.value / amounts.bruto }} />)}</div>
    <dl className="mt-3 space-y-1.5 text-sm">{pieces.map(piece => <div key={piece.key} className="receipt-piece" data-main={piece.key === 'liquido' || undefined}>
      <i aria-hidden="true" data-piece={piece.key} className="pay-swatch" /><dt>{piece.label}</dt><dd>R$ {formatarMoeda(piece.value)}</dd>
    </div>)}</dl>
  </div>;
}

export function AmountPart({ receipt, amounts, onChange }) {
  const { salarioMinimo, tetoInss, tabelaAno } = amounts;
  const year = Number(receipt.mes.slice(0, 4));
  const quick = [['Salário mínimo', salarioMinimo], ['', 2000], ['', 5000], ['Teto do INSS', tetoInss]];
  return <Part title="Valor">
    <MoneyField field="bruto" label="Pró-labore bruto" value={receipt.bruto} onChange={bruto => onChange({ bruto })} className="receipt-gross" />
    <div role="group" aria-label="Valores prontos" className="mt-2.5 flex flex-wrap gap-2">
      {quick.map(([label, value]) => <button key={label || value} type="button" aria-pressed={receipt.bruto === value} onClick={() => onChange({ bruto: value })} className={`min-h-9 px-3 text-[13px] tabular-nums max-lg:min-h-11 ${optionClass(receipt.bruto === value)} ${receipt.bruto === value ? 'font-semibold text-primary' : 'text-slate-800'}`}>{label && `${label} `}{formatarMoeda(value)}</button>)}
    </div>
    {receipt.bruto > 0 && amounts.liquido > 0 && <Split amounts={amounts} />}
    {year > tabelaAno && <p className="mt-4 text-[13px] leading-5 text-slate-600">O salário mínimo já é o de {year}. O sistema ainda usa o teto do INSS e a tabela do IR de {tabelaAno}.</p>}
  </Part>;
}

import { useContext } from 'react';
import { PERSON_LABELS, PROPERTY_LABELS, dateLine, paymentLines, personTitle, reserveLine } from '../../utils/contractForm';
import { hasAmount, moneyToWords, personParts, propertyParts } from '../../utils/contractText';
import { ContractFormContext } from './formState';

const SHORT = { orgaoEmissor: 'órgão', ufRg: 'UF', matricula: 'matrícula', endereco: 'endereço', categoria: 'tipo' };

// O pedaço do texto que um campo escreve. Clicar nele leva ao campo.
function Slot({ field, text, label }) {
  const { problems, active } = useContext(ContractFormContext);
  const filled = String(text ?? '').trim();
  const state = !filled ? 'missing' : problems.has(field) ? 'wrong' : 'filled';
  return <span data-slot={field} data-state={state} data-active={active === field || undefined}>{filled || label}</span>;
}

const Line = ({ parts, prefix, labels = {} }) => parts.map((part, index) => (typeof part === 'string'
  ? part
  : <Slot key={index} field={`${prefix}${part.field}`} text={part.text} label={SHORT[part.field] || labels[part.field] || part.field} />));

const Heading = ({ children }) => <h3 className="deed-heading">{children}</h3>;

export const TitlePaper = () => <p className="deed-title">CONTRATO DE COMPROMISSO DE<br />COMPRA E VENDA DE IMÓVEL</p>;

export function PeoplePaper({ group, people }) {
  return <>
    <Heading>{group === 'vendedores' ? 'VENDEDOR(ES)' : 'COMPRADOR(ES)'}</Heading>
    <p>{people.map((person, index) => <span key={index}><Line parts={personParts(person, index === people.length - 1)} prefix={`${group}.${index}.`} labels={PERSON_LABELS} /></span>)}</p>
  </>;
}

export function PropertyPaper({ property }) {
  return <>
    <Heading>IMÓVEL DOS VENDEDORES</Heading>
    <p>Os Vendedores, são os legítimos proprietários do imóvel:</p>
    <p className="whitespace-pre-line"><Line parts={propertyParts(property)} prefix="imovel." labels={PROPERTY_LABELS} /></p>
  </>;
}

export function PaymentPaper({ valores, onOpenPages }) {
  const total = valores.valorImovel > 0;
  const lines = paymentLines(valores);
  return <>
    <Heading>VALOR E FORMA DE PAGAMENTO</Heading>
    <p>…pelo preço fixo, certo e ajustado no valor descrito abaixo:</p>
    <p><Slot field="valores.valorImovel" text={total ? `${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valores.valorImovel)} (${moneyToWords(valores.valorImovel)})` : ''} label="valor do imóvel" /></p>
    {total && !lines.length && <p><Slot field="valores.soma" text="" label="forma de pagamento" /></p>}
    {lines.map((line, index) => <p key={index}><Line parts={line} prefix="valores." labels={{ banco: 'banco', prazoDias: 'prazo' }} /></p>)}
    {hasAmount(valores.reservaDocumentacao) && <p><Line parts={reserveLine(valores)} prefix="valores." />…</p>}
    <div className="deed-fold">
      <span>As outras cláusulas são texto fixo do modelo.</span>
      <button type="button" onClick={onOpenPages}>Ver todas as páginas</button>
    </div>
  </>;
}

const Signature = ({ children }) => <div className="deed-signature">{children}</div>;

export function ClosingPaper({ data }) {
  const people = group => data[group].map((person, index) => <Signature key={`${group}${index}`}><Slot field={`${group}.${index}.nome`} text={person.nome.toUpperCase()} label={personTitle(group, index, data[group].length)} /></Signature>);
  return <>
    <p><Slot field={data.contrato.cidade.trim() ? 'contrato.data' : 'contrato.cidade'} text={dateLine(data.contrato)} label="cidade e data" /></p>
    <div className="deed-signatures">{people('vendedores')}{people('compradores')}<Signature>MOTIVE CONSULTORIA IMOBILIÁRIA</Signature></div>
  </>;
}

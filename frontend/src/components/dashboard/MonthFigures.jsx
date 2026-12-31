import { Link } from 'react-router-dom';
import { clientsLink } from '../../utils/clientLinks';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const monthFormat = style => {
  const format = new Intl.DateTimeFormat('pt-BR', { month: style, timeZone: 'UTC' });
  return month => format.format(new Date(`${month}-01T00:00:00Z`)).replace('.', '');
};
const monthName = monthFormat('long');
const monthShort = monthFormat('short');

// Um valor com link para a lista que o explica.
function Figure({ label, value, note, to, children }) {
  return <Link to={to} className="block rounded-lg px-3 py-2 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white compact:py-1.5">
    <span className="block text-[13px] leading-5 text-marca-200">{label}</span>
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="font-display block text-[1.375rem] font-semibold leading-8 tabular-nums text-white">{value}</span>
        {note && <span className="block text-xs text-marca-200">{note}</span>}
      </span>
      {children}
    </span>
  </Link>;
}

// As assinaturas dos últimos seis meses, com o mês atual em destaque.
function SignedMonths({ months }) {
  const highest = Math.max(1, ...months.map(item => item.count));
  return <span className="flex shrink-0 gap-1">
    <span className="sr-only">{months.map(item => `${monthName(item.month)}: ${item.count}`).join(', ')}</span>
    {months.map((item, index) => {
      const current = index === months.length - 1;
      return <span key={item.month} aria-hidden="true" title={`${monthName(item.month)}: ${item.count}`} className="flex w-5 flex-col items-center justify-end">
        <span className={`text-[11px] leading-4 tabular-nums ${current ? 'font-semibold text-white' : 'text-marca-200'}`}>{item.count}</span>
        <span className="w-3" style={{ height: Math.max(2, Math.round((item.count / highest) * 24)), background: current ? '#ffffff' : '#6aa4d6' }} />
        <span className={`mt-0.5 text-[11px] leading-4 ${current ? 'font-semibold text-white' : 'text-marca-200'}`}>{monthShort(item.month)}</span>
      </span>;
    })}
  </span>;
}

// Assinaturas, comissões e financiamento; `summary` vem de summarizeClients.
export default function MonthFigures({ summary, className = '' }) {
  const { waiting, commissions, signedCommissions } = summary;
  // Sem nenhum valor conhecido, "R$ 0" pareceria "nada a receber".
  const unknownCommission = Number(commissions.total) === 0 && (commissions.missingCount > 0 || commissions.reviewCount > 0);
  const commissionNote = [
    Number(signedCommissions.total) > 0 && `${currency.format(Number(signedCommissions.total))} já assinados`,
    !unknownCommission && commissions.missingCount > 0 && `${commissions.missingCount} a informar`,
    commissions.reviewCount > 0 && `${commissions.reviewCount} a revisar`,
  ].filter(Boolean).join(', ');

  return <section aria-label="Números do mês" className={className}>
    <Figure label={`Assinados em ${monthName(summary.month)}`} value={summary.signedThisMonth} note={summary.signedWithoutDate > 0 && `${summary.signedWithoutDate} sem data de assinatura`} to={clientsLink({ tab: 'signed', month: summary.month })}>
      <SignedMonths months={summary.signedMonths} />
    </Figure>
    <Figure label="Comissões a receber" value={unknownCommission ? 'A informar' : currency.format(Number(commissions.total))} note={commissionNote} to={clientsLink({ tab: 'signed', sale: true })} />
    <Figure label="Em financiamento" value={currency.format(summary.financing)} note={waiting > 0 && 'Inclui quem está em espera'} to={clientsLink()} />
  </section>;
}

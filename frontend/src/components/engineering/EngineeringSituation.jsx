import { engineeringSituation } from '../../utils/engineeringValidity';
import { engineeringDate } from './engineeringForm';

const tones = {
  neutral: 'text-slate-700',
  muted: 'text-slate-500',
  attention: 'text-amber-800',
  expired: 'text-red-700',
};
const dots = {
  neutral: 'bg-slate-300',
  muted: 'bg-slate-300',
  attention: 'bg-amber-500',
  expired: 'bg-red-500',
};

// Em que pé está a engenharia: há quanto tempo aguarda ou quando vence.
export default function EngineeringSituation({ item, today, showDetail = true }) {
  const { tone, label, detail, date } = engineeringSituation(item, today);
  return <div className="min-w-0">
    <p className={`flex items-start gap-2 text-[13px] font-semibold leading-5 ${tones[tone]}`}>
      <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${dots[tone]}`} aria-hidden="true" />{label}
    </p>
    {showDetail && detail && <p className="mt-0.5 pl-3.5 text-xs leading-5 text-slate-500">{detail}{date && <> <time dateTime={date}>{engineeringDate(date)}</time></>}</p>}
  </div>;
}

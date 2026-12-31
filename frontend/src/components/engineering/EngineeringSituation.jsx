import { engineeringSituation } from '../../utils/engineeringValidity';
import { engineeringDate } from './engineeringForm';

const tones = {
  neutral: 'text-slate-700',
  muted: 'text-slate-500',
  attention: 'text-amber-700',
  expired: 'text-amber-700',
};
const dots = {
  neutral: 'bg-slate-300',
  muted: 'bg-slate-300',
  // Perto de vencer: anel. Vencida: ponto cheio.
  attention: 'ring-[1.5px] ring-inset ring-amber-500',
  expired: 'bg-amber-500',
};

// Em que pé está a engenharia: há quanto tempo aguarda ou quando vence.
export default function EngineeringSituation({ item, today, showDetail = true }) {
  const { tone, label, detail, date } = engineeringSituation(item, today);
  return <div className="min-w-0">
    <p className={`flex items-start gap-2 text-[13px] font-semibold leading-5 ${tones[tone]}`}>
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dots[tone]}`} aria-hidden="true" />{label}
    </p>
    {showDetail && detail && <p className="mt-0.5 pl-4 text-xs leading-5 text-slate-500">{detail}{date && <> <time dateTime={date}>{engineeringDate(date)}</time></>}</p>}
  </div>;
}

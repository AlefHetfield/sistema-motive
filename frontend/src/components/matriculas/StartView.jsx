import { lotLine, placeLine, registrationLabel, streetLine, title } from '../../utils/matriculaText';
import { exactName } from '../../utils/matriculaQuery';
import { linkButton, quietButton } from '../ui/styles';

const WAYS = [['Endereço', 'Rua Modelo, 120'], ['Quadra e lote', 'Jardim Exemplo, quadra 11, lote 4'], ['Matrícula', '123.456, para saber de que imóvel é'], ['Indicador fiscal', 'completo ou só o começo']];
// Um pedaço de quadra, para mostrar o que vai aparecer.
const SAMPLE = [['01'], ['02', '95'], ['03'], ['04'], ['04-A', '120'], ['05'], ['06', '140'], ['07'], ['08']];

/** Antes da busca: as vistas há pouco (quem já usou começa por elas), o que dá para escrever e os maiores bairros da cidade. */
export default function StartView({ recent, neighborhoods, cityLabel, onRecent, onForget, onRefine }) {
  return <div className="flex flex-col gap-10">
    <div className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-2">
      <div>
        <h2 className="font-wide text-2xl font-semibold leading-8 text-slate-900 lg:text-[28px] lg:leading-9">Comece pelo que você tem do imóvel</h2>
        <dl className="mt-5 max-w-[34rem] divide-y divide-slate-300 border-y border-slate-300">{WAYS.map(([way, example]) => <div key={way} className="grid gap-x-4 py-2.5 text-sm leading-6 sm:grid-cols-[9rem_1fr]"><dt className="font-semibold text-slate-900">{way}</dt><dd className="text-slate-700">{example}</dd></div>)}</dl>
      </div>
      <div aria-hidden="true">
        <div className="lots !flex-nowrap">{SAMPLE.map(([lot, number]) => <span key={lot} className="lot flex-1 max-sm:[&:nth-child(n+7)]:hidden" data-match={lot === '04-A' || undefined}><b>{lot}</b>{number && <small>nº {number}</small>}</span>)}</div>
        <p className="road"><span><b>Rua Modelo</b><em>, também Rua 07</em></span></p>
        <p className="mt-2.5 text-[13px] leading-5 text-slate-600">A busca mostra a quadra com os lotes em ordem. Toque em um lote para ver a matrícula.</p>
      </div>
    </div>
    {recent.length > 0 && <section aria-label="Vistas há pouco" className="order-first">
      <div className="mb-2 flex items-center justify-between gap-3"><h3 className="font-wide text-lg font-semibold text-slate-900">Vistas há pouco</h3><button type="button" className={`${quietButton} -mr-2.5`} onClick={onForget}>Limpar</button></div>
      <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">{recent.map(record => <li key={record.id}><button type="button" onClick={() => onRecent(record)} className="h-full w-full border border-slate-300 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <span className="block text-base font-semibold tabular-nums text-primary">{registrationLabel(record)}</span><span className="block truncate text-sm text-slate-900">{streetLine(record)}</span><span className="block truncate text-[13px] leading-5 text-slate-600">{[lotLine(record), placeLine(record)].filter(Boolean).join(', ')}</span></button></li>)}</ul>
    </section>}
    {neighborhoods.length > 0 && <section aria-label="Bairros">
      <h3 className="font-wide text-lg font-semibold text-slate-900">Ou abra um bairro{cityLabel && ` de ${cityLabel}`}</h3>
      <div className="-mx-2.5 mt-1.5 flex flex-wrap">{neighborhoods.slice(0, 18).map(place => <button key={`${place.name}|${place.city}`} type="button" className={linkButton} onClick={() => onRefine({ neighborhood: exactName(place.name), city: place.city })}>{title(place.name)}</button>)}</div>
    </section>}
  </div>;
}

import { FIELD_LABELS, filledFields } from '../../utils/matriculaQuery';
import { entries, fieldText, title } from '../../utils/matriculaText';
import Button from '../ui/Button';
import BlockPlan from './BlockPlan';

const chip = 'inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold tabular-nums text-primary transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:min-h-11';

/** As outras cidades em que a mesma busca acha algo. */
export function OtherCities({ context, cityLabel, onRefine }) {
  const everywhere = context.cities.reduce((sum, city) => sum + city.total, context.withoutCity);
  // A base tem cidades escritas pela metade ("H."); elas só entram na soma.
  const cities = context.cities.filter(city => city.value.length > 2).slice(0, 3);
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm leading-6 text-slate-700">
    <p>Fora de {cityLabel}, a mesma busca acha:</p>
    {cities.map(city => <button key={city.value} type="button" className={chip} onClick={() => onRefine({ city: city.value })}>{title(city.label)}, {entries(city.total)}</button>)}
    {(context.cities.length > cities.length || context.withoutCity > 0) && <button type="button" className={chip} onClick={() => onRefine({ city: '' })}>Todas as cidades, mais {entries(everywhere)}</button>}
  </div>;
}

/** Nada com tudo o que foi pedido: onde o número deve ficar, os números mais próximos e o que dá para tirar da busca. */
export default function NothingFound({ data, filters, cityLabel, selected, onSelect, onRefine }) {
  const { numberContext: near, cityContext, guess } = data;
  const fields = filledFields(filters);
  const place = filters.street ? `na ${title(fields.find(([field]) => field === 'street')[1])}` : filters.neighborhood ? `em ${title(fields.find(([field]) => field === 'neighborhood')[1])}` : '';
  const missing = near?.total > 0;
  return <div className="space-y-7">
    <div>
      <h2 className="font-wide text-xl font-semibold leading-7 text-slate-900">{missing ? `O número ${filters.number} não está na base${place && ` ${place}`}` : cityContext ? `Nenhum registro com tudo isso em ${cityLabel}` : 'Nenhum registro com tudo isso junto'}</h2>
      {cityContext && <div className="mb-4 mt-2"><OtherCities context={cityContext} cityLabel={cityLabel} onRefine={onRefine} /></div>}
      <p className="mt-1.5 max-w-[68ch] text-sm leading-6 text-slate-700">{guess.length > 0
        ? 'Pelos números vizinhos, ele deve ser um dos lotes com contorno tracejado. É uma estimativa: confira o endereço na matrícula.'
        : missing ? `A maior parte dos imóveis está na base só com quadra e lote. Sem o número, a busca acha ${entries(near.total)}${near.withoutNumber > 0 ? `; ${near.withoutNumber.toLocaleString('pt-BR')} sem número de casa` : ''}.`
          : fields.length > 1 ? 'Tirar uma parte abre a busca:' : 'Tente só uma parte do nome. Ruas antigas podem estar na base com o nome de planta, como Rua 07.'}</p>
      {!missing && fields.length > 1 && <div className="mt-4 flex flex-wrap gap-2">{fields.map(([field, value]) => <button key={field} type="button" className={chip} onClick={() => onRefine({ [field]: '' })}>Tirar {FIELD_LABELS[field].toLocaleLowerCase('pt-BR')} {fieldText(field, value)}</button>)}</div>}
      {missing && <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button className="max-lg:h-11" variant={guess.length ? 'secondary' : 'primary'} onClick={() => onRefine({ number: '' })}>Ver sem o número</Button>
        {near.nearby.length > 0 && <><span className="ml-1 text-sm text-slate-700">Números mais próximos:</span>{near.nearby.map(value => <button key={value} type="button" className={chip} onClick={() => onRefine({ number: value })}>{value}</button>)}</>}
      </div>}
    </div>
    {guess.length > 0 && <div className="blocks" data-many={guess.length > 1 || undefined}>{guess.map(block => <div key={`${block.name}|${block.block}`}>
      <p className="text-sm text-slate-700">{title(block.name)}, entre os números {block.numbers[0]} e {block.numbers[1]}</p>
      <BlockPlan block={block} byStreet={Boolean(filters.street)} selected={selected?.block === block ? selected.lot.key : null} onSelect={onSelect} />
    </div>)}</div>}
  </div>;
}

import { count, entries, title } from '../../utils/matriculaText';
import { exactName } from '../../utils/matriculaQuery';

const tile = 'flex min-h-[3.25rem] flex-col items-center justify-center border border-slate-300 bg-white px-1 text-center transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/** Achados demais para desenhar: escolher o bairro e depois a quadra. `onRefine` recebe o que muda na busca. */
export default function Places({ places, other, onRefine }) {
  const [only] = places;
  if (places.length === 1 && only.blocks.length) return <section aria-label={`Quadras de ${title(only.name)}`}>
    <h3 className="font-wide text-lg font-semibold text-slate-900">Escolha a quadra</h3>
    <p className="mb-4 mt-0.5 text-sm leading-6 text-slate-600">{title(only.name)} tem {count(only.blocks.length, 'quadra', 'quadras')} nesta busca. Embaixo de cada uma, quantos registros ela tem.</p>
    <div className="tiles">{only.blocks.map(block => <button key={block.name} type="button" className={tile} aria-label={`Quadra ${block.name}: ${entries(block.total)}`} onClick={() => onRefine({ neighborhood: exactName(only.name), city: only.city, block: block.name })}>
      <span className="max-w-full truncate text-base font-semibold leading-6 text-slate-900">{block.name}</span><span className="text-xs tabular-nums text-slate-600">{block.total}</span></button>)}</div>
  </section>;
  return <section aria-label="Bairros">
    <h3 className="font-wide text-lg font-semibold text-slate-900">Em qual bairro?</h3>
    <p className="mb-4 mt-0.5 text-sm leading-6 text-slate-600">{other > 0 ? `Os ${places.length} com mais registros, de ${(places.length + other).toLocaleString('pt-BR')}. Para outro, escreva o nome no campo de busca.` : 'Os registros estão em mais de um bairro.'}</p>
    <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">{places.map(place => <li key={`${place.name}|${place.city}`}>
      <button type="button" disabled={!place.name} onClick={() => onRefine({ neighborhood: exactName(place.name), city: place.city })} className="flex min-h-14 w-full items-center justify-between gap-3 border border-slate-300 bg-white px-3.5 py-2 text-left transition-colors enabled:hover:border-primary enabled:hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{title(place.name) || 'Sem bairro na base'}</span><span className="block text-[13px] text-slate-600">{[place.cityLabel && title(place.cityLabel), place.blockCount > 0 && count(place.blockCount, 'quadra', 'quadras')].filter(Boolean).join(', ') || 'Cidade não informada'}</span></span>
        <span className="shrink-0 text-base font-semibold tabular-nums text-slate-900">{place.total.toLocaleString('pt-BR')}</span>
      </button></li>)}</ul>
  </section>;
}

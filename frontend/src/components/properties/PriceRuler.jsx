import '../processTrack.css';
import './priceRuler.css';

// Régua de preços sobre a faixa verde: uma barra por faixa, que cresce com a quantidade de imóveis. Dá para escolher
// várias. `bands`: [{ key, label, short, count }].
export default function PriceRuler({ bands, selected, onToggle }) {
  const empty = bands.every(band => !band.count);
  return <div role="group" aria-label="Faixas de preço" data-choosing={selected.length > 0 || undefined} className="process-track price-ruler">
    {bands.map(({ key, label, short, count }) => {
      const pressed = selected.includes(key);
      return <button key={key} type="button" aria-pressed={pressed} aria-label={`${label}: ${count} ${count === 1 ? 'imóvel' : 'imóveis'}`} title={pressed ? 'Tirar esta faixa' : 'Mostrar esta faixa de preço'}
        data-empty={count === 0 || undefined} style={{ '--grow': empty ? 1 : count }} onClick={() => onToggle(key)} className="process-track-step">
        <span className="price-ruler-range"><span className="price-ruler-full">{label}</span><span className="price-ruler-short">{short}</span></span>
        <span className="price-ruler-count">{count}<span className="price-ruler-unit"> {count === 1 ? 'imóvel' : 'imóveis'}</span></span>
      </button>;
    })}
  </div>;
}

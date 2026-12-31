// Legenda que filtra: cada cidade com a cor do ponto no mapa e a contagem; clicar de novo mostra todas.
export default function CityLegend({ cities, activeCity, onToggle, className }) {
  if (!cities.length) return null;
  return <div role="group" aria-label="Filtrar o mapa por cidade" className={className}>
    {cities.map(({ city, count, color }) => {
      const active = activeCity === city;
      return <button key={city} type="button" aria-pressed={active} onClick={() => onToggle(city)} title={active ? 'Mostrar todas as cidades' : `Mostrar só ${city}`}
        className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 lg:h-8 ${active ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:text-primary'}`}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white" style={{ backgroundColor: color }} aria-hidden="true" />{city}
        <span className={`font-normal tabular-nums ${active ? 'text-white' : 'text-slate-600'}`}>{count}</span>
      </button>;
    })}
  </div>;
}

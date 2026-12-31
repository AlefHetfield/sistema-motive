import { useEffect, useState } from 'react';
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Sun } from 'lucide-react';
import { fetchWeather } from '../../services/api';
import { describeDay, shortDay, weatherNote } from '../../utils/weather';
import WeatherScene from './WeatherScene';
import './weather.css';

const ICONS = { clear: Sun, partly: CloudSun, cloudy: Cloud, fog: CloudFog, rain: CloudRain, storm: CloudLightning };
const REFRESH_EVERY = 30 * 60 * 1000;

function Day({ day }) {
  const Icon = ICONS[day.kind];
  return <li className="flex min-w-0 flex-1 flex-col items-center text-center" title={describeDay(day)}>
    <span className="sr-only">{describeDay(day)}</span>
    <span aria-hidden="true" className="text-[13px] leading-5 text-gray-600">{shortDay(day.date)}</span>
    <Icon size={20} strokeWidth={1.75} aria-hidden="true" className="my-1 text-primary" />
    <span aria-hidden="true" className="text-sm font-semibold leading-5 tabular-nums text-gray-900">{day.max}° <span className="font-normal text-gray-500">{day.min}°</span></span>
    <span aria-hidden="true" className="text-xs leading-4 tabular-nums text-gray-600">{day.rain > 0 ? `${day.rain} mm` : 'sem chuva'}</span>
  </li>;
}

// Tempo em Sumaré, com o céu desenhado. Sem previsão, o quadro não aparece: ele enfeita e ajuda, mas nada depende dele.
export default function WeatherCard({ className = '' }) {
  const [weather, setWeather] = useState(undefined); // undefined: carregando; null: indisponível

  useEffect(() => {
    let active = true;
    // Se uma atualização falhar, fica o que já estava na tela.
    const load = () => fetchWeather()
      .then(result => { if (active) setWeather(current => result || current || null); })
      .catch(() => { if (active) setWeather(current => current || null); });
    load();
    const timer = setInterval(load, REFRESH_EVERY);
    return () => { active = false; clearInterval(timer); };
  }, []);

  if (weather === null) return null;
  if (!weather) return <div aria-busy="true" aria-label="Carregando a previsão do tempo" className={`h-72 animate-pulse rounded-2xl bg-gray-200 sm:h-40 xl:h-72 ${className}`} />;

  const { city, temperature, kind, label, night, days } = weather;
  return <section aria-label={`Tempo em ${city}`} className={`weather-card overflow-hidden rounded-2xl bg-white sm:flex xl:block ${className}`}>
    <div className="weather-sky" data-sky={night ? 'night' : kind} data-overcast={(night && kind !== 'clear') || undefined}>
      <WeatherScene kind={kind} night={night} />
      <p className="relative">
        <span className="block text-sm leading-5">{city}</span>
        <span className="font-display block text-[2.75rem] font-semibold leading-[3.25rem] tabular-nums">{temperature}°</span>
        <span className="block text-sm font-semibold leading-5">{label}</span>
      </p>
    </div>
    <div className="px-3 pb-3 pt-3 sm:flex-1 lg:px-5">
      <p className="text-sm leading-5 text-gray-900">{weatherNote(weather)}</p>
      <ul className="mt-3 flex gap-1">{days.map(day => <Day key={day.date} day={day} />)}</ul>
      <p className="mt-2 text-right text-xs text-gray-500">Previsão: <a href="https://www.met.no/en" target="_blank" rel="noopener noreferrer" className="hover:text-primary hover:underline">MET Norway</a></p>
    </div>
  </section>;
}

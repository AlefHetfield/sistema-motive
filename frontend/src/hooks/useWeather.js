import { useEffect, useState } from 'react';
import { fetchWeather } from '../services/api';

const REFRESH_EVERY = 30 * 60 * 1000;

// Previsão de Sumaré: undefined enquanto carrega, null quando está fora do ar. Se uma atualização falhar, fica o que
// já estava na tela.
export default function useWeather() {
  const [weather, setWeather] = useState(undefined);
  useEffect(() => {
    let active = true;
    const load = () => fetchWeather()
      .then(result => { if (active) setWeather(current => result || current || null); })
      .catch(() => { if (active) setWeather(current => current || null); });
    load();
    const timer = setInterval(load, REFRESH_EVERY);
    return () => { active = false; clearInterval(timer); };
  }, []);
  return weather;
}

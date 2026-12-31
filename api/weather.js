import express from 'express';

// Tempo em Sumaré, para o Dashboard. A previsão vem do instituto de meteorologia da Noruega (MET Norway), que
// cobre o mundo todo, é aberta e pede três coisas: dar o crédito, ter um nome no User-Agent e não repetir a busca à toa.
// O servidor guarda a previsão hora a hora por uma hora e, a cada visita, monta o resumo para o horário de agora.

const HOUR = 60 * 60 * 1000;
const FRESH_FOR = HOUR;
// Depois de uma falha, tenta de novo em 10 minutos, e não a cada visita.
const RETRY_AFTER = 10 * 60 * 1000;
const REQUEST_TIMEOUT = 8000;
const CITY = 'Sumaré';
const FORECAST_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=-22.82&lon=-47.27';
const NEXT_DAYS = 5;
// Menos do que isto em uma hora (mm) é garoa que não muda a visita.
const RAIN_IN_HOUR = 0.2;

const localParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const localTime = time => {
  const parts = Object.fromEntries(localParts.formatToParts(new Date(time)).map(part => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
};

const SKIES = {
  clearsky: { kind: 'clear', label: 'Céu limpo' }, fair: { kind: 'clear', label: 'Poucas nuvens' },
  partlycloudy: { kind: 'partly', label: 'Parcialmente nublado' }, cloudy: { kind: 'cloudy', label: 'Nublado' }, fog: { kind: 'fog', label: 'Nevoeiro' },
};

// "heavyrainshowersandthunder_day" -> { kind: 'storm', label: 'Pancadas de chuva forte com trovoadas', night: false }
export function condition(symbol) {
  const [code, moment] = String(symbol || '').split('_');
  const night = moment === 'night';
  if (!/rain|sleet|snow/.test(code)) return { ...(SKIES[code] || SKIES.cloudy), night };
  const strength = code.startsWith('light') ? ' fraca' : code.startsWith('heavy') ? ' forte' : '';
  const thunder = code.includes('thunder');
  return { kind: thunder ? 'storm' : 'rain', label: `${code.includes('showers') ? 'Pancadas de chuva' : 'Chuva'}${strength}${thunder ? ' com trovoadas' : ''}`, night };
}

const highest = values => Math.round(Math.max(...values));
const lowest = values => Math.round(Math.min(...values));

// Resumo de um dia inteiro. Os primeiros dias vêm de hora em hora; os seguintes, de seis em seis horas.
function daySummary(date, entries) {
  const temperatures = entries.flatMap(({ hour, temperature, data }) => {
    const { air_temperature_max: max, air_temperature_min: min } = data.next_6_hours?.details || {};
    // O bloco que começa às 21h entra pela madrugada do dia seguinte: dele vale só a temperatura da hora.
    return data.next_1_hours || hour > 18 || max === undefined ? [temperature] : [temperature, max, min];
  });
  const rain = entries.reduce((sum, { data }) => sum + ((data.next_1_hours || data.next_6_hours)?.details?.precipitation_amount || 0), 0);
  // O tempo do dia é o das 9h às 21h, quando há visita.
  const morning = entries.find(entry => entry.hour === 9)?.data;
  const { kind, label } = condition((morning?.next_12_hours || morning?.next_6_hours || morning?.next_1_hours)?.summary?.symbol_code);
  return { date, kind, label, max: highest(temperatures), min: lowest(temperatures), rain: Math.round(rain) };
}

// O que a tela mostra, para o instante `now`; null quando a previsão guardada já não cobre esta hora.
export function weatherView(series, now) {
  const entries = series.map(({ time, data }) => ({ time: Date.parse(time), ...localTime(time), temperature: data?.instant?.details?.air_temperature, data }))
    .filter(entry => Number.isFinite(entry.time) && Number.isFinite(entry.temperature));
  const current = entries.find(entry => entry.data.next_1_hours && entry.time <= now && now < entry.time + HOUR);
  if (!current) return null;
  const rest = entries.filter(entry => entry.date === current.date && entry.time >= current.time);
  const hottest = rest.reduce((best, entry) => (entry.temperature > best.temperature ? entry : best));
  const temperature = Math.round(current.temperature);
  const high = { temperature: Math.round(hottest.temperature), hour: hottest.hour };
  const rainy = rest.find(entry => (entry.data.next_1_hours?.details?.precipitation_amount || 0) >= RAIN_IN_HOUR);
  const days = [...new Set(entries.map(entry => entry.date))].filter(date => date > current.date)
    .map(date => entries.filter(entry => entry.date === date))
    // Sem a manhã, o fim da previsão não chega a ser um dia.
    .filter(day => day.some(entry => entry.hour === 9))
    .slice(0, NEXT_DAYS).map(day => daySummary(day[0].date, day));
  return {
    temperature, ...condition(current.data.next_1_hours.summary?.symbol_code),
    high: high.temperature > temperature ? high : null,
    low: lowest(rest.map(entry => entry.temperature)),
    rainHour: rainy ? rainy.hour : null,
    days,
  };
}

export function createWeather({ fetchImpl = fetch, now = () => Date.now() } = {}) {
  let forecast = null; // { series, modified }
  let nextAttempt = -Infinity;
  let refreshing = null;

  const refresh = async () => {
    const headers = { 'User-Agent': 'weather-widget/1.0', ...(forecast?.modified && { 'If-Modified-Since': forecast.modified }) };
    const response = await fetchImpl(FORECAST_URL, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT) });
    if (response.status === 304 && forecast) return;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const series = (await response.json())?.properties?.timeseries;
    if (!Array.isArray(series) || !series.length) throw new Error('resposta sem previsão');
    forecast = { series, modified: response.headers.get('last-modified') };
  };

  return async function getWeather() {
    if (!refreshing && now() >= nextAttempt) {
      nextAttempt = now() + RETRY_AFTER;
      refreshing = refresh()
        .then(() => { nextAttempt = now() + FRESH_FOR; })
        .catch(error => console.warn(`[TEMPO] Previsão indisponível: ${error.message}`))
        .finally(() => { refreshing = null; });
    }
    let view = forecast && weatherView(forecast.series, now());
    // Só espera a busca quem ainda não tem nada para mostrar; as outras visitas respondem na hora.
    if (!view && refreshing) {
      await refreshing;
      view = forecast && weatherView(forecast.series, now());
    }
    return view ? { city: CITY, ...view } : null;
  };
}

export function createWeatherRouter(requireAuth, getWeather = createWeather()) {
  const router = express.Router();
  router.get('/', requireAuth, async (_req, res) => {
    try {
      res.set('Cache-Control', 'private, max-age=300');
      res.json({ weather: await getWeather() });
    } catch (error) {
      console.error('[TEMPO] Erro ao montar a previsão:', error);
      res.status(500).json({ error: 'Não foi possível carregar a previsão do tempo.' });
    }
  });
  return router;
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { condition, createWeather, weatherView } from '../api/weather.js';

// 31/12/2026, 11h20 em Sumaré (14h20 em UTC).
const NOW = Date.parse('2026-12-31T14:20:00Z');
const HOUR = 3600 * 1000;
const iso = time => new Date(time).toISOString().replace('.000Z', 'Z');
const hourly = (time, temperature, symbol = 'clearsky_day', rain = 0, more = {}) => ({ time, data: {
  instant: { details: { air_temperature: temperature } }, next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: rain } }, ...more,
} });
const sixHours = (time, temperature, max, min, rain, day) => ({ time, data: {
  instant: { details: { air_temperature: temperature } },
  next_6_hours: { summary: { symbol_code: 'cloudy' }, details: { air_temperature_max: max, air_temperature_min: min, precipitation_amount: rain } },
  ...(day && { next_12_hours: { summary: { symbol_code: day } } }),
} });
// Das 11h às 23h de hoje: sobe até 34° às 15h, chove às 17h e cai para 22°.
const today = [31.9, 33.1, 33.8, 34.2, 34.4, 33, 29, 27, 26, 25, 24, 23, 22].map((temperature, index) => hourly(iso(Date.parse('2026-12-31T14:00:00Z') + index * HOUR), temperature, index === 6 ? 'rainshowers_day' : 'fair_day', index === 6 ? 1.4 : 0));
// 1º de janeiro inteiro, hora a hora (03h UTC = meia-noite aqui).
const tomorrow = Array.from({ length: 24 }, (_, index) => hourly(iso(Date.parse('2027-01-01T03:00:00Z') + index * HOUR), index === 5 ? 20.4 : index === 15 ? 33.6 : 27, 'cloudy', index === 16 ? 2.5 : 0,
  index === 9 ? { next_12_hours: { summary: { symbol_code: 'rainshowersandthunder_day' } } } : {}));
// 2 de janeiro só de seis em seis horas.
const later = [sixHours('2027-01-02T06:00:00Z', 22, 25, 21.2, 0), sixHours('2027-01-02T12:00:00Z', 25, 32.6, 25, 3, 'lightrain'), sixHours('2027-01-02T18:00:00Z', 32, 32, 24, 5.4), sixHours('2027-01-03T00:00:00Z', 24, 24, 15, 0)];
const series = [...today, ...tomorrow, ...later];

test('agora e o resto do dia: temperatura da hora, máxima que ainda vem e a primeira chuva', () => {
  assert.deepEqual(weatherView(series, NOW), {
    temperature: 32, kind: 'clear', label: 'Poucas nuvens', night: false,
    high: { temperature: 34, hour: 15 }, low: 22, rainHour: 17,
    days: [
      { date: '2027-01-01', kind: 'storm', label: 'Pancadas de chuva com trovoadas', max: 34, min: 20, rain: 3 },
      { date: '2027-01-02', kind: 'rain', label: 'Chuva fraca', max: 33, min: 21, rain: 8 },
    ],
  });
});

test('depois da máxima não promete calor, e a chuva desta hora aparece como agora', () => {
  const view = weatherView(series, Date.parse('2026-12-31T20:10:00Z'));
  assert.deepEqual([view.temperature, view.kind, view.high, view.low, view.rainHour], [29, 'rain', null, 22, 17]);
  const night = weatherView([hourly('2027-01-01T02:00:00Z', 22, 'clearsky_night'), ...tomorrow], Date.parse('2027-01-01T02:30:00Z'));
  assert.deepEqual([night.night, night.high, night.low, night.rainHour], [true, null, 22, null]);
});

test('previsão velha demais para hoje não vira temperatura de agora', () => {
  assert.equal(weatherView(series, Date.parse('2027-01-02T20:00:00Z')), null);
  assert.equal(weatherView([], NOW), null);
  assert.equal(weatherView([hourly('2026-12-31T18:00:00Z', 30)], NOW), null);
});

test('nomes do tempo em português', () => {
  const read = symbol => { const { kind, label } = condition(symbol); return [kind, label]; };
  assert.deepEqual(read('clearsky_day'), ['clear', 'Céu limpo']);
  assert.deepEqual(read('partlycloudy_night'), ['partly', 'Parcialmente nublado']);
  assert.deepEqual(read('fog'), ['fog', 'Nevoeiro']);
  assert.deepEqual(read('lightrain'), ['rain', 'Chuva fraca']);
  assert.deepEqual(read('heavyrainshowers_day'), ['rain', 'Pancadas de chuva forte']);
  assert.deepEqual(read('heavyrainandthunder'), ['storm', 'Chuva forte com trovoadas']);
  assert.deepEqual(read('codigo_novo'), ['cloudy', 'Nublado']);
});

const reply = (body, { status = 200, modified = 'Thu, 31 Dec 2026 14:00:00 GMT' } = {}) => ({ status, ok: status === 200, headers: new Headers({ 'last-modified': modified }), json: async () => body });

test('busca no máximo uma vez por hora, e pergunta só se mudou', async () => {
  let time = NOW;
  const requests = [];
  const getWeather = createWeather({ now: () => time, fetchImpl: async (url, options) => { requests.push(options.headers); return requests.length === 1 ? reply({ properties: { timeseries: series } }) : reply(null, { status: 304 }); } });
  const [first, second] = await Promise.all([getWeather(), getWeather()]);
  assert.equal(first.city, 'Sumaré');
  assert.deepEqual([first.temperature, second.temperature, requests.length], [32, 32, 1]);
  time += 50 * 60 * 1000;
  assert.equal((await getWeather()).temperature, 33, 'a hora anda mesmo sem buscar de novo');
  assert.equal(requests.length, 1);
  time += 15 * 60 * 1000;
  await getWeather();
  assert.equal(requests.length, 2);
  assert.equal(requests[1]['If-Modified-Since'], 'Thu, 31 Dec 2026 14:00:00 GMT');
  assert.equal((await getWeather()).temperature, 33);
});

test('fora do ar: sem previsão guardada devolve nulo; com ela, continua mostrando; e espera para tentar de novo', async () => {
  let time = NOW;
  let calls = 0;
  let down = true;
  const warn = console.warn;
  console.warn = () => {};
  const getWeather = createWeather({ now: () => time, fetchImpl: async () => { calls += 1; if (down) throw new Error('sem rede'); return reply({ properties: { timeseries: series } }); } });
  assert.equal(await getWeather(), null);
  assert.equal(await getWeather(), null);
  assert.equal(calls, 1);
  down = false;
  time += 11 * 60 * 1000;
  assert.equal((await getWeather()).temperature, 32);
  down = true;
  time += 2 * HOUR;
  assert.equal((await getWeather()).temperature, 34);
  await getWeather();
  assert.equal(calls, 3);
  console.warn = warn;
});

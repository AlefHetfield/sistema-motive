const WET = ['rain', 'storm'];
const atHour = hour => (hour === 1 ? 'à 1h' : `às ${hour}h`);
const fromHour = hour => (hour === 1 ? 'da 1h' : `das ${hour}h`);

// O que ainda muda hoje, para quem vai sair para uma visita: o calor que falta (ou a queda) e a chuva.
export function weatherNote({ kind, temperature, high, low, rainHour }) {
  const heat = high ? `Chega a ${high.temperature}° ${atHour(high.hour)}.` : low < temperature ? `Cai para ${low}° até a meia-noite.` : '';
  const rain = WET.includes(kind) ? '' : rainHour === null ? 'Sem chuva até o fim do dia.' : `Chuva a partir ${fromHour(rainHour)}.`;
  return [heat, rain].filter(Boolean).join(' ');
}

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const longWeekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' });
const noon = date => new Date(`${date}T12:00:00Z`);

// "2027-01-01" -> "sex"
export const shortDay = date => weekday.format(noon(date)).replace('.', '');

// Um dia da previsão por extenso, para leitor de tela e para o aviso ao passar o mouse.
export const describeDay = ({ date, label, max, min, rain }) => `${longWeekday.format(noon(date))}: ${label.toLowerCase()}, de ${min}° a ${max}°${rain > 0 ? `, ${rain} mm de chuva` : ''}`;

import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Sun } from 'lucide-react';
import { describeDay } from '../../utils/weather';

const ICONS = { clear: Sun, partly: CloudSun, cloudy: Cloud, fog: CloudFog, rain: CloudRain, storm: CloudLightning };
const WET = 3;

/** Previsão do dia em um ícone e a máxima; com chuva de verdade, os milímetros no lugar dela. */
export default function WeatherTag({ day, className = '' }) {
  if (!day) return null;
  const Icon = ICONS[day.kind] || Cloud;
  const text = describeDay(day);
  return <span title={text} className={`inline-flex items-center gap-1 text-[13px] leading-5 tabular-nums ${className}`}>
    <Icon size={16} strokeWidth={1.9} aria-hidden="true" className="shrink-0" /><span aria-hidden="true">{day.rain >= WET ? `${day.rain} mm` : `${day.max}°`}</span><span className="sr-only">{text}</span>
  </span>;
}

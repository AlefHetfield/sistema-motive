import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, ChevronRight, LoaderCircle, WandSparkles } from 'lucide-react';
import { MIN_LISTING_PHOTOS, redoReasonsText } from '../../utils/photoEnhance';

const plural = (count, singular, pluralForm) => `${count} ${count === 1 ? singular : pluralForm}`;

// Saúde das fotos do imóvel, numa linha: quantas é melhor refazer (e por quê), quantas o realce corrige e se o
// anúncio tem poucas fotos. health: photoHealth de usePropertyPhotos. editorHref: o editor com as fotos do imóvel.
export default function PropertyPhotoHealth({ health, editorHref, newTab = false, className = '' }) {
  if (!health?.total) return null;
  if (!health.checked) {
    if (!health.checking) return null;
    return <p className={`flex items-center gap-2 text-xs text-gray-500 ${className}`}><LoaderCircle className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />Verificando a qualidade das fotos…</p>;
  }
  const { total, checked, redo, fix, reasons, fewPhotos } = health;
  const tone = redo ? 'border-amber-300 bg-amber-50 text-amber-900' : fix ? 'border-slate-200 bg-slate-50 text-gray-700' : 'border-emerald-200 bg-emerald-50 text-emerald-900';
  const Icon = redo ? Camera : fix ? WandSparkles : CheckCircle2;
  const main = redo
    ? `${redo} de ${total} ${total === 1 ? 'foto' : 'fotos'} para refazer: ${redoReasonsText(reasons)}.`
    : fix ? `O realce corrige ${fix} de ${total} ${total === 1 ? 'foto' : 'fotos'}: baixe as realçadas.`
      : `${total === 1 ? 'A foto está boa' : `As ${total} fotos estão boas`}.`;
  const extra = [
    redo && fix ? `O realce corrige outras ${fix}.` : '',
    fewPhotos ? `Só ${plural(total, 'foto', 'fotos')}: os portais destacam anúncios com ${MIN_LISTING_PHOTOS} ou mais.` : '',
    checked < total ? `${total - checked} ainda sem verificar.` : '',
  ].filter(Boolean).join(' ');
  return <div className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs leading-5 ${tone} ${className}`}>
    <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
    <p className="min-w-0 flex-1"><strong className="font-semibold">{main}</strong>{extra && ` ${extra}`}</p>
    {editorHref && <Link to={editorHref} target={newTab ? '_blank' : undefined} rel={newTab ? 'noopener' : undefined}
      className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-primary hover:underline">
      Ver fotos<span className="sr-only"> no editor de fotos{newTab ? ' (abre em outra aba)' : ''}</span><ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>}
  </div>;
}

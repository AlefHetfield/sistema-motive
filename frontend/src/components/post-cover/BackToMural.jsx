import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function BackToMural({ onLeave }) {
  return <Link to="/capa-post" onClick={onLeave} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-marca-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:min-h-10"><ChevronLeft size={18} aria-hidden="true" />Todas as capas</Link>;
}

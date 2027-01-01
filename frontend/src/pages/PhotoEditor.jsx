import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, CloudOff, MonitorX } from 'lucide-react';
import PhotoDesk from '../components/photo-editor/PhotoDesk';
import PhotoMural from '../components/photo-editor/PhotoMural';
import { bandButton } from '../components/photo-editor/classes';
import Band from '../components/ui/Band';
import Button from '../components/ui/Button';
import { EmptyState, LoadingState } from '../components/ui/FeedbackState';
import usePhotoStart from '../hooks/usePhotoStart';
import { photoEditorSupported } from '../utils/photoEnhanceClient';
import '../components/photo-editor/photos.css';

function OpenDesk({ propertyId }) {
  const { start, retry } = usePhotoStart(propertyId);
  if (start.status === 'ready') return <PhotoDesk start={start} />;
  return <div className="min-h-full">
    <Band tabs={<Link to="/editor-fotos" className={bandButton}><ChevronLeft size={18} aria-hidden="true" />Imóveis</Link>} />
    <div className="mx-auto max-w-[1600px] p-4 lg:p-7">
      {start.status === 'loading' ? <LoadingState label="Buscando as fotos do imóvel…" /> : <EmptyState icon={CloudOff} title="As fotos não abriram" description={start.error} action={<Button onClick={retry}>Tentar de novo</Button>} />}
    </div>
  </div>;
}

/**
 * Editor de fotos. Sem endereço, os imóveis pelo estado das fotos; `?imovel=ID` abre a mesa de luz do imóvel e `?avulsas=1`,
 * uma mesa para fotos do computador. Com `&foto=ID`, a foto já vem aberta. Tudo é tratado no navegador: as originais não
 * mudam, e os ajustes, a ordem e os cômodos ficam no imóvel, para toda a equipe.
 */
export default function PhotoEditor() {
  const [params] = useSearchParams();
  const propertyId = params.get('imovel') || '';
  if (!photoEditorSupported()) return <div className="p-4 lg:p-7"><EmptyState icon={MonitorX} title="Este navegador não trata fotos" description="Abra o sistema no Chrome, Edge, Firefox ou Safari atualizados." /></div>;
  if (propertyId || params.has('avulsas')) return <OpenDesk key={propertyId || 'avulsas'} propertyId={propertyId} />;
  return <PhotoMural />;
}

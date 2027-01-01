import { useSearchParams } from 'react-router-dom';
import { CloudOff } from 'lucide-react';
import BackToMural from '../components/post-cover/BackToMural';
import CoverEditor from '../components/post-cover/CoverEditor';
import CoverMural from '../components/post-cover/CoverMural';
import Band from '../components/ui/Band';
import Button from '../components/ui/Button';
import { EmptyState, LoadingState } from '../components/ui/FeedbackState';
import useCoverStart from '../hooks/useCoverStart';
import '../components/post-cover/covers.css';

function OpenCover({ propertyId }) {
  const { start, retry } = useCoverStart(propertyId);
  if (start.status === 'ready') return <CoverEditor {...start} />;
  return <div className="min-h-full">
    <Band tabs={<BackToMural />} />
    <div className="mx-auto max-w-[1600px] p-4 lg:p-7">
      {start.status === 'loading' ? <LoadingState label="Abrindo a capa…" /> : <EmptyState icon={CloudOff} title="A capa não abriu" description={start.error} action={<Button onClick={retry}>Tentar de novo</Button>} />}
    </div>
  </div>;
}

/**
 * Capas de post. Sem endereço, o mural com todas; `?imovel=ID` abre a capa do imóvel e `?avulsa=1`, uma capa sem imóvel.
 */
export default function PostCovers() {
  const [params] = useSearchParams();
  const propertyId = params.get('imovel') || '';
  if (propertyId || params.has('avulsa')) return <OpenCover key={propertyId || 'avulsa'} propertyId={propertyId} />;
  return <CoverMural />;
}

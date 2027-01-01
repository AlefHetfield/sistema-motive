import { lazy, Suspense, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import useLayers from '../hooks/useLayers';
import PrivateRoute from '../components/PrivateRoute';
import LoadingAnimation from '../components/LoadingAnimation';
import Band, { BandTabs } from '../components/ui/Band';
import DiscardPrompt from '../components/ui/DiscardPrompt';

const PropertiesCatalog = lazy(() => import('./PropertiesCatalog'));
const Engineerings = lazy(() => import('./Engineerings'));
const PropertyProspects = lazy(() => import('./PropertyProspects'));

// Mesmas regras da API (engineeringRoutes e prospectRoutes): todos acompanham as engenharias; captação é só de
// administradores e assistentes.
const ENGINEERING_ROLES = ['ADM', 'ASSISTENTE', 'CORRETOR'];
const PROSPECT_ROLES = ['ADM', 'ASSISTENTE'];
// O que o endereço abre por cima da página; trocar de aba não leva junto.
const OPENING = ['property', 'engineering', 'newProperty'];

export default function PropertiesWorkspace() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  // As três abas ficam montadas juntas e dividem as mesmas camadas: a ficha, os cadastros e as janelas de cada uma.
  const layers = useLayers();
  const canManageEngineerings = ENGINEERING_ROLES.includes(user?.role);
  const canAccessProspects = PROSPECT_ROLES.includes(user?.role);
  const requestedTab = searchParams.get('tab');
  const activeTab = ['engineerings', 'captacao'].includes(requestedTab) ? requestedTab : 'map';
  const [visitedTabs, setVisitedTabs] = useState({ [activeTab]: true });
  const [engineeringRevision, setEngineeringRevision] = useState(0);
  const [toolbarTarget, setToolbarTarget] = useState(null);

  // Retain each visited screen so switching tabs preserves its controls and map camera.
  if (!visitedTabs[activeTab]) {
    setVisitedTabs({ ...visitedTabs, [activeTab]: true });
  }

  const tabUrl = tab => {
    const params = new URLSearchParams(searchParams);
    OPENING.forEach(name => params.delete(name));
    if (tab !== 'map') params.set('tab', tab);
    else params.delete('tab');
    return { pathname: '/properties-map', search: params.toString() };
  };

  const openEngineering = (key, id) => {
    setSearchParams(current => {
      const params = new URLSearchParams(current);
      OPENING.forEach(name => params.delete(name));
      params.set('tab', 'engineerings');
      params.set(key, String(id));
      return params;
    });
  };

  if (activeTab === 'engineerings' && !canManageEngineerings) {
    return <PrivateRoute requiredRole={ENGINEERING_ROLES} />;
  }
  if (activeTab === 'captacao' && !canAccessProspects) {
    return <PrivateRoute requiredRole={PROSPECT_ROLES} />;
  }

  const tabs = [
    { value: 'map', label: 'Imóveis' },
    ...(canManageEngineerings ? [{ value: 'engineerings', label: 'Engenharias' }] : []),
    ...(canAccessProspects ? [{ value: 'captacao', label: 'Captação' }] : []),
  ].map(tab => ({ ...tab, id: `properties-tab-${tab.value}`, to: tabUrl(tab.value) }));

  return <div className="flex h-full min-h-[400px] min-w-0 flex-col overflow-hidden">
    <Band
      fluid={activeTab === 'map'}
      tabs={<BandTabs label="Áreas de imóveis" value={activeTab} tabs={tabs} />}
      actions={<div ref={setToolbarTarget} role="group" aria-label="Ações da área de imóveis" className="hidden shrink-0 items-center lg:flex" />}
    />
    <section aria-labelledby="properties-tab-map" hidden={activeTab !== 'map'} className={`${activeTab === 'map' ? 'block' : 'hidden'} min-h-0 min-w-0 flex-1`}>
      {visitedTabs.map && <Suspense fallback={<LoadingAnimation message="Carregando imóveis…" />}>
        <PropertiesCatalog active={activeTab === 'map'} layers={layers} toolbarTarget={toolbarTarget} engineeringRevision={engineeringRevision}
          onOpenEngineering={item => openEngineering('engineering', item.id)}
          onCreateEngineering={property => openEngineering('newProperty', property.id)} />
      </Suspense>}
    </section>
    {canManageEngineerings && <section aria-labelledby="properties-tab-engineerings" hidden={activeTab !== 'engineerings'} className={`${activeTab === 'engineerings' ? 'block' : 'hidden'} min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain`}>
      {visitedTabs.engineerings && <Suspense fallback={<LoadingAnimation message="Carregando engenharias…" />}>
        <Engineerings active={activeTab === 'engineerings'} layers={layers} toolbarTarget={toolbarTarget} onChanged={() => setEngineeringRevision(value => value + 1)} />
      </Suspense>}
    </section>}
    {canAccessProspects && <section aria-labelledby="properties-tab-captacao" hidden={activeTab !== 'captacao'} className={`${activeTab === 'captacao' ? 'block' : 'hidden'} min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain`}>
      {visitedTabs.captacao && <Suspense fallback={<LoadingAnimation message="Carregando captações…" />}><PropertyProspects active={activeTab === 'captacao'} layers={layers} toolbarTarget={toolbarTarget} /></Suspense>}
    </section>}
    <DiscardPrompt asking={layers.asking} />
  </div>;
}

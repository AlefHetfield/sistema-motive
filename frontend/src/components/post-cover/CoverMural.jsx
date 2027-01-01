import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CloudOff, ImageOff, Plus } from 'lucide-react';
import { fetchProperties, fetchPostCovers } from '../../services/api';
import { coverGroups } from '../../utils/postCoverMural';
import SearchInput from '../SearchInput';
import Band, { BandTitle } from '../ui/Band';
import Button from '../ui/Button';
import { EmptyState, LoadingState } from '../ui/FeedbackState';
import useCoverAssets from './coverAssets';
import CoverTile from './CoverTile';

const STEP = 12;
const GROUPS = [
  { id: 'outdated', title: 'O valor mudou', text: 'A capa foi feita com outro preço. Abra, confira e baixe de novo.' },
  { id: 'ready', title: 'Capas guardadas', text: 'Abra para mudar, baixar em outro formato ou fazer um carrossel.' },
  { id: 'missing', title: 'Ainda sem capa', text: 'À venda e sem nenhuma capa guardada. A arte já vem montada com o cadastro.' },
];

function Group({ group, items, assets }) {
  const [shown, setShown] = useState(STEP);
  if (!items.length) return null;
  const alert = group.id === 'outdated';
  return <section aria-labelledby={`mural-${group.id}`} className="mural-group" data-alert={alert || undefined}>
    <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h2 id={`mural-${group.id}`} className="text-lg font-semibold tracking-[-0.01em] text-slate-900 font-wide">{group.title} <span className="text-sm font-normal tabular-nums text-slate-500 [font-stretch:100%]">{items.length}</span></h2>
      <p className="text-sm text-slate-600">{group.text}</p>
    </div>
    <ul className="mural-wall">
      {items.slice(0, shown).map(({ property, cover }) => <CoverTile key={property.id} property={property} cover={cover} outdated={alert} assets={assets} />)}
    </ul>
    {items.length > shown && <Button variant="secondary" onClick={() => setShown(count => count + STEP * 2)} className="mt-5">Mostrar mais {Math.min(STEP * 2, items.length - shown)}</Button>}
  </section>;
}

/** Todas as capas na parede: as que o preço deixou para trás, as guardadas e os imóveis sem capa. */
export default function CoverMural() {
  const assets = useCoverAssets();
  const [query, setQuery] = useState('');
  const [data, setData] = useState({ status: 'loading', properties: [], covers: [], error: '' });
  const load = useCallback(() => Promise.all([fetchProperties(), fetchPostCovers()])
    .then(([properties, covers]) => setData({ status: 'ready', properties, covers, error: '' }))
    .catch(error => setData({ status: 'error', properties: [], covers: [], error: error.message || 'Não foi possível carregar as capas.' })), []);
  useEffect(() => { load(); }, [load]);
  const groups = useMemo(() => coverGroups(data.properties, data.covers, query), [data, query]);
  const empty = GROUPS.every(group => !groups[group.id].length);
  const retry = () => { setData(current => ({ ...current, status: 'loading' })); load(); };

  return <div className="min-h-full">
    <Band tabs={<BandTitle title="Capas de post" description="A arte de cada imóvel, pronta para o Instagram e o WhatsApp" />}
      actions={<>
        <SearchInput label="Buscar imóvel" placeholder="Código, bairro ou cidade" value={query} onChange={setQuery} onClear={() => setQuery('')} className="max-lg:flex-1 lg:w-72" />
        <Link to="/capa-post?avulsa=1" title="Uma capa sem imóvel cadastrado, com fotos do computador" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-marca-200 px-4 text-sm font-semibold text-marca-800 transition-colors hover:bg-marca-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-sm:w-11 max-sm:px-0 max-sm:justify-center"><Plus size={18} aria-hidden="true" /><span className="max-sm:sr-only">Capa avulsa</span></Link>
      </>} />
    <div className="mx-auto max-w-[1600px] space-y-10 px-3 py-6 lg:px-7 lg:py-8 compact:px-4">
      {data.status === 'loading' && <LoadingState label="Carregando as capas…" />}
      {data.status === 'error' && <EmptyState icon={CloudOff} title="As capas não carregaram" description={data.error} action={<Button onClick={retry}>Tentar de novo</Button>} />}
      {data.status === 'ready' && GROUPS.map(group => <Group key={`${group.id}-${query}`} group={group} items={groups[group.id]} assets={assets} />)}
      {data.status === 'ready' && empty && <EmptyState icon={ImageOff} title={query ? `Nenhum imóvel com “${query}”` : 'Nenhum imóvel à venda'} description={query ? 'Busque pelo código, pelo bairro ou pela cidade.' : 'Cadastre um imóvel ou faça uma capa avulsa.'} />}
    </div>
  </div>;
}

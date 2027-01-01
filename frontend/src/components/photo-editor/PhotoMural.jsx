import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CloudOff, ImageOff, ImagePlus } from 'lucide-react';
import { fetchPhotoDesks, fetchProperties } from '../../services/api';
import usePropertyCover from '../../hooks/usePropertyCover';
import { handFiles } from '../../hooks/usePhotoStart';
import { isPhotoFile } from '../../hooks/usePhotoSession';
import { useToast } from '../../hooks/useToast';
import { deskGroups } from '../../utils/photoMural';
import SearchInput from '../SearchInput';
import Band, { BandTitle } from '../ui/Band';
import Button from '../ui/Button';
import { EmptyState, LoadingState } from '../ui/FeedbackState';

const STEP = 10;
const GROUPS = [
  { id: 'edited', title: 'Últimos ajustes', text: 'Alguém já mexeu nestas fotos. Abra para continuar.' },
  { id: 'redo', title: 'Fotos para refazer', text: 'Pequenas, muito escuras ou estouradas: o realce não resolve.' },
  { id: 'fresh', title: 'Ainda não abertos', text: 'Abra a mesa: as fotos são tratadas sozinhas.' },
  { id: 'automatic', title: 'No automático', text: 'Fotos conferidas e sem nada para refazer.' },
  { id: 'folderless', title: 'Sem pasta de fotos', text: 'Ligue a pasta do Drive no cadastro do imóvel, ou traga as fotos do computador.' },
];
const MAX_TICKS = 36;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// Um traço por foto: pronta, a que o realce corrige e a que precisa ser feita de novo.
function Ticks({ desk }) {
  const total = desk.ok + desk.fix + desk.redo;
  const scale = Math.min(1, MAX_TICKS / total);
  const grades = ['ok', 'fix', 'redo'].flatMap(grade => Array.from({ length: desk[grade] ? Math.max(1, Math.round(desk[grade] * scale)) : 0 }, (_, index) => <i key={`${grade}${index}`} data-grade={grade} />));
  return <span className="pack-ticks" aria-hidden="true">{grades}</span>;
}

function Pack({ property, desk, group }) {
  const { ref, url, onError } = usePropertyCover(property);
  const total = desk ? desk.ok + desk.fix + desk.redo : 0;
  const to = group === 'folderless' ? `/properties-map?property=${property.id}` : `/editor-fotos?imovel=${property.id}`;
  return <li className="min-w-0">
    <Link to={to} className="pack group">
      <span ref={ref} className="pack-photo" data-empty={!url || undefined}><span>{url ? <img src={url} alt="" loading="lazy" decoding="async" onError={onError} /> : <ImageOff size={22} aria-hidden="true" />}</span></span>
      <span className="mt-2 block truncate text-sm font-semibold text-slate-900 group-hover:text-primary">{property.neighborhood || property.title}</span>
      <span className="block truncate text-[13px] leading-5 text-slate-500">{[property.code, property.city].filter(Boolean).join(', ')}</span>
      {total > 0 && <span className="mt-1.5 block"><Ticks desk={desk} /></span>}
      {total > 0 && <span className="mt-1 block text-[13px] leading-5 text-slate-500">{plural(total, 'foto', 'fotos')}
        {desk.redo ? <>, <span className="font-semibold text-amber-700">{desk.redo} para refazer</span></> : desk.edited ? `, ${desk.edited} com ajuste${desk.updatedAt ? ` em ${new Date(desk.updatedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : ''}` : ''}</span>}
    </Link>
  </li>;
}

function Group({ group, items }) {
  const [shown, setShown] = useState(STEP);
  if (!items.length) return null;
  return <section aria-labelledby={`photos-${group.id}`}>
    <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h2 id={`photos-${group.id}`} className="text-lg font-semibold tracking-[-0.01em] text-slate-900 font-wide">{group.title} <span className="text-sm font-normal tabular-nums text-slate-500 [font-stretch:100%]">{items.length}</span></h2>
      <p className="text-sm text-slate-600">{group.text}</p>
    </div>
    <ul className="pack-wall">{items.slice(0, shown).map(({ property, desk }) => <Pack key={property.id} property={property} desk={desk} group={group.id} />)}</ul>
    {items.length > shown && <Button variant="secondary" className="mt-5" onClick={() => setShown(count => count + STEP * 2)}>Mostrar mais {Math.min(STEP * 2, items.length - shown)}</Button>}
  </section>;
}

/** A entrada do editor: os imóveis pelo estado das fotos, e as fotos avulsas do computador. */
export default function PhotoMural() {
  const navigate = useNavigate();
  const notify = useToast();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [over, setOver] = useState(false);
  const [data, setData] = useState({ status: 'loading', properties: [], desks: [], error: '' });
  const load = useCallback(() => Promise.all([fetchProperties(), fetchPhotoDesks()])
    .then(([properties, desks]) => setData({ status: 'ready', properties, desks, error: '' }))
    .catch(error => setData({ status: 'error', properties: [], desks: [], error: error.message || 'Não foi possível carregar os imóveis.' })), []);
  useEffect(() => { load(); }, [load]);
  const groups = useMemo(() => deskGroups(data.properties, data.desks, query), [data, query]);
  const empty = GROUPS.every(group => !groups[group.id].length);
  const openLoose = list => {
    const files = [...(list || [])].filter(isPhotoFile);
    if (!files.length) { notify.error('Escolha fotos em JPG, PNG ou WebP.'); return; }
    handFiles(files);
    navigate('/editor-fotos?avulsas=1');
  };

  return <div className={`min-h-full ${over ? 'photo-drop' : ''}`} onDragOver={event => { if (event.dataTransfer?.types?.includes('Files')) { event.preventDefault(); setOver(true); } }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(false); }} onDrop={event => { event.preventDefault(); setOver(false); openLoose(event.dataTransfer?.files); }}>
    <Band tabs={<BandTitle title="Editor de fotos" description="As fotos do anúncio clareadas, retas e em ordem" />} actions={<>
      <SearchInput label="Buscar imóvel" placeholder="Código, bairro ou cidade" value={query} onChange={setQuery} onClear={() => setQuery('')} className="max-lg:flex-1 lg:w-72" />
      <Button variant="band" title="Tratar fotos do computador, sem imóvel cadastrado" aria-label="Fotos avulsas" onClick={() => inputRef.current?.click()} className="h-11 max-sm:w-11 max-sm:px-0"><ImagePlus size={18} aria-hidden="true" /><span className="max-sm:hidden">Fotos avulsas</span></Button>
    </>} />
    <input ref={inputRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label="Escolher fotos do computador" onChange={event => { const files = [...event.target.files]; event.target.value = ''; openLoose(files); }} />
    <div className="mx-auto max-w-[1600px] space-y-10 px-3 py-6 lg:px-7 lg:py-8 compact:px-4">
      {data.status === 'loading' && <LoadingState label="Carregando os imóveis…" />}
      {data.status === 'error' && <EmptyState icon={CloudOff} title="Os imóveis não carregaram" description={data.error} action={<Button onClick={() => { setData(now => ({ ...now, status: 'loading' })); load(); }}>Tentar de novo</Button>} />}
      {data.status === 'ready' && GROUPS.map(group => <Group key={`${group.id}-${query}`} group={group} items={groups[group.id]} />)}
      {data.status === 'ready' && empty && <EmptyState icon={ImageOff} title={query ? `Nenhum imóvel com “${query}”` : 'Nenhum imóvel à venda'} description={query ? 'Busque pelo código, pelo bairro ou pela cidade.' : 'Cadastre um imóvel ou abra fotos avulsas.'} />}
    </div>
  </div>;
}

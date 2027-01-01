import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import usePropertyCover from '../../hooks/usePropertyCover';
import { propertyDriveThumbUrl } from '../../services/api';
import { COVER_LAYOUTS, drawPostCover, formatCoverPrice } from '../../utils/postCover';
import { COVER_FORMATS } from '../../utils/postCoverDesign';
import { muralArt } from '../../utils/postCoverMural';
import CoverCanvas from './CoverCanvas';
import { loadImage } from './coverAssets';

const SCALE = .42;
const formatLabel = id => COVER_FORMATS.find(format => format.id === id)?.label || '';

function Art({ property, cover, assets, url, searching = false, onError }) {
  const [photo, setPhoto] = useState({ url: '', image: null });
  useEffect(() => {
    if (!url) return undefined;
    let active = true;
    loadImage(url).then(image => { if (active) setPhoto({ url, image }); }).catch(() => { if (active) onError?.(); });
    return () => { active = false; };
    // onError muda a cada desenho; só o endereço da foto importa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  const image = photo.url === url ? photo.image : null;
  const waiting = !image && (Boolean(url) || searching);
  const { tagImages, font } = assets;
  const draw = useCallback((ctx, scale) => {
    // `font` entra para desenhar de novo quando a fonte chega.
    drawPostCover(ctx, { ...muralArt(property, cover, image), tagImages, font }, { scale });
  }, [property, cover, image, tagImages, font]);
  return <CoverCanvas layout={COVER_LAYOUTS.sq} scale={SCALE} draw={draw} aria-hidden="true" className={`mural-art ${waiting ? 'mural-art-waiting' : ''}`} />;
}

// Com capa guardada, a foto dela; se ela não abrir mais, a do imóvel.
function SavedArt({ cover, ...props }) {
  const [failed, setFailed] = useState(false);
  const id = cover.settings.photos[0];
  return failed || !id ? <PropertyArt cover={cover} {...props} /> : <Art cover={cover} {...props} url={propertyDriveThumbUrl(id)} onError={() => setFailed(true)} />;
}
function PropertyArt(props) {
  const { ref, url, searching, onError } = usePropertyCover(props.property);
  return <span ref={ref} className="block"><Art {...props} url={url} searching={searching} onError={onError} /></span>;
}

const shortDate = value => new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });

export default function CoverTile({ property, cover, outdated = false, assets }) {
  const place = property.neighborhood || property.title;
  const from = cover && (cover.settings.values.preco || formatCoverPrice(cover.settings.propertyPrice));
  const to = formatCoverPrice(property.price);
  return <li className="min-w-0">
    <Link to={`/capa-post?imovel=${property.id}`} className="mural-tile group">
      {cover ? <SavedArt property={property} cover={cover} assets={assets} /> : <PropertyArt property={property} cover={null} assets={assets} />}
      <span className="mt-2.5 block truncate text-sm font-semibold text-slate-900 group-hover:text-primary">{place}</span>
      <span className="block truncate text-[13px] leading-5 text-slate-500">{[property.code, property.city].filter(Boolean).join(', ')}</span>
      {outdated && <span className="block text-[13px] font-semibold leading-5 text-amber-700">De R$ {from} para R$ {to}</span>}
      {cover && !outdated && <span className="block truncate text-[13px] leading-5 text-slate-500">{formatLabel(cover.settings.layoutId)} de {shortDate(cover.updatedAt)}{cover.updatedByName ? `, ${cover.updatedByName.split(' ')[0]}` : ''}</span>}
    </Link>
  </li>;
}

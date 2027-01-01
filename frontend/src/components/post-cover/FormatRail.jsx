import { COVER_FORMATS, layoutOf } from '../../utils/postCoverDesign';
import CoverCanvas from './CoverCanvas';

/** Os formatos lado a lado, cada um com a arte de verdade. */
export default function FormatRail({ value, onChange, drawFor }) {
  return <div role="group" aria-label="Formato" className="format-rail no-scrollbar">
    {COVER_FORMATS.map(({ id, label, size, use }) => <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)} className="format-pick">
      <span className={`format-art ${id === 'ca' ? 'format-art-stack' : ''}`}><CoverCanvas layout={layoutOf(id)} scale={.16} draw={drawFor[id]} aria-hidden="true" /></span>
      <span className="format-text"><b>{label}</b><span>{use}</span><span className="max-lg:hidden">{size}</span></span>
    </button>)}
  </div>;
}

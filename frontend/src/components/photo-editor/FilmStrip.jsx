import { useEffect, useRef } from 'react';

/** As fotos da mesa em uma tira, para ir de uma à outra. */
export default function FilmStrip({ photos, thumbs, numberOf, currentKey, onSelect }) {
  const ref = useRef(null);
  useEffect(() => {
    const row = ref.current, now = row?.querySelector('[aria-current]');
    if (!now) return;
    row.scrollTo?.({ left: now.offsetLeft - (row.clientWidth - now.offsetWidth) / 2 });
  }, [currentKey]);
  if (photos.length < 2) return null;
  return <nav ref={ref} aria-label="Fotos da mesa" className="film relative">
    {photos.map(photo => {
      const number = numberOf(photo.key);
      const url = thumbs[photo.key]?.url || photo.thumbUrl;
      return <button key={photo.key} type="button" aria-current={photo.key === currentKey || undefined} data-out={photo.hidden || undefined} title={photo.room || photo.name} onClick={() => onSelect(photo.key)}
        aria-label={`${number ? `Foto ${number}` : 'Fora do anúncio'}${photo.room ? `, ${photo.room}` : ''}: ${photo.name}`}>
        {url && <img src={url} alt="" draggable="false" loading="lazy" />}{number > 0 && <span className="film-number">{number}</span>}
      </button>;
    })}
  </nav>;
}

import { useEffect, useState } from 'react';
import { pageImage } from '../utils/pdfImages';

const WAITING = { url: '', failed: false };

/** A imagem de uma página, desenhada quando `wanted`. Devolve { url, failed }. */
export default function usePageImage(source, number, width, wanted = true) {
  const key = `${source.id}:${number}@${width}`;
  const [image, setImage] = useState({ key: '', ...WAITING });
  useEffect(() => {
    if (!wanted) return undefined;
    let active = true;
    pageImage(source, number, width).then(url => { if (active) setImage({ key, url, failed: false }); }, () => { if (active) setImage({ key, url: '', failed: true }); });
    return () => { active = false; };
  }, [source, number, width, wanted, key]);
  return image.key === key ? image : WAITING;
}

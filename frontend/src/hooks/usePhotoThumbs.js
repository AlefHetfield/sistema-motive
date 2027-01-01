import { useEffect, useRef, useState } from 'react';

const AT_ONCE = 3;
const REDO_DELAY = 300; // foto já na mesa é refeita só quando a pessoa para de mexer no controle

/**
 * A miniatura de cada foto já tratada, para a mesa e a tira: key → { url, signature, failed }. Refaz a que mudou de ajuste;
 * até ficar pronta, continua a anterior. `original`: as fotos estão saindo sem edição.
 */
export default function usePhotoThumbs({ photos, workers, thumbBlob, aliveRef }, original) {
  const [thumbs, setThumbs] = useState({});
  const jobs = useRef(new Set());
  const latest = useRef(thumbs);
  useEffect(() => { latest.current = thumbs; }, [thumbs]);

  useEffect(() => {
    const due = photos.filter(photo => photo.analysis && photo.settings && !jobs.current.has(photo.key)
      && !(thumbs[photo.key]?.settings === photo.settings && thumbs[photo.key].original === original));
    const run = photo => {
      if (jobs.current.size >= AT_ONCE || jobs.current.has(photo.key)) return;
      jobs.current.add(photo.key);
      const done = { settings: photo.settings, original };
      (async () => {
        try {
          const { blob, signature } = await workers().batch.call('thumb', { blob: await thumbBlob(photo), analysis: photo.analysis, settings: photo.settings, original });
          Object.assign(done, { url: URL.createObjectURL(blob), signature });
        } catch (error) {
          if (error.code === 'closed') done.settings = null; // worker reaberto: tenta de novo
          else done.failed = true;
        }
        jobs.current.delete(photo.key);
        if (!aliveRef.current) { if (done.url) URL.revokeObjectURL(done.url); return; }
        setThumbs(current => {
          const before = current[photo.key];
          return { ...current, [photo.key]: { url: '', signature: before?.signature, ...done } };
        });
        const old = latest.current[photo.key]?.url;
        if (old) setTimeout(() => URL.revokeObjectURL(old), 2000); // a imagem antiga ainda pode estar na tela
      })();
    };
    due.filter(photo => !thumbs[photo.key]).forEach(run);
    const again = due.filter(photo => thumbs[photo.key]);
    if (!again.length) return undefined;
    const timer = setTimeout(() => again.forEach(run), REDO_DELAY);
    return () => clearTimeout(timer);
  }, [photos, thumbs, original, workers, thumbBlob, aliveRef]);
  useEffect(() => () => Object.values(latest.current).forEach(thumb => thumb.url && URL.revokeObjectURL(thumb.url)), []);
  return thumbs;
}

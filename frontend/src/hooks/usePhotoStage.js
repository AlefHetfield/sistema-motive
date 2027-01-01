import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDelayedFlag } from './useDelayedFlag';
import useStageZoom from './useStageZoom';
import { cropRect, photoTransform } from '../utils/photoGeometry';

const PREVIEW_SIDE = 1600; // o tamanho da prévia normal (ver o worker); acima disso, o zoom abre a foto maior
const DETAIL_SIDE = { mobile: 2400, desktop: 3200 };
const CLOSED = { key: '', status: '', error: '', size: null };

// Desenha a foto (ou só o pedaço do corte) no canvas, no tamanho dela.
const drawBitmap = (canvas, bitmap, crop = null) => {
  if (!canvas) return;
  const { x, y, width, height } = cropRect(bitmap.width, bitmap.height, crop);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, x, y, width, height, 0, 0, width, height);
};
const sameLook = (a, b) => a?.key === b.key && a.crop === b.crop && a.rot === b.rot && a.persp === b.persp;

/**
 * A foto aberta: abre no worker, desenha o antes e o depois e refaz o depois a cada ajuste. `whole`: enquanto se enquadra, a
 * foto aparece inteira, sem o corte. `original`: as fotos saem sem edição. Montado uma vez por foto aberta.
 */
export default function usePhotoStage({ session, photo, original, whole, mobile }) {
  const { workers, withSource, ensureAnalysis, photosRef } = session;
  const key = photo.key;
  const [stage, setStage] = useState(CLOSED);
  const [shown, setShown] = useState(null); // como a foto está na tela agora: { key, crop, rot, persp }
  const [detailKey, setDetailKey] = useState(''); // foto aberta também em resolução maior, para o zoom
  const [attempt, setAttempt] = useState(0);
  const [rendering, setRendering] = useState(false);
  const beforeRef = useRef(null);
  const afterRef = useRef(null);
  const boxRef = useRef(null);
  const pinchRef = useRef(false);
  const beforeSource = useRef(null); // { key, bitmap }: a foto aberta sem edição, para refazer o "antes" com o corte
  const loop = useRef({ busy: false, next: null });
  const now = useRef({ key, original, whole });
  useEffect(() => { now.current = { key, original, whole }; });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; beforeSource.current?.bitmap.close(); beforeSource.current = null; }; }, []);

  const ready = stage.key === key && stage.status === 'ready';
  const failed = (stage.key === key && stage.status === 'error') || photo.status === 'error';
  const size = stage.key === key ? stage.size : null;
  const look = shown?.key === key ? shown : null;
  const shownSize = size && look ? cropRect(size.width, size.height, look.crop) : size;
  const zoom = useStageZoom({ boxRef, pinchRef, resetKey: `${key}|${whole ? 'whole' : ''}`, ratio: shownSize ? shownSize.width / shownSize.height : 4 / 3, enabled: ready && !whole });

  useEffect(() => {
    const opened = photosRef.current.find(item => item.key === key);
    if (!opened) return undefined;
    let active = true;
    (async () => {
      await ensureAnalysis(opened);
      const { before } = await withSource(opened, blob => workers().view.call('open', { key, blob }));
      if (!active) { before.close(); return; }
      beforeSource.current?.bitmap.close();
      beforeSource.current = { key, bitmap: before };
      // Até o resultado ficar pronto, o lado do depois mostra a própria foto (e não a anterior), já no corte dela.
      const crop = now.current.original || now.current.whole ? null : photosRef.current.find(item => item.key === key)?.settings?.crop || null;
      drawBitmap(beforeRef.current, before, crop);
      drawBitmap(afterRef.current, before, crop);
      setDetailKey('');
      setShown({ key, crop, rot: 0, persp: 0 });
      setStage({ key, status: 'ready', error: '', size: { width: before.width, height: before.height } });
    })().catch(error => {
      if (active && error.code !== 'closed') setStage({ key, status: 'error', error: error.message || 'Não foi possível abrir a foto.', size: null });
    });
    return () => { active = false; };
  }, [key, attempt, ensureAnalysis, withSource, workers, photosRef]);

  // Enquanto um resultado é gerado, só o pedido mais recente espera (arrastar um controle não enfileira).
  const requestRender = useCallback(job => {
    loop.current.next = job;
    if (loop.current.busy) return;
    loop.current.busy = true;
    (async () => {
      setRendering(true);
      while (loop.current.next) {
        const next = loop.current.next;
        loop.current.next = null;
        try {
          const { after } = await workers().view.call('render', next);
          if (now.current.key === next.key && alive.current) {
            // O antes e o depois mudam juntos, com o mesmo corte.
            const nextLook = { key: next.key, crop: next.original ? null : next.settings.crop, rot: next.original ? 0 : next.settings.adjust.rot, persp: next.original ? 0 : next.settings.adjust.persp };
            if (beforeSource.current?.key === next.key) drawBitmap(beforeRef.current, beforeSource.current.bitmap, nextLook.crop);
            drawBitmap(afterRef.current, after);
            setShown(current => (sameLook(current, nextLook) ? current : nextLook));
          }
          after.close();
        } catch (error) {
          if (!next.detailed && error.code === 'closed' && now.current.key === next.key && alive.current) setAttempt(value => value + 1);
        }
      }
      loop.current.busy = false;
      if (alive.current) setRendering(false);
    })();
  }, [workers]);

  const { analysis, settings } = photo;
  const job = useMemo(() => (analysis && settings ? { key, analysis, settings: whole && settings.crop ? { ...settings, crop: null } : settings, original } : null), [key, analysis, settings, whole, original]);
  useEffect(() => { if (job && ready) requestRender(job); }, [stage, job, ready, requestRender]);

  // De perto (zoom, ou um corte pequeno), a prévia normal fica sem nitidez: a foto abre também em resolução maior, e o
  // resultado é refeito nela quando a pessoa para de mexer.
  const smallCrop = !original && settings?.crop && Math.max(settings.crop.w, settings.crop.h) < 0.7;
  const wantsDetail = ready && !whole && (zoom.view.zoom > 1.2 || Boolean(smallCrop)) && (analysis?.longSide || Infinity) > PREVIEW_SIDE;
  useEffect(() => {
    const opened = wantsDetail && detailKey !== key ? photosRef.current.find(item => item.key === key) : null;
    if (!opened) return undefined;
    let active = true;
    (async () => {
      const { before } = await withSource(opened, blob => workers().view.call('open', { key, blob, detailSide: mobile ? DETAIL_SIDE.mobile : DETAIL_SIDE.desktop }));
      if (!active) { before.close(); return; }
      beforeSource.current?.bitmap.close();
      beforeSource.current = { key, bitmap: before };
      setDetailKey(key);
    })().catch(() => {}); // sem a versão maior, fica a prévia normal
    return () => { active = false; };
  }, [wantsDetail, detailKey, key, mobile, withSource, workers, photosRef]);
  const detailed = wantsDetail && detailKey === key;
  useEffect(() => {
    if (!detailed || !job) return undefined;
    const timer = setTimeout(() => requestRender({ ...job, detailed: true }), 300);
    return () => clearTimeout(timer);
  }, [detailed, job, requestRender]);

  const slow = useDelayedFlag(rendering, 250);
  const transform = useMemo(() => (size && look ? photoTransform({ ...size, rot: look.rot, persp: look.persp, crop: look.crop }) : null), [size, look]);
  return {
    beforeRef, afterRef, boxRef, pinchRef, zoom, ready, failed, error: photo.error || stage.error, size, look, shownSize, transform, busy: ready && slow,
    retry: () => { session.retryPhoto(key); setStage(CLOSED); setAttempt(value => value + 1); },
  };
}

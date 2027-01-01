import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Crop, Droplet, FolderOutput, Maximize, Minus, Plus, SunMedium } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import usePhotoStage from '../../hooks/usePhotoStage';
import { ADJUSTMENTS, changeAdjustment } from '../../utils/photoEnhance';
import { blurFromView, ratioCrop, sanitizeBlurs, sanitizeCrop } from '../../utils/photoGeometry';
import { MAX_HEAL_SIDE, sanitizeHeals, sanitizeLights } from '../../utils/photoRetouch';
import { MAX_ZOOM } from '../../utils/stageZoom';
import AreaOverlay from './AreaOverlay';
import CropOverlay from './CropOverlay';
import FilmStrip from './FilmStrip';
import FramePanel from './FramePanel';
import LightPanel from './LightPanel';
import OutputPanel from './OutputPanel';
import PhotoStage from './PhotoStage';
import PlumbOverlay from './PlumbOverlay';
import RetouchPanel from './RetouchPanel';
import { quietButton } from './classes';
import { RoomPicker } from './parts';
import { retouchTool } from './retouchTools';

const TABS = [
  { id: 'light', label: 'Luz', icon: SunMedium },
  { id: 'frame', label: 'Enquadrar', icon: Crop },
  { id: 'retouch', label: 'Retocar', icon: Droplet },
  { id: 'output', label: 'Saída', icon: FolderOutput },
];
const WHOLE = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });
const ROTATION = ADJUSTMENTS.find(item => item.id === 'rot');
const SANITIZE = { heals: sanitizeHeals, blurs: sanitizeBlurs, lights: sanitizeLights };
const DEFAULT_LIGHT = 0.5;
const sizeText = analysis => (analysis?.longSide ? `${analysis.longSide.toLocaleString('pt-BR')} px no lado maior` : '');

/**
 * Uma foto aberta: o palco, a tira das outras e as quatro abas. `tab`, `onTab`: a aba continua a mesma ao trocar de foto.
 * Montado de novo a cada foto (a página dá a key).
 */
export default function OpenPhoto({ session, photo, photos, thumbs, numberOf, original, watermark, mobile, tab, onTab, compare, onCompare, toolId, onTool, othersCount, onApplyToOthers, onSelect, onRoom, outputProps, fileName }) {
  const notify = useToast();
  const { change, workers, photosRef } = session;
  const { key, settings, analysis } = photo;
  const tool = retouchTool(original ? 'blur' : toolId);
  const framing = tab === 'frame' && !original;
  const retouching = tab === 'retouch';
  const stage = usePhotoStage({ session, photo, original, whole: framing, mobile });
  const { ready, size, look, transform, zoom } = stage;
  const [ratio, setRatio] = useState(settings?.crop?.ratio || 'free');
  const [plumb, setPlumb] = useState(false);
  const [turning, setTurning] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [waiting, setWaiting] = useState(null); // área que está sendo apagada
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!turning) return undefined;
    const stop = () => setTurning(false);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => { window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); };
  }, [turning]);
  const update = useCallback((next, tag = '') => change(key, next, tag), [change, key]);

  // ===== Enquadrar =====
  const aspect = size ? size.width / size.height : analysis?.aspect || 4 / 3;
  const crop = settings?.crop ? { ...settings.crop, ratio } : { ...WHOLE, ratio };
  const setCrop = (next, tag = '') => update(now => ({ ...now, crop: sanitizeCrop(next) }), tag);
  const chooseRatio = id => {
    setRatio(id);
    if (id !== 'free') setCrop(ratioCrop(id, aspect, { x: crop.x + crop.w / 2, y: crop.y + crop.h / 2 }));
    else if (settings.crop) setCrop({ ...settings.crop, ratio: id });
  };
  const turn = degrees => {
    setPlumb(false);
    if (degrees === null) { notify.info('O risco ficou curto. Risque um pedaço maior da parede.'); return; }
    const wanted = Math.round((settings.adjust.rot + degrees) * 10) / 10;
    const rot = Math.min(ROTATION.max, Math.max(ROTATION.min, wanted));
    update(now => changeAdjustment(now, 'rot', rot));
    if (rot !== wanted) notify.warning(`O risco pedia ${Math.abs(wanted).toLocaleString('pt-BR')}°, e a foto gira até ${ROTATION.max}°.`);
  };

  // ===== Retocar =====
  const areas = settings?.[tool.field] || [];
  const setAreas = (change, tag = '') => update(now => ({ ...now, [tool.field]: SANITIZE[tool.field](change(now[tool.field])) }), tag);
  // Apagar: o worker acha na própria foto o pedaço que melhor combina com o que está em volta.
  const erase = async (box, index) => {
    setWaiting(box);
    try {
      const now = photosRef.current.find(item => item.key === key)?.settings || settings;
      const source = await workers().view.call('healSource', { key, box, settings: { ...now, heals: now.heals.filter((_, position) => position < index) } });
      if (alive.current) setAreas(list => { const next = [...list]; next[index] = { ...box, ...source }; return next; });
    } catch {
      if (alive.current) notify.error('Não foi possível apagar aqui. Tente uma área menor.');
    }
    if (alive.current) setWaiting(null);
  };
  const tooBig = box => tool.id === 'heal' && Math.max(box.w, box.h) > MAX_HEAL_SIDE;
  const draw = box => {
    if (areas.length >= tool.max) { notify.info(`Esta foto já tem o máximo de ${tool.max} áreas.`); return; }
    if (tooBig(box)) { notify.info('Marque uma área menor. Apagar funciona em objetos pequenos.'); return; }
    setSelected(areas.length);
    if (tool.id === 'heal') { erase(box, areas.length); return; }
    setAreas(list => [...list, tool.id === 'light' ? { ...box, a: DEFAULT_LIGHT } : box]);
  };
  const move = (index, area) => {
    if (tooBig(area)) return;
    if (tool.id === 'heal') { erase({ x: area.x, y: area.y, w: area.w, h: area.h }, index); return; }
    setAreas(list => list.map((item, position) => (position === index ? area : item)), `${tool.id}-${index}`);
  };
  const removeArea = index => { setSelected(-1); setAreas(list => list.filter((_, position) => position !== index)); };
  const chooseTool = id => { setSelected(-1); onTool(id); };
  const openTab = id => { setPlumb(false); setSelected(-1); onTab(id); };

  const overlay = !ready || !settings ? null
    : framing ? (look?.crop ? null : plumb ? <PlumbOverlay onTurn={turn} /> : <CropOverlay crop={crop} aspect={aspect} grid={turning} onChange={setCrop} />)
      : retouching && transform ? <AreaOverlay key={tool.id} tool={tool} areas={areas} selected={selected} waiting={waiting} transform={transform} pinchRef={stage.pinchRef} onSelect={setSelected} onDraw={draw} onMove={move}
        onSource={(index, source) => setAreas(list => list.map((item, position) => (position === index ? { ...item, ...source } : item)))} onRemove={removeArea} /> : null;
  const mode = original ? 'original' : compare && tab === 'light' ? 'compare' : 'result';
  const number = numberOf(key);
  const plain = <p className="text-sm leading-6 text-slate-600">As fotos estão saindo como vieram, então a luz e o corte não valem. <button type="button" onClick={() => outputProps.onOutput('enhanced')} className="font-semibold text-primary underline">Voltar às realçadas</button></p>;

  return <div className="photo-room">
    <div className="photo-main space-y-3">
      <PhotoStage stage={stage} mode={mode} photoName={photo.room || photo.name} placeholder={(framing ? '' : thumbs[key]?.url) || photo.thumbUrl} watermark={tab === 'output' || (original && !retouching) ? watermark : null}>{overlay}</PhotoStage>
      <div className="photo-tools flex items-center justify-between gap-x-4">
        <div className="flex min-w-0 items-center gap-2">
          <RoomPicker value={photo.room} suggestion={photo.guess} label={photo.room || 'Dar nome ao cômodo'} onPick={onRoom} className={`${quietButton} -ml-2 max-w-[15rem] max-lg:min-h-11`} />
          <p className="min-w-0 truncate text-[13px] text-slate-500 max-sm:hidden" title={photo.name}>{photo.name}{photo.previewOnly ? ', HEIC aberta pela prévia do Drive' : sizeText(analysis) ? `, ${sizeText(analysis)}` : ''}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {tab === 'light' && !original && <button type="button" aria-pressed={compare} onClick={() => onCompare(!compare)} title="Dividir a foto entre o antes e o depois" className={`${quietButton} max-lg:min-h-11 ${compare ? 'bg-slate-200/70' : ''}`}><ArrowLeftRight size={16} aria-hidden="true" />Comparar</button>}
          {!framing && <div role="group" aria-label="Zoom" className="flex items-center max-lg:hidden">
            <button type="button" aria-label="Diminuir o zoom" disabled={!ready || zoom.view.zoom <= 1} onClick={() => zoom.zoomBy(1 / 1.5)} className={quietButton}><Minus size={16} aria-hidden="true" /></button>
            <span className="w-11 text-center text-[13px] tabular-nums text-slate-600">{Math.round(zoom.view.zoom * 100)}%</span>
            <button type="button" aria-label="Aumentar o zoom" disabled={!ready || zoom.view.zoom >= MAX_ZOOM} onClick={() => zoom.zoomBy(1.5)} className={quietButton}><Plus size={16} aria-hidden="true" /></button>
            <button type="button" aria-label="Ver a foto inteira" title="Ver a foto inteira" disabled={!ready || zoom.view.zoom <= 1} onClick={zoom.reset} className={quietButton}><Maximize size={16} aria-hidden="true" /></button>
          </div>}
        </div>
      </div>
      <FilmStrip photos={photos} thumbs={thumbs} numberOf={numberOf} currentKey={key} onSelect={onSelect} />
    </div>
    <section aria-label={`Editar a foto${number ? ` ${number}` : ''}`} className="min-w-0 space-y-5">
      <div role="tablist" aria-label="Editar" className="photo-tabs">
        {TABS.map(({ id, label, icon }) => { const Icon = icon; return <button key={id} id={`photo-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="photo-panel" onClick={() => openTab(id)}><Icon size={18} aria-hidden="true" />{label}</button>; })}
      </div>
      <div id="photo-panel" role="tabpanel" aria-labelledby={`photo-tab-${tab}`}>
        {tab === 'output' ? <OutputPanel {...outputProps}><p className="break-words text-[13px] leading-5 text-slate-600">Esta foto sai como <span className="font-semibold text-slate-900">{fileName}</span></p></OutputPanel>
          : !settings || !analysis ? <p role="status" className="text-sm text-slate-600">{photo.status === 'error' ? 'Abra a foto para editar.' : 'Analisando a foto…'}</p>
            : retouching ? <RetouchPanel tool={tool} onTool={chooseTool} areas={areas} selected={selected} original={original} waiting={Boolean(waiting)} onAdd={() => draw(blurFromView(transform, { x: 0.42, y: 0.43, w: 0.16, h: 0.14 }))}
              onClear={() => { setSelected(-1); setAreas(() => []); }} onStrength={a => setAreas(list => list.map((item, position) => (position === selected ? { ...item, a } : item)), `strength-${selected}`)} />
              : original ? plain
                : tab === 'frame' ? <FramePanel photo={photo} ratio={ratio} onRatio={chooseRatio} onWhole={() => { setRatio('free'); setCrop(null); }} plumb={plumb} onPlumb={() => setPlumb(on => !on)} onTurning={setTurning} onChange={update} />
                  : <LightPanel session={session} photo={photo} ready={ready} othersCount={othersCount} onApplyToOthers={onApplyToOthers} onChange={update} />}
      </div>
    </section>
  </div>;
}

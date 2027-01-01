import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarCheck, CalendarPlus, Check, ChevronRight, Copy, Download, ExternalLink, FolderOpen, Globe2, ImagePlus, Loader2, MapPinned, Megaphone, Pencil, Plus, Star, Trash2, WandSparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import useMobileLayout from '../../hooks/useMobileLayout';
import usePropertyPhotos from '../../hooks/usePropertyPhotos';
import PropertyEngineeringSummary from '../engineering/PropertyEngineeringSummary';
import Button from '../ui/Button';
import StatusBadge from '../ui/StatusBadge';
import useDialog from '../ui/useDialog';
import PhotoDownloadMenu from './PhotoDownloadMenu';
import PropertyLeads from './PropertyLeads';
import PropertyMetric from './PropertyMetric';
import PropertyPhotoHealth from './PropertyPhotoHealth';
import PropertyPhotoViewer from './PropertyPhotoViewer';
import { hasCoordinates } from '../../utils/propertyMapView';
import { propertyAddressLines, propertyAvailability, propertyMapsUrl, propertyMetrics, propertySubtitle } from '../../utils/propertyDisplay';
import { listingUrl, photoFolderUrl, propertyName, propertyPrice, propertyShareText } from '../../utils/propertyShare';
import { LAND_CONFIGURATION_RANGES, propertyLandConfiguration } from '../../utils/landConfiguration';

// Avisos embaixo, no centro: em cima ficariam sobre os botões da galeria e da ficha.
const TOAST = { position: 'bottom-center' };
const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';
const iconButton = `flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-slate-100 disabled:opacity-50 lg:h-10 lg:w-10 ${focusRing}`;
const linkRow = `flex min-h-11 w-full items-center gap-3 rounded-lg text-left text-sm font-medium text-slate-700 transition-colors hover:text-primary lg:min-h-10 ${focusRing}`;

const formatWhatsapp = value => {
  const digits = String(value || '').replace(/\D/g, '');
  const local = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return value || '';
};
const copyText = async (text, success) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(success, TOAST);
  } catch {
    toast.error('Não foi possível copiar. Tente novamente.', TOAST);
  }
};

function Fold({ title, open, children }) {
  return <details open={open} className="group">
    <summary className={`flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-3 text-sm font-semibold text-slate-800 hover:text-primary [&::-webkit-details-marker]:hidden ${focusRing}`}><span>{title}</span><ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" aria-hidden="true" /></summary>
    <div className="pb-4 text-sm leading-6 text-slate-600">{children}</div>
  </details>;
}
const DataRow = ({ label, children }) => <div className="flex items-center justify-between gap-3 py-1"><span className="text-slate-500">{label}</span><span className="text-right font-semibold text-slate-800">{children}</span></div>;

// Celular: as fotos passam com o dedo.
function PhotoCarousel({ photos, onOpen, onPhotoError }) {
  const [index, setIndex] = useState(0);
  const shown = Math.min(index, photos.length - 1);
  return <div className="relative bg-slate-100">
    <div className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto" onScroll={event => setIndex(Math.round(event.currentTarget.scrollLeft / (event.currentTarget.clientWidth || 1)))}>
      {photos.map((photo, position) => <button key={photo.id} type="button" onClick={() => onOpen(position)} aria-label={`Ampliar foto ${position + 1} de ${photos.length}`} className="aspect-[4/3] w-full shrink-0 snap-center">
        <img src={photo.url} alt="" loading={position < 2 ? 'eager' : 'lazy'} decoding="async" onError={() => onPhotoError(photo.id)} className="h-full w-full object-cover" />
      </button>)}
    </div>
    {photos.length > 1 && <span className="pointer-events-none absolute bottom-3 right-3 rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs font-semibold tabular-nums text-[#fff]">{shown + 1} de {photos.length}</span>}
  </div>;
}

// Computador: a primeira foto inteira na largura e as outras em pares, rolando ao lado dos dados.
function PhotoWall({ photos, onOpen, onPhotoError }) {
  return <div className="grid grid-cols-2 gap-2">
    {photos.map((photo, position) => <button key={photo.id} type="button" onClick={() => onOpen(position)} aria-label={`Ampliar foto ${position + 1} de ${photos.length}`}
      className={`group/photo overflow-hidden rounded-lg bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${photos.length === 1 ? 'col-span-2' : position === 0 ? 'col-span-2 aspect-[3/2]' : photos.length % 2 === 0 && position === photos.length - 1 ? 'col-span-2 aspect-[3/2]' : 'aspect-[4/3]'}`}>
      <img src={photo.url} alt="" loading={position < 3 ? 'eager' : 'lazy'} decoding="async" onError={() => onPhotoError(photo.id)} className={photos.length === 1 ? 'h-auto w-full' : 'h-full w-full object-cover'} />
    </button>)}
  </div>;
}

/**
 * Ficha do imóvel, sobre a página: fotos de um lado, dados e ações do outro. `active` some com ela, sem perder o que
 * estava aberto, enquanto outra janela (edição, exclusão) está na frente. As fotos ampliadas são uma camada da página.
 */
export default function PropertySheet({ property, active, picked, isFavoriteUpdating, canManageEngineerings, engineeringRevision, viewingPhotos, onViewPhotos, onClosePhotos, onClose, onEdit, onDelete, onToggleFavorite, onTogglePick, onShowOnMap, onOpenEngineering, onCreateEngineering }) {
  const mobile = useMobileLayout();
  // A agenda é só de administradores e assistentes; corretores não veem "Agendar visita".
  const { user } = useAuth();
  const canUseAgenda = ['ADM', 'ASSISTENTE'].includes(user?.role);
  const dialogRef = useRef(null);
  const titleId = useId();
  const [viewerIndex, setViewerIndex] = useState(0);
  const title = propertyName(property);
  const { gallery, driveGallery, isLoadingPhotos, photoFailed, photoDownload, downloadAllPhotos, downloadSinglePhoto, downloadAllHint, downloadOptions, photoDownloadLabel, photoEditorHref, photoHealth } = usePropertyPhotos(property, { title, toastOptions: TOAST });
  useDialog(dialogRef, { open: active, onClose });

  if (!active) return null;
  const address = propertyAddressLines(property);
  const mapsUrl = propertyMapsUrl(property);
  const availability = propertyAvailability(property.lastAvailabilityCheck);
  const metrics = propertyMetrics(property);
  const land = propertyLandConfiguration(property);
  const subtitle = propertySubtitle(property);
  const listing = listingUrl(property);
  const favoriteLabel = property.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos';

  const header = <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 py-1.5 pl-4 pr-2 lg:pl-5">
    {property.code
      ? <button type="button" onClick={() => copyText(property.code, `Código ${property.code} copiado.`)} title="Copiar código" aria-label={`Copiar código ${property.code}`} className={`-ml-1.5 inline-flex min-h-10 min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-primary ${focusRing}`}><span className="truncate">{property.code}</span><Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></button>
      : <span className="text-sm font-semibold text-slate-600">Imóvel</span>}
    <div className="flex shrink-0 items-center">
      <button type="button" onClick={() => onToggleFavorite(property)} disabled={isFavoriteUpdating} aria-label={favoriteLabel} title={favoriteLabel} className={`${iconButton} ${property.isFavorite ? 'text-primary' : 'text-slate-500 hover:text-primary'}`}><Star className="h-[18px] w-[18px]" fill={property.isFavorite ? 'currentColor' : 'none'} aria-hidden="true" /></button>
      <button type="button" onClick={onEdit} aria-label="Editar imóvel" title="Editar imóvel" className={`${iconButton} text-slate-500 hover:text-primary`}><Pencil className="h-4 w-4" aria-hidden="true" /></button>
      {photoFolderUrl(property) && <a href={photoFolderUrl(property)} target="_blank" rel="noreferrer" aria-label="Abrir a pasta de fotos" title="Abrir a pasta de fotos" className={`${iconButton} text-slate-500 hover:text-primary`}><FolderOpen className="h-4 w-4" aria-hidden="true" /></a>}
      {listing && <a href={listing} target="_blank" rel="noreferrer" aria-label="Abrir anúncio no site" title="Abrir anúncio no site" className={`${iconButton} text-slate-500 hover:text-primary`}><Globe2 className="h-4 w-4" aria-hidden="true" /></a>}
      <button type="button" onClick={onClose} aria-label="Fechar ficha do imóvel" title="Fechar" className={`${iconButton} text-slate-500 hover:text-slate-800`}><X className="h-5 w-5" aria-hidden="true" /></button>
    </div>
  </header>;

  const photoActions = driveGallery.length > 0 && <PhotoDownloadMenu options={downloadOptions} onDownload={downloadAllPhotos} disabled={Boolean(photoDownload)} label={downloadAllHint} title={downloadAllHint}
    buttonClassName={`inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-primary hover:underline disabled:cursor-progress ${focusRing}`}>
    {photoDownload ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
    <span aria-hidden="true">{photoDownload ? `${photoDownload.done} de ${photoDownload.total}` : 'Baixar fotos'}</span>
    <span className="sr-only" aria-live="polite">{photoDownload ? photoDownloadLabel : ''}</span>
  </PhotoDownloadMenu>;
  const openPhoto = position => { setViewerIndex(position); onViewPhotos(); };
  const noPhotos = <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-slate-600">
    {isLoadingPhotos ? <><Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />Carregando as fotos…</> : <><p>Este imóvel está sem foto.</p><Button variant="secondary" onClick={onEdit}>Incluir foto ou pasta do Drive</Button></>}
  </div>;
  const photoBar = <div className="flex min-h-10 items-center justify-between gap-3 text-sm text-slate-600">
    <p>{gallery.length === 1 ? '1 foto' : `${gallery.length} fotos`}{isLoadingPhotos && ', carregando as do Drive…'}</p>
    {photoActions || (!isLoadingPhotos && listing && <a href={listing} target="_blank" rel="noreferrer" className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 font-semibold text-primary hover:underline ${focusRing}`}>Ver as outras no anúncio<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a>)}
  </div>;

  const body = <div className="px-4 pb-5 pt-4 lg:px-5">
    <p className="font-display text-[28px] font-semibold leading-8 tabular-nums text-slate-900">{propertyPrice(property)}</p>
    <h2 id={titleId} className="mt-1.5 break-words text-base font-semibold leading-6 text-slate-900">{title}</h2>
    {subtitle && <p className="text-sm text-slate-600">{subtitle}</p>}
    <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <StatusBadge status={property.status} />
      <span title={availability.title} className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${availability.stale ? 'text-amber-700' : 'text-emerald-700'}`}>{availability.stale ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <CalendarCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{availability.label}</span>
    </div>
    <div className="mt-4 grid divide-x divide-slate-100 border-y border-slate-100" style={{ gridTemplateColumns: `repeat(${Math.min(metrics.length, 5)}, minmax(0, 1fr))` }}>
      {metrics.map(metric => <PropertyMetric key={metric.label} {...metric} />)}
    </div>
    <div className="mt-4 break-words text-sm leading-6">
      {address.street ? <p className="text-slate-800">{address.street}</p> : <p className="text-slate-500">Endereço não informado</p>}
      {address.area && <p className="text-slate-600">{address.area}</p>}
      <div className="flex flex-wrap gap-x-4">
        {hasCoordinates(property) && <button type="button" onClick={() => onShowOnMap(property)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg font-semibold text-primary hover:underline ${focusRing}`}><MapPinned className="h-4 w-4" aria-hidden="true" />Ver no mapa</button>}
        {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer" className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg font-semibold text-primary hover:underline ${focusRing}`}>Abrir no Google Maps<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a>}
      </div>
    </div>
    <div className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
      <PropertyLeads property={property} showOwner={user?.role === 'ADM'} />
      {property.description && <Fold title="Descrição do anúncio" open><p className="whitespace-pre-wrap break-words">{property.description}</p></Fold>}
      {canManageEngineerings && <PropertyEngineeringSummary property={property} onOpen={onOpenEngineering} onCreate={onCreateEngineering} revision={engineeringRevision} active={active} />}
      {(land || property.captador) && <Fold title="Outros dados" open>
        {land && <DataRow label="Configuração do terreno">{land}, {LAND_CONFIGURATION_RANGES[land]}</DataRow>}
        {property.captador && <DataRow label="Captador">{property.captador}</DataRow>}
      </Fold>}
      {(property.ownerName || property.ownerWhatsapp) && <Fold title="Dados do proprietário">
        {property.ownerName && <DataRow label="Nome">{property.ownerName}</DataRow>}
        {property.ownerWhatsapp && <DataRow label="WhatsApp"><button type="button" onClick={() => copyText(formatWhatsapp(property.ownerWhatsapp), 'Contato do proprietário copiado.')} title="Copiar contato" className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg text-primary hover:underline ${focusRing}`}>{formatWhatsapp(property.ownerWhatsapp)}<Copy className="h-3.5 w-3.5" aria-hidden="true" /></button></DataRow>}
      </Fold>}
      {property.additionalInformation && <Fold title="Informações complementares"><p className="whitespace-pre-wrap break-words">{property.additionalInformation}</p></Fold>}
      <div className="py-2">
        <PropertyPhotoHealth health={photoHealth} editorHref={photoEditorHref?.()} className="my-2" />
        <Link to={`/tasks?view=social&newProperty=${property.id}`} aria-label="Criar publicação deste imóvel" className={linkRow}><Megaphone className="h-4 w-4" aria-hidden="true" />Publicar</Link>
        <Link to={`/capa-post?imovel=${property.id}`} aria-label="Gerar capa de post deste imóvel" className={linkRow}><ImagePlus className="h-4 w-4" aria-hidden="true" />Gerar capa de post</Link>
        {photoEditorHref && <Link to={photoEditorHref()} aria-label="Editar as fotos deste imóvel" className={linkRow}><WandSparkles className="h-4 w-4" aria-hidden="true" />Editar fotos</Link>}
      </div>
      <div className="pt-2"><button type="button" onClick={onDelete} className={`${linkRow} !text-red-600 hover:underline`}><Trash2 className="h-4 w-4" aria-hidden="true" />Excluir imóvel</button></div>
    </div>
  </div>;

  const footer = <footer className="mobile-safe-bottom flex shrink-0 items-center gap-2 border-t border-slate-100 bg-white px-4 pt-3 lg:px-5 lg:pb-3">
    {canUseAgenda && <Link to={`/agenda?newProperty=${property.id}`} className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-3 text-sm font-semibold text-white transition-colors hover:bg-primary-hover ${focusRing}`}><CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />Agendar visita</Link>}
    <Button variant={picked ? 'primarySoft' : 'secondary'} aria-pressed={picked} onClick={() => onTogglePick(property.id)} title={picked ? 'Tirar dos separados' : 'Separar para o cliente'} className={`h-11 px-3 ${canUseAgenda ? '' : 'flex-1'}`}>{picked ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}{picked ? 'Separado' : 'Separar'}</Button>
    <Button variant="secondary" onClick={() => copyText(propertyShareText(property), 'Resumo copiado. É só colar no WhatsApp do cliente.')} title="Copiar resumo para enviar ao cliente" aria-label="Copiar resumo para enviar ao cliente" className={`h-11 px-3 ${canUseAgenda ? '' : 'flex-1'}`}><Copy className="h-4 w-4" aria-hidden="true" />{mobile && canUseAgenda ? null : 'Copiar resumo'}</Button>
  </footer>;

  return createPortal(<>
    <button type="button" tabIndex={-1} onClick={onClose} aria-label="Fechar ficha" className="fixed inset-0 z-[90] bg-gray-950/50" />
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-[90] m-auto flex min-h-0 overflow-hidden bg-white shadow-xl max-lg:flex-col lg:inset-5 lg:max-h-[940px] lg:max-w-[1360px] lg:rounded-2xl">
      {mobile ? <>
        {header}
        <div role="region" aria-label="Informações do imóvel" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none">
          {gallery.length ? <><PhotoCarousel photos={gallery} onOpen={openPhoto} onPhotoError={photoFailed} /><div className="border-b border-slate-100 pl-4 pr-2">{photoBar}</div></> : <div className="bg-slate-100">{noPhotos}</div>}
          {body}
        </div>
        {footer}
      </> : <>
        <div role="region" aria-label="Fotos do imóvel" tabIndex={0} className="thin-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-slate-100 p-3 pt-1.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40">
          {gallery.length ? <>{photoBar}<PhotoWall photos={gallery} onOpen={openPhoto} onPhotoError={photoFailed} /></> : noPhotos}
        </div>
        <div className="flex w-[430px] shrink-0 flex-col xl:w-[460px] compact:w-[400px]">
          {header}
          <div role="region" aria-label="Informações do imóvel" tabIndex={0} className="thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40">{body}</div>
          {footer}
        </div>
      </>}
    </section>
    {viewingPhotos && gallery.length > 0 && <PropertyPhotoViewer photos={gallery} index={Math.min(viewerIndex, gallery.length - 1)} onIndexChange={setViewerIndex} onPhotoError={photoFailed} onClose={onClosePhotos}
      onDownloadPhoto={downloadSinglePhoto} onDownloadAll={driveGallery.length ? downloadAllPhotos : undefined} downloadOptions={downloadOptions} downloadAllCount={driveGallery.length} downloadAllHint={downloadAllHint} downloadProgress={photoDownload} photoEditorHref={photoEditorHref} />}
  </>, document.body);
}

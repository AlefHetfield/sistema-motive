import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarCheck, Copy, Download, ExternalLink, FolderOpen, Globe, ImageIcon, Images, LoaderCircle, MapPin, MapPinned, WandSparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { fetchPropertyDetails } from '../../services/api';
import usePropertyPhotos from '../../hooks/usePropertyPhotos';
import PhotoDownloadMenu from './PhotoDownloadMenu';
import PropertyPhotoHealth from './PropertyPhotoHealth';
import StatusBadge from '../ui/StatusBadge';
import PropertyMetric from './PropertyMetric';
import PropertyPhotoViewer from './PropertyPhotoViewer';
import { LAND_CONFIGURATION_RANGES, propertyLandConfiguration } from '../../utils/landConfiguration';
import { photoSourceNames } from '../../utils/photoSource';
import { cleanPropertyTitle, informed, propertyAddressLines, propertyAvailability, propertyCardTitle, propertyMapsUrl, propertyMetrics, propertySubtitle } from '../../utils/propertyDisplay';

// Avisos embaixo, no centro, como no mapa: em cima cobririam o fechar da janela.
const TOAST = { position: 'bottom-center' };
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const filled = value => informed(value) && String(value).trim() !== '';
const safeUrl = value => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
};
const isDriveLink = url => { try { const host = new URL(url).hostname.toLowerCase(); return host === 'drive.google.com' || host.endsWith('.drive.google.com'); } catch { return false; } };
const whatsapp = value => {
  if (!filled(value)) return '';
  const digits = String(value).replace(/\D/g, '');
  const local = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  return String(value);
};

function Section({ title, action, children }) {
  return <section aria-label={title} className="border-t border-slate-100 pt-5">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      {action}
    </div>
    {children}
  </section>;
}

// Só as linhas preenchidas: nada de "Não informado" ocupando espaço.
function InfoList({ rows }) {
  return <dl className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
    {rows.map(({ label, value }) => <div key={label} className="grid gap-0.5 px-3.5 py-2.5 text-sm sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 select-text break-words font-semibold text-slate-800">
        {value}
      </dd>
    </div>)}
  </dl>;
}

const filledRows = rows => rows.filter(row => row && filled(row.value));

function CopyButton({ onClick, children }) {
  return <button type="button" onClick={onClick} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-primary transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"><Copy size={14} aria-hidden="true" />{children}</button>;
}

// No celular os botões preenchem a linha em que caem; no computador ficam do tamanho do texto.
const linkButtonClass = 'inline-flex min-h-10 grow items-center justify-center gap-2 whitespace-nowrap rounded-xl sm:grow-0 border border-slate-200 bg-white px-3.5 text-sm font-semibold text-primary transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30';

function LinkButton({ href, icon, children }) {
  const Icon = icon;
  return <a href={href} target="_blank" rel="noopener noreferrer" className={linkButtonClass}>
    <Icon size={16} aria-hidden="true" className="shrink-0" />{children}<ExternalLink size={13} aria-hidden="true" className="shrink-0 text-slate-400" /><span className="sr-only"> (abre em nova aba)</span>
  </a>;
}

export default function PropertyDetailsModal({ propertyId, onClose }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const closeRef = useRef(onClose);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState({ propertyId, attempt: 0, property: null, error: '' });
  const [photosOpen, setPhotosOpen] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const photosOpenRef = useRef(false);
  const current = response.propertyId === propertyId && response.attempt === attempt;
  const property = current ? response.property : null;
  const error = current ? response.error : '';
  const loading = !property && !error;
  const { gallery, driveGallery, isLoadingPhotos, photoFailed, photoDownload, downloadAllPhotos, downloadSinglePhoto, downloadAllHint, downloadOptions, photoDownloadLabel, photoEditorHref, photoHealth } = usePropertyPhotos(property, { toastOptions: TOAST });

  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => { photosOpenRef.current = photosOpen; }, [photosOpen]);

  useEffect(() => {
    const controller = new AbortController();
    fetchPropertyDetails(propertyId, { signal: controller.signal })
      .then(result => {
        if (!controller.signal.aborted) setResponse({ propertyId, attempt, property: result, error: '' });
      })
      .catch(reason => {
        if (!controller.signal.aborted) setResponse({ propertyId, attempt, property: null, error: reason.message || 'Não foi possível carregar os dados do imóvel.' });
      });
    return () => controller.abort();
  }, [propertyId, attempt]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus({ preventScroll: true });
    const handleKeyDown = event => {
      // With the photo gallery open, Escape and Tab belong to it: Escape closes only the gallery.
      if (photosOpenRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      // This dialog can open above TaskEditor, whose document listener also traps focus.
      event.stopImmediatePropagation();
      const dialog = dialogRef.current;
      const nodes = dialog?.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
      if (!nodes?.length) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (!dialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  const cover = gallery[0];
  const openPhotos = () => { setPhotoIndex(0); setPhotosOpen(true); };
  const copyText = async (text, success) => {
    try {
      await navigator.clipboard.writeText(text.trim());
      toast.success(success, TOAST);
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.', TOAST);
    }
  };

  let details = null;
  if (property) {
    const displayTitle = cleanPropertyTitle(property.title) || propertyCardTitle(property);
    const subtitle = propertySubtitle(property);
    const availability = propertyAvailability(property.lastAvailabilityCheck);
    const addressLines = propertyAddressLines(property);
    // A janela tem espaço para todas as métricas; as sem valor ficam de fora.
    const metrics = propertyMetrics(property, { withBathrooms: true }).filter(metric => informed(metric.value));
    const landConfiguration = ['Casa', 'Sobrado'].includes(property.propertyType) ? propertyLandConfiguration(property) : null;
    const otherRows = filledRows([
      landConfiguration && { label: 'Configuração do terreno', value: `${landConfiguration} · ${LAND_CONFIGURATION_RANGES[landConfiguration]}` },
      { label: 'Captador', value: property.captador },
    ]);
    const ownerRows = filledRows([{ label: 'Nome', value: property.ownerName }, { label: 'WhatsApp', value: whatsapp(property.ownerWhatsapp) }]);
    // Alguns cadastros têm o link da pasta do Drive no campo do anúncio: ele vira a pasta de fotos, não o anúncio.
    const listingUrl = safeUrl(property.sourceUrl);
    const siteUrl = isDriveLink(listingUrl) ? '' : listingUrl;
    const driveUrl = safeUrl(property.driveFolderUrl) || (isDriveLink(listingUrl) ? listingUrl : '');
    // Sem coordenadas nem rua, o Maps só acharia o bairro: o botão fica de fora.
    const mapsUrl = (informed(property.latitude) && informed(property.longitude)) || addressLines.street ? propertyMapsUrl(property) : '';
    details = {
      header: <>
        {(property.code || subtitle) && <p className="text-xs font-semibold text-slate-500">
          {property.code && <span className="font-bold text-primary">{property.code}</span>}{property.code && subtitle && <span aria-hidden="true"> · </span>}{subtitle}
        </p>}
        <h2 id={titleId} title={property.title || undefined} className="mt-0.5 break-words text-xl font-bold leading-7 text-slate-900">{displayTitle}</h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="text-lg font-bold leading-6 text-primary">{property.price ? currency.format(property.price) : 'Valor sob consulta'}</p>
          {property.status && <StatusBadge status={property.status} />}
        </div>
      </>,
      body: <>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          {cover ? <button type="button" onClick={openPhotos} aria-label={gallery.length > 1 ? `Ver as ${gallery.length} fotos do imóvel` : 'Ampliar a foto do imóvel'} className="relative block h-[clamp(170px,34dvh,320px)] w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40">
            <img src={cover.url} alt={`Foto do imóvel ${displayTitle}`} className="h-full w-full object-cover" onError={() => photoFailed(cover.id)} />
            <span aria-hidden="true" className="absolute right-3 top-3 inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm"><Images size={14} />{gallery.length > 1 ? `Ver ${gallery.length} fotos` : 'Ampliar foto'}</span>
          </button> : <div className={`flex items-center justify-center gap-2 px-4 text-sm text-slate-400 ${isLoadingPhotos ? 'h-[clamp(170px,34dvh,320px)]' : 'min-h-20'}`}>
            {isLoadingPhotos ? <><LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin" />Carregando fotos…</> : <><ImageIcon size={20} aria-hidden="true" />Nenhuma foto disponível</>}
          </div>}
        </div>
        <PropertyPhotoHealth health={photoHealth} editorHref={photoEditorHref?.()} newTab />

        {/* Antes de usar o imóvel: indisponível ou com a disponibilidade vencida aparece como aviso. */}
        {property.status === 'Indisponível'
          ? <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-700"><AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />Imóvel indisponível. Confirme com o proprietário antes de usar este imóvel.</p>
          : availability.stale
            ? <p title={availability.title} className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800"><AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" /><span><strong className="font-semibold">{availability.label}.</strong> Confirme com o proprietário se ainda está disponível.</span></p>
            : <p title={availability.title} className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700"><CalendarCheck size={16} aria-hidden="true" className="shrink-0" />{availability.label}</p>}

        {(addressLines.street || addressLines.area) && <div className="flex gap-2 text-sm leading-5">
          <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-slate-400" />
          <div className="min-w-0 select-text break-words">
            {addressLines.street && <p className="text-slate-700">{addressLines.street}</p>}
            {addressLines.area && <p className="text-slate-500">{addressLines.area}</p>}
          </div>
        </div>}

        {/* Só a largura das métricas: uma ou duas não se esticam pela janela; ao quebrar a linha, preenchem a largura. */}
        {metrics.length > 0 && <div aria-label="Características" role="group" className="flex w-fit max-w-full flex-wrap gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200">
          {metrics.map(metric => <div key={metric.label} className="min-w-[6.5rem] flex-1 bg-white"><PropertyMetric {...metric} /></div>)}
        </div>}

        {(siteUrl || driveUrl || mapsUrl) && <nav aria-label="Links do imóvel" className="flex flex-wrap gap-2">
          {siteUrl && <LinkButton href={siteUrl} icon={Globe}>Anúncio no site</LinkButton>}
          {driveUrl && <LinkButton href={driveUrl} icon={FolderOpen}>{photoSourceNames(driveUrl).link}</LinkButton>}
          {mapsUrl && <LinkButton href={mapsUrl} icon={MapPinned}>Google Maps</LinkButton>}
        </nav>}

        {otherRows.length > 0 && <Section title="Outros dados"><InfoList rows={otherRows} /></Section>}
        {filled(property.description) && <Section title="Descrição" action={<CopyButton onClick={() => copyText(property.description, 'Descrição copiada.')}>Copiar descrição</CopyButton>}>
          <p className="select-text whitespace-pre-line break-words text-sm leading-6 text-slate-700">{property.description.trim()}</p>
        </Section>}
        {filled(property.additionalInformation) && <Section title="Informações complementares" action={<CopyButton onClick={() => copyText(property.additionalInformation, 'Informações complementares copiadas.')}>Copiar informações</CopyButton>}>
          <p className="select-text whitespace-pre-line break-words text-sm leading-6 text-slate-700">{property.additionalInformation.trim()}</p>
        </Section>}
        {ownerRows.length > 0 && <Section title="Proprietário"><InfoList rows={ownerRows} /></Section>}
      </>,
    };
  }

  return createPortal(
    <div className="mobile-safe-overlay fixed inset-0 z-[90] flex h-full items-center justify-center overflow-hidden bg-slate-950/40 p-3 backdrop-blur-[2px] sm:p-6">
      <button type="button" tabIndex={-1} onClick={onClose} aria-label="Fechar visualização do imóvel" className="absolute inset-0" />
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="relative flex h-full min-h-0 w-full min-w-0 max-w-4xl max-h-[900px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">{details?.header || <><p className="text-xs font-bold uppercase tracking-[0.15em] text-primary">Consulta do imóvel</p><h2 id={titleId} className="mt-1 text-xl font-bold text-slate-900">Dados do imóvel</h2></>}</div>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Fechar dados do imóvel" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"><X size={20} /></button>
        </header>
        <div className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6" aria-busy={loading}>
          {loading && <p role="status" className="flex min-h-40 items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin" />Carregando dados do imóvel…</p>}
          {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"><p>{error}</p><button type="button" onClick={() => setAttempt(value => value + 1)} className="mt-3 rounded-lg font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300">Tentar novamente</button></div>}
          {details?.body}
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
          {/* The Drive photos of the property in one .zip; the site cover is left out (another address, usually in the folder). */}
          {/* The photo editor opens in another tab: this window can sit above a task being edited, which would be lost. */}
          {property?.driveFolderUrl ? <div className="flex min-w-0 flex-wrap items-center gap-2"><PhotoDownloadMenu options={downloadOptions} onDownload={downloadAllPhotos} side="top" align="left" className="min-w-0"
            disabled={isLoadingPhotos || Boolean(photoDownload) || !driveGallery.length} title={driveGallery.length ? downloadAllHint : undefined}
            buttonClassName="inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-primary transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-default disabled:text-slate-500 disabled:hover:bg-white">
            {isLoadingPhotos || photoDownload ? <LoaderCircle size={16} aria-hidden="true" className="shrink-0 motion-safe:animate-spin" /> : <Download size={16} aria-hidden="true" className="shrink-0" />}
            <span className="truncate">{isLoadingPhotos ? 'Buscando fotos…' : photoDownload ? photoDownloadLabel : driveGallery.length ? `Baixar fotos (${driveGallery.length})` : `Sem fotos ${photoSourceNames(property.driveFolderUrl).inPlace}`}</span>
          </PhotoDownloadMenu>
          {photoEditorHref && <Link to={photoEditorHref()} target="_blank" rel="noopener" title="Clarear, corrigir a cor e endireitar as fotos (abre em outra aba)"
            className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-primary transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
            <WandSparkles size={16} aria-hidden="true" className="shrink-0" /><span className="truncate">Editar fotos</span><span className="sr-only"> (abre em outra aba)</span>
          </Link>}</div> : <span />}
          <span className="sr-only" aria-live="polite">{photoDownload ? photoDownloadLabel : ''}</span>
          <button type="button" onClick={onClose} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2">Fechar</button>
        </footer>
      </section>
      {photosOpen && <PropertyPhotoViewer photos={gallery} index={photoIndex} onIndexChange={setPhotoIndex} onPhotoError={photoFailed} onClose={() => setPhotosOpen(false)}
        onDownloadPhoto={downloadSinglePhoto} onDownloadAll={driveGallery.length ? downloadAllPhotos : undefined} downloadOptions={downloadOptions} downloadAllCount={driveGallery.length} downloadAllHint={downloadAllHint} downloadProgress={photoDownload} photoEditorHref={photoEditorHref} photoEditorNewTab />}
    </div>,
    document.body,
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Copy, Expand, Focus, MapPin, MapPinned, Minus, Plus, Shrink } from 'lucide-react';
import { toast } from 'sonner';
import { googleMapsIsConfigured, loadGoogleMaps } from '../../lib/googleMaps';
import { groupDrawing, groupTitle, locatedAddressDrawing, markerDrawing, markerTitle } from './propertyMarkers';
import { hasCoordinates, isInArea } from '../../utils/propertyMapView';
import { groupProperties, groupView, openingView, pixelInMap, uncoverShift } from '../../utils/propertyMapCamera';
import { useTheme } from '../../context/ThemeContext';
import { propertyMapThemeOptions } from './propertyMapTheme';

const START_ZOOM = 12;

const markerIcons = new Map();
const markerIcon = ({ key, svg, width, height, x, y }) => {
  if (!markerIcons.has(key)) markerIcons.set(key, {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new window.google.maps.Size(width, height),
    anchor: new window.google.maps.Point(x, y),
  });
  return markerIcons.get(key);
};

// Os pins mudam com o zoom. De longe eles se amontoam (na região de Sumaré, 9 em cada 10 se sobrepõem), então
// viram grupos por cidade; aproximando, pontos, depois os ícones do My Maps e, bem perto, o preço.
const markerTier = zoom => (zoom >= 17 ? 'prices' : zoom >= 16 ? 'icons' : zoom >= 15 ? 'icons-sm' : zoom >= 14 ? 'dots' : 'groups');

const fitToProperties = (map, mapped) => {
  if (mapped.length === 1) {
    map.setCenter({ lat: Number(mapped[0].latitude), lng: Number(mapped[0].longitude) });
    map.setZoom(16);
  } else if (mapped.length > 1) {
    const bounds = new window.google.maps.LatLngBounds();
    mapped.forEach(property => bounds.extend({ lat: Number(property.latitude), lng: Number(property.longitude) }));
    map.fitBounds(bounds, 60);
  }
};

function MapControlButton({ label, onClick, pressed, children }) {
  return <button type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={pressed} className="flex h-10 w-10 items-center justify-center text-gray-600 transition hover:bg-gray-50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40">{children}</button>;
}

// placeFilter: busca e cidade (levam o mapa até o resultado). attributeFilter: os outros filtros (o mapa fica no bairro).
// focusPoint: ponto para onde ir uma vez, como o imóvel recém-cadastrado.
// onAreaChange: recebe a área visível, ou null enquanto o mapa ainda vai se enquadrar.
export default function PropertyMap({ properties, selectedPropertyId, hoveredPropertyId, locatedAddress, placeFilter = '', attributeFilter = '', focusPoint = null, fitRequest = 0, onAreaChange, onSelect, onHover, onCreateAtLocation, expanded = false, onToggleExpanded }) {
  const { resolvedTheme } = useTheme();
  const mapThemeRef = useRef(resolvedTheme);
  const wrapperRef = useRef(null);
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const locatedMarkerRef = useRef(null);
  const cameraRef = useRef({ fitted: false, propertiesKey: '', placeFilter: '', attributeFilter: '', focusPoint: null, locatedAddress: null });
  const areaRef = useRef(null);
  // Enquadramento que espera o mapa aparecer na tela: 'opening', 'all' ou ''.
  const pendingFitRef = useRef('');
  // Vista de abertura, enquanto ninguém mexe no mapa (só quando ela deixa algum imóvel de fora).
  const openingRef = useRef(null);
  // Imóvel recém-selecionado que ainda falta tirar de trás da ficha, e se o mapa está indo até um ponto pedido.
  const uncoverRef = useRef(null);
  const travellingRef = useRef(false);
  const onAreaChangeRef = useRef(onAreaChange);
  const onSelectRef = useRef(onSelect);
  const onHoverRef = useRef(onHover);
  const onCreateAtLocationRef = useRef(onCreateAtLocation);
  const [mapError, setMapError] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [zoom, setZoom] = useState(START_ZOOM);
  const zoomTier = markerTier(zoom);
  const mapped = useMemo(() => properties.filter(hasCoordinates), [properties]);
  const groups = useMemo(() => zoomTier === 'groups' ? groupProperties(mapped, zoom).filter(group => group.items.length > 1) : [], [mapped, zoom, zoomTier]);
  const groupedIds = useMemo(() => new Set(groups.flatMap(group => group.items.map(property => property.id))), [groups]);
  const mappedRef = useRef(mapped);

  const reportArea = useCallback(area => {
    areaRef.current = area;
    onAreaChangeRef.current?.(area);
  }, []);
  const isVisible = () => containerRef.current?.clientWidth > 0;
  const mapSize = () => ({ width: containerRef.current?.clientWidth || 0, height: containerRef.current?.clientHeight || 0 });
  // Escondido (lista do celular, outra aba), o Google não sabe enquadrar: espera o mapa aparecer.
  // Na abertura, um ou outro imóvel isolado pode ficar de fora para o mapa começar mais perto.
  const fitAll = useCallback((opening = false) => {
    const map = mapRef.current;
    if (!map || !mappedRef.current.length) return;
    reportArea(null);
    openingRef.current = null;
    pendingFitRef.current = isVisible() ? '' : opening ? 'opening' : 'all';
    if (pendingFitRef.current) return;
    const view = opening ? openingView(mappedRef.current, mapSize()) : null;
    if (!view?.leftOut) {
      fitToProperties(map, mappedRef.current);
      return;
    }
    openingRef.current = view;
    map.setCenter(view.center);
    map.setZoom(view.zoom);
  }, [reportArea]);

  // A ficha do imóvel fica por cima do mapa: se cobrir o pin, o mapa anda o mínimo para ele aparecer.
  // Com o mapa ainda se movendo, espera ele parar (evento idle).
  const uncoverSelected = useCallback(() => {
    const map = mapRef.current;
    const property = mappedRef.current.find(item => item.id === uncoverRef.current);
    if (!map || !property || !areaRef.current || travellingRef.current || !isVisible()) return;
    // Aberto por link e fora da vista de abertura: mostra todos, para o pin aparecer.
    if (openingRef.current && !isInArea(property, areaRef.current)) {
      fitAll();
      return;
    }
    uncoverRef.current = null;
    const panel = document.querySelector('[data-map-panel]');
    if (!panel || panel.getAttribute('aria-modal')) return;
    const center = map.getCenter();
    const pin = pixelInMap(property, { lat: center.lat(), lng: center.lng() }, map.getZoom(), mapSize());
    const shift = uncoverShift(pin, containerRef.current.getBoundingClientRect(), panel.getBoundingClientRect());
    if (shift) map.panBy(shift.x, shift.y);
  }, [fitAll]);

  useEffect(() => {
    mapThemeRef.current = resolvedTheme;
    if (mapRef.current) mapRef.current.setOptions(propertyMapThemeOptions(resolvedTheme));
  }, [resolvedTheme, mapReady]);

  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onHoverRef.current = onHover; }, [onHover]);
  useEffect(() => { onAreaChangeRef.current = onAreaChange; }, [onAreaChange]);
  useEffect(() => { mappedRef.current = mapped; }, [mapped]);
  useEffect(() => { onCreateAtLocationRef.current = onCreateAtLocation; }, [onCreateAtLocation]);

  useEffect(() => {
    if (!googleMapsIsConfigured || !containerRef.current || mapRef.current) return undefined;
    let active = true;
    loadGoogleMaps()
      .then(maps => {
        if (!active || !containerRef.current) return;
        mapRef.current = new maps.Map(containerRef.current, {
          center: { lat: -22.8219, lng: -47.2668 },
          zoom: START_ZOOM,
          mapTypeId: 'roadmap',
          mapTypeControl: false,
          // Zoom, enquadrar e tela cheia são botões próprios (no visual do sistema); o Street View continua.
          zoomControl: false,
          cameraControl: false,
          fullscreenControl: false,
          streetViewControl: true,
          gestureHandling: 'greedy',
          clickableIcons: false,
          ...propertyMapThemeOptions(mapThemeRef.current),
        });
        mapRef.current.addListener('click', () => {
          setContextMenu(null);
          onSelectRef.current(null);
        });
        mapRef.current.addListener('dragstart', () => setContextMenu(null));
        mapRef.current.addListener('idle', () => {
          const bounds = isVisible() && !pendingFitRef.current && mapRef.current?.getBounds();
          if (!bounds) return;
          const [northEast, southWest, center] = [bounds.getNorthEast(), bounds.getSouthWest(), mapRef.current.getCenter()];
          const opening = openingRef.current;
          if (opening && (mapRef.current.getZoom() !== opening.zoom || Math.abs(center.lat() - opening.center.lat) > 1e-5 || Math.abs(center.lng() - opening.center.lng) > 1e-5)) openingRef.current = null;
          travellingRef.current = false;
          reportArea({ north: northEast.lat(), east: northEast.lng(), south: southWest.lat(), west: southWest.lng(), opening: Boolean(openingRef.current) });
          uncoverSelected();
        });
        mapRef.current.addListener('zoom_changed', () => {
          setContextMenu(null);
          setZoom(Math.round(mapRef.current?.getZoom() ?? START_ZOOM));
        });
        mapRef.current.addListener('contextmenu', event => {
          if (!event.latLng || !wrapperRef.current) return;
          const bounds = wrapperRef.current.getBoundingClientRect();
          const clientX = Number(event.domEvent?.clientX);
          const clientY = Number(event.domEvent?.clientY);
          const menuWidth = 230;
          const menuHeight = 112;
          const x = Number.isFinite(clientX) ? clientX - bounds.left : bounds.width / 2;
          const y = Number.isFinite(clientY) ? clientY - bounds.top : bounds.height / 2;
          setContextMenu({
            x: Math.max(8, Math.min(x, bounds.width - menuWidth - 8)),
            y: Math.max(8, Math.min(y, bounds.height - menuHeight - 8)),
            latitude: event.latLng.lat(),
            longitude: event.latLng.lng(),
          });
        });
        setMapReady(true);
      })
      .catch(error => active && setMapError(error.message));
    return () => { active = false; };
  }, [reportArea, uncoverSelected]);

  useEffect(() => {
    if (!mapReady || !containerRef.current) return;
    const observer = new ResizeObserver(entries => {
      if (!entries[0]?.contentRect.width || !entries[0]?.contentRect.height) return;
      const map = mapRef.current;
      const center = map?.getCenter();
      window.google?.maps?.event.trigger(map, 'resize');
      if (pendingFitRef.current) fitAll(pendingFitRef.current === 'opening');
      else if (center) map.setCenter(center);
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [fitAll, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.google?.maps) return;
    markersRef.current.forEach(({ marker }) => marker.setMap(null));

    // Nascem escondidos: o efeito de destaque, logo abaixo, dá o desenho e mostra quem não está em um grupo.
    markersRef.current = mapped.map(property => {
      const marker = new window.google.maps.Marker({
        map,
        position: { lat: Number(property.latitude), lng: Number(property.longitude) },
        title: markerTitle(property),
        visible: false,
        optimized: true,
      });
      marker.addListener('click', () => onSelectRef.current(property));
      marker.addListener('mouseover', () => onHoverRef.current?.(property.id));
      marker.addListener('mouseout', () => onHoverRef.current?.(null));
      return { marker, property };
    });
  }, [mapReady, mapped]);

  useEffect(() => {
    if (!mapReady) return undefined;
    const markers = groups.map(group => {
      const marker = new window.google.maps.Marker({
        map: mapRef.current,
        position: group.position,
        title: groupTitle(group),
        icon: markerIcon(groupDrawing(group)),
        zIndex: 600 + group.items.length,
        optimized: true,
      });
      marker.addListener('click', () => {
        const view = groupView(group.items, mapSize(), mapRef.current.getZoom());
        mapRef.current.setCenter(view.center);
        mapRef.current.setZoom(view.zoom);
      });
      return marker;
    });
    return () => markers.forEach(marker => marker.setMap(null));
  }, [groups, mapReady]);

  // Só busca, cidade ou um ponto pedido movem o mapa. Cadastrar, editar, favoritar e os outros filtros deixam
  // o mapa onde está; a exceção é um filtro que não deixa nenhum resultado na área visível.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const last = cameraRef.current;
    const propertiesKey = mapped.map(property => property.id).sort().join('|');
    const resultsChanged = propertiesKey !== last.propertiesKey;
    const placeChanged = placeFilter !== last.placeFilter;
    const attributeChanged = attributeFilter !== last.attributeFilter;
    const goToPoint = focusPoint && focusPoint !== last.focusPoint;
    const goToAddress = locatedAddress && locatedAddress !== last.locatedAddress;
    const nothingInView = !areaRef.current || !mapped.some(property => isInArea(property, areaRef.current));
    cameraRef.current = { fitted: last.fitted || mapped.length > 0, propertiesKey, placeFilter, attributeFilter, focusPoint, locatedAddress };

    if (goToPoint) {
      pendingFitRef.current = '';
      if (!isVisible()) reportArea(null);
      const [center, target] = [map.getCenter(), { lat: Number(focusPoint.latitude), lng: Number(focusPoint.longitude) }];
      // Já no lugar, o mapa não se mexe e não avisa que parou.
      travellingRef.current = (map.getZoom() || 0) < 16 || Math.abs(center.lat() - target.lat) > 1e-6 || Math.abs(center.lng() - target.lng) > 1e-6;
      map.panTo(target);
      if ((map.getZoom() || 0) < 16) map.setZoom(16);
    } else if (goToAddress) {
      pendingFitRef.current = '';
    } else if (mapped.length && (!last.fitted || (resultsChanged && (placeChanged || (attributeChanged && nothingInView))))) {
      fitAll(!last.fitted);
    }
  }, [attributeFilter, fitAll, focusPoint, locatedAddress, mapReady, mapped, placeFilter, reportArea]);

  useEffect(() => {
    uncoverRef.current = selectedPropertyId ?? null;
    uncoverSelected();
  }, [selectedPropertyId, uncoverSelected]);

  // Também roda depois de recriar os pins (properties), para aplicar destaque e zoom atuais.
  // Dentro de um grupo o pin some, menos o do imóvel em destaque.
  useEffect(() => {
    if (!mapReady) return;
    markersRef.current.forEach(entry => {
      const { marker, property } = entry;
      const selected = property.id === selectedPropertyId;
      const hovered = property.id === hoveredPropertyId;
      // Passar o mouse muda no máximo dois pins: os outros ficam como estão, sem redesenhar.
      const visible = selected || hovered || !groupedIds.has(property.id);
      const appliedKey = `${selected}|${hovered}|${zoomTier}|${visible}`;
      if (entry.appliedKey === appliedKey) return;
      entry.appliedKey = appliedKey;
      if (visible) {
        marker.setIcon(markerIcon(markerDrawing(property, { selected, hovered, tier: zoomTier })));
        marker.setZIndex(selected ? 2000 : hovered ? 1500 : property.isFavorite ? 500 : undefined);
      }
      marker.setVisible(visible);
    });
  }, [groupedIds, hoveredPropertyId, mapReady, properties, selectedPropertyId, zoomTier]);

  useEffect(() => {
    locatedMarkerRef.current?.setMap(null);
    locatedMarkerRef.current = null;
    if (!mapReady || !locatedAddress || !mapRef.current) return;
    const position = { lat: Number(locatedAddress.latitude), lng: Number(locatedAddress.longitude) };
    if (!Number.isFinite(position.lat) || !Number.isFinite(position.lng)) return;
    locatedMarkerRef.current = new window.google.maps.Marker({
      map: mapRef.current,
      position,
      title: locatedAddress.formattedAddress || locatedAddress.address || 'Endereço localizado',
      icon: markerIcon(locatedAddressDrawing()),
      zIndex: 2000,
      optimized: true,
    });
    mapRef.current.panTo(position);
    if ((mapRef.current.getZoom() || 0) < 17) mapRef.current.setZoom(17);
  }, [locatedAddress, mapReady]);

  useEffect(() => { if (fitRequest) fitAll(); }, [fitAll, fitRequest]);

  const createAtLocation = () => {
    if (!contextMenu) return;
    const location = { latitude: contextMenu.latitude, longitude: contextMenu.longitude };
    setContextMenu(null);
    onCreateAtLocationRef.current?.(location);
  };

  const zoomBy = delta => {
    const map = mapRef.current;
    if (map) map.setZoom((map.getZoom() ?? START_ZOOM) + delta);
  };
  const showAllProperties = () => {
    setContextMenu(null);
    fitAll();
  };

  const copyCoordinates = async () => {
    if (!contextMenu) return;
    const coordinates = `${contextMenu.latitude.toFixed(6)}, ${contextMenu.longitude.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(coordinates);
      toast.success('Coordenadas copiadas.');
      setContextMenu(null);
    } catch {
      toast.error('Não foi possível copiar as coordenadas.');
    }
  };

  if (!googleMapsIsConfigured || mapError) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 p-6">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><MapPinned className="h-7 w-7" /></span>
          <h2 className="mt-4 text-lg font-bold text-gray-900">Mapa aguardando configuração</h2>
          <p className="mt-2 text-sm leading-6 text-gray-500">Cadastros, filtros e importações já funcionam. Para visualizar os pins, configure <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">VITE_GOOGLE_MAPS_API_KEY</code> no frontend.</p>
          {mapError && <p className="mt-3 flex items-center justify-center gap-2 text-xs text-red-600"><AlertTriangle className="h-4 w-4" />{mapError}</p>}
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative h-full min-h-0 w-full" onContextMenu={event => event.preventDefault()}>
      <div ref={containerRef} data-theme-surface="paper" className="absolute inset-0" aria-label="Mapa dos imóveis" />
      {mapReady && <div role="group" aria-label="Controles do mapa" className="absolute bottom-[76px] right-2.5 z-10 flex flex-col gap-2">
        <div className="hidden flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg sm:flex">
          <MapControlButton label="Aproximar" onClick={() => zoomBy(1)}><Plus className="h-[18px] w-[18px]" /></MapControlButton>
          <span className="h-px bg-gray-200" aria-hidden="true" />
          <MapControlButton label="Afastar" onClick={() => zoomBy(-1)}><Minus className="h-[18px] w-[18px]" /></MapControlButton>
        </div>
        <div className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
          <MapControlButton label="Ver todos os imóveis" onClick={showAllProperties}><Focus className="h-[18px] w-[18px]" /></MapControlButton>
          {onToggleExpanded && <><span className="h-px bg-gray-200" aria-hidden="true" /><MapControlButton label={expanded ? 'Sair da tela cheia' : 'Tela cheia'} pressed={expanded} onClick={onToggleExpanded}>{expanded ? <Shrink className="h-[18px] w-[18px]" /> : <Expand className="h-[18px] w-[18px]" />}</MapControlButton></>}
        </div>
      </div>}
      {contextMenu && (
        <div className="absolute z-30 w-[230px] overflow-hidden rounded-xl border border-gray-200 bg-white p-1.5 shadow-2xl" style={{ left: contextMenu.x, top: contextMenu.y }} role="menu">
          <button type="button" onClick={createAtLocation} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-bold text-gray-800 hover:bg-primary/10 hover:text-primary" role="menuitem">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Plus className="h-4 w-4" /></span>
            Cadastrar imóvel aqui
          </button>
          <button type="button" onClick={copyCoordinates} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-gray-600 hover:bg-gray-50" role="menuitem">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500"><Copy className="h-4 w-4" /></span>
            <span><span className="block">Copiar coordenadas</span><span className="mt-0.5 block text-[10px] font-normal text-gray-400"><MapPin className="mr-1 inline h-3 w-3" />{contextMenu.latitude.toFixed(5)}, {contextMenu.longitude.toFixed(5)}</span></span>
          </button>
        </div>
      )}
    </div>
  );
}

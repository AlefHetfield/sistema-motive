import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Copy, Expand, Focus, MapPin, MapPinned, Minus, Plus, Shrink } from 'lucide-react';
import { toast } from 'sonner';
import { googleMapsIsConfigured, loadGoogleMaps } from '../../lib/googleMaps';
import { propertyMarkerColor } from './propertyConstants';
import { hasCoordinates, isInArea } from '../../utils/propertyMapView';
import { useTheme } from '../../context/ThemeContext';
import { propertyMapThemeOptions } from './propertyMapTheme';

const markerIcons = new Map();
const priceFormatter = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const MY_MAPS_ICON_ROOT = '/map-icons/mymaps';

const normalizePropertyType = value => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLocaleLowerCase('pt-BR');

const propertyTypeFamily = propertyType => {
  const type = normalizePropertyType(propertyType);
  if (type === 'apartamento' || type === 'comercial') return 'building';
  if (type === 'lote' || type === 'terreno') return 'land';
  return 'house';
};

const MY_MAPS_CITY_ICONS = {
  sumare: { building: 5, house: 6, land: 7 },
  'nova odessa': { building: 14, house: 8, land: 13 },
  hortolandia: { building: 9, house: 11, land: 10 },
  americana: { building: 15, house: 15, land: 15 },
  paulinia: { building: 18, house: 17, land: 16 },
  campinas: { building: 12, house: 12, land: 12 },
  'monte mor': { building: 19, house: 19, land: 19 },
};

const MY_MAPS_FALLBACK_ICONS = { building: 18, house: 17, land: 16 };
const MY_MAPS_STATUS_ICONS = {
  'Com engenharia': 'engineering',
  'Em negociação': 'negotiation',
  'Indisponível': 'unavailable',
  'Confirmando disponibilidade': 'confirming',
};

const myMapsMarkerAsset = property => {
  const family = propertyTypeFamily(property.propertyType);
  const statusDirectory = MY_MAPS_STATUS_ICONS[property.status];
  if (statusDirectory) return `${MY_MAPS_ICON_ROOT}/status/${statusDirectory}/${family}.png`;
  const city = String(property.city || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR');
  const iconNumber = (MY_MAPS_CITY_ICONS[city] || MY_MAPS_FALLBACK_ICONS)[family];
  return `${MY_MAPS_ICON_ROOT}/icon-${iconNumber}.png`;
};

const markerGlyph = (propertyType, foreground = '#ffffff', detail = '#64748b') => {
  const type = normalizePropertyType(propertyType);
  if (type === 'apartamento') {
    return `<rect x="14" y="10" width="20" height="27" rx="2" fill="${foreground}"/><path fill="${detail}" d="M18 15h4v4h-4zm8 0h4v4h-4zm-8 7h4v4h-4zm8 0h4v4h-4zm-8 7h4v4h-4zm8 0h4v8h-4z"/>`;
  }
  if (type === 'lote' || type === 'terreno') {
    return `<path d="m12 30 8-17 17 5-8 17Z" fill="none" stroke="${foreground}" stroke-width="3" stroke-linejoin="round"/><path d="m20 13 9 22M16 22l17 5" fill="none" stroke="${foreground}" stroke-width="2" opacity=".8"/>`;
  }
  if (type === 'comercial') {
    return `<path fill="${foreground}" d="M12 18h24l-3-7H15Zm2 3h20v16H14Z"/><path fill="${detail}" d="M19 27h10v10H19Z"/><path d="M12 18c0 3 2 5 5 5 2 0 4-1 5-3 1 2 3 3 5 3 3 0 5-2 5-5" fill="none" stroke="${detail}" stroke-width="2"/>`;
  }
  if (type === 'chacara') {
    return `<path fill="${foreground}" d="M22 29h4v9h-4zM24 9c-6 0-10 5-8 10-4 2-3 9 2 10h12c5-1 6-8 2-10 2-5-2-10-8-10Z"/>`;
  }
  if (type === 'localizacao') {
    return `<circle cx="24" cy="22" r="9" fill="none" stroke="${foreground}" stroke-width="3"/><circle cx="24" cy="22" r="3.5" fill="${foreground}"/>`;
  }
  return `<path fill="${foreground}" d="m14 21 10-8 10 8v11H27v-7h-6v7h-7Z"/>`;
};

const cachedIcon = (cacheKey, build) => {
  if (!markerIcons.has(cacheKey)) markerIcons.set(cacheKey, build());
  return markerIcons.get(cacheKey);
};

const svgIcon = (svg, width, height, anchorX, anchorY) => ({
  url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
  scaledSize: new window.google.maps.Size(width, height),
  anchor: new window.google.maps.Point(anchorX, anchorY),
});

const myMapsIcon = (property, size) => {
  const asset = myMapsMarkerAsset(property);
  return cachedIcon(`mymaps:${asset}:${size}`, () => ({
    url: asset,
    scaledSize: new window.google.maps.Size(size, size),
    anchor: new window.google.maps.Point(size / 2, size),
  }));
};

// Os pins mudam com o zoom. De longe, os ícones se amontoam (na região de Sumaré, 9 em cada 10 se sobrepõem),
// então viram pontos; aproximando, voltam os ícones do My Maps; bem perto, aparece o preço.
const markerTier = zoom => (zoom >= 17 ? 'prices' : zoom >= 16 ? 'icons' : zoom >= 15 ? 'icons-sm' : 'dots');

const starPath = (cx, cy, outer) => `${Array.from({ length: 10 }, (_, index) => {
  const radius = index % 2 ? outer * 0.48 : outer;
  const angle = -Math.PI / 2 + index * Math.PI / 5;
  return `${index ? 'L' : 'M'}${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`;
}).join('')}Z`;

// Ponto na cor do pin (status ou cidade); favorito vira estrela. A imagem é maior que o desenho para facilitar o clique.
const DOT_BOX = 22;
const dotMarkerIcon = property => {
  const color = propertyMarkerColor(property);
  const favorite = Boolean(property.isFavorite);
  return cachedIcon(`dot:${color}:${favorite}`, () => {
    const center = DOT_BOX / 2;
    const shape = favorite
      ? `<path d="${starPath(center, center, 10.5)}" fill="none" stroke="rgba(15,23,42,.35)" stroke-width="1.5" stroke-linejoin="round"/><path d="${starPath(center, center, 9.5)}" fill="${color}" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>`
      : `<circle cx="${center}" cy="${center}" r="8" fill="rgba(15,23,42,.3)"/><circle cx="${center}" cy="${center}" r="6.5" fill="${color}" stroke="#ffffff" stroke-width="2"/>`;
    return svgIcon(`<svg xmlns="http://www.w3.org/2000/svg" width="${DOT_BOX}" height="${DOT_BOX}" viewBox="0 0 ${DOT_BOX} ${DOT_BOX}">${shape}</svg>`, DOT_BOX, DOT_BOX, center, center);
  });
};

// Imóvel sem preço em destaque quando o mapa está em pontos: o ponto cresce no mesmo lugar.
const activeDotIcon = property => {
  const color = propertyMarkerColor(property);
  return cachedIcon(`dot-active:${color}`, () => svgIcon(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="${color}" opacity=".25"/><circle cx="16" cy="16" r="9" fill="${color}" stroke="#ffffff" stroke-width="3"/></svg>`, 32, 32, 16, 16));
};

// Etiqueta de preço compacta, para o zoom mais próximo.
const compactPriceIcon = property => {
  const price = Number(property.price);
  if (!Number.isFinite(price) || price <= 0) return null;
  const color = propertyMarkerColor(property);
  const label = priceFormatter.format(price);
  const favorite = Boolean(property.isFavorite);
  return cachedIcon(`compact:${color}:${label}:${favorite}`, () => {
    const favoriteSpace = favorite ? 14 : 0;
    const width = Math.ceil(label.length * 6.6 + 34 + favoriteSpace);
    const height = 32;
    const textCenter = (22 + width - 10 - favoriteSpace) / 2;
    const star = favorite ? `<path d="${starPath(width - 15, 13, 5.5)}" fill="#f59e0b"/>` : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><filter id="shadow" x="-10%" y="-20%" width="120%" height="160%"><feDropShadow dx="0" dy="1" stdDeviation="1.2" flood-color="#0f172a" flood-opacity=".25"/></filter></defs><path filter="url(#shadow)" fill="#ffffff" stroke="${color}" stroke-width="1.5" d="M13 2H${width - 13}a11 11 0 0 1 0 22H${width / 2 + 5}l-5 6-5-6H13a11 11 0 0 1 0-22Z"/><circle cx="13" cy="13" r="4.5" fill="${color}" stroke="rgba(15,23,42,.25)" stroke-width=".75"/><text x="${textCenter}" y="17" fill="#1f2937" font-family="Arial, sans-serif" font-size="11.5" font-weight="700" text-anchor="middle">${label}</text>${star}</svg>`;
    return svgIcon(svg, width, height, width / 2, 30);
  });
};

const locationMarkerIcon = () => {
  const cacheKey = 'located-address';
  if (markerIcons.has(cacheKey)) return markerIcons.get(cacheKey);
  const size = 46;
  const color = '#7c3aed';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48"><path fill="${color}" stroke="white" stroke-width="3" d="M24 2C13.5 2 5 10.2 5 20.3 5 34 24 46 24 46s19-12 19-25.7C43 10.2 34.5 2 24 2Z"/>${markerGlyph('Localização', '#ffffff', color)}</svg>`;
  const icon = {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new window.google.maps.Size(size, size),
    anchor: new window.google.maps.Point(size / 2, size),
  };
  markerIcons.set(cacheKey, icon);
  return icon;
};

// Estrela no canto do ícone do My Maps (tamanho 40 ou 32).
const favoriteBadgeIcon = pinSize => cachedIcon(`favorite-badge:${pinSize}`, () => {
  const size = pinSize >= 40 ? 24 : 20;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24"><path fill="#f59e0b" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round" d="m12 2.2 2.9 5.88 6.49.94-4.7 4.58 1.11 6.47L12 17.02l-5.8 3.05 1.11-6.47-4.7-4.58 6.49-.94Z"/></svg>`;
  return pinSize >= 40 ? svgIcon(svg, size, size, -1, 42) : svgIcon(svg, size, size, 0, 34);
});

// withDot: no zoom de pontos a etiqueta fica em cima do ponto e a imagem cobre o ponto,
// senão o mouse sairia da etiqueta e ela piscaria.
const priceMarkerIcon = (property, selected, hovered, withDot = false) => {
  const color = propertyMarkerColor(property);
  const price = Number(property.price);
  if (!Number.isFinite(price) || price <= 0) return withDot ? activeDotIcon(property) : myMapsIcon(property, 48);
  const label = `R$ ${priceFormatter.format(price)}`;
  const favoriteSpace = property.isFavorite ? 18 : 0;
  const width = Math.max(94, Math.min(148, Math.ceil(label.length * 7.2 + 44 + favoriteSpace)));
  const height = selected || hovered ? 44 : 40;
  const normalizedType = normalizePropertyType(property.propertyType) || 'imovel';
  const cacheKey = `price:${color}:${normalizedType}:${label}:${property.isFavorite ? 'favorite' : 'default'}:${selected ? 'selected' : hovered ? 'hovered' : 'default'}:${withDot ? 'dot' : 'pin'}`;
  if (markerIcons.has(cacheKey)) return markerIcons.get(cacheKey);
  const active = selected || hovered;
  const background = selected ? color : '#ffffff';
  const foreground = selected && color !== '#ffea00' ? '#ffffff' : '#1f2937';
  const strokeWidth = active ? 3 : 2;
  const favorite = property.isFavorite
    ? `<circle cx="${width - 14}" cy="14" r="8" fill="#f59e0b"/><path fill="white" d="M${width - 14} 9.5l1.35 2.75 3.05.44-2.2 2.15.52 3.03-2.72-1.43-2.72 1.43.52-3.03-2.2-2.15 3.05-.44Z"/>`
    : '';
  const textX = property.isFavorite ? (width + 10) / 2 : (width + 20) / 2;
  const typeIcon = `<circle cx="15" cy="15" r="10" fill="${selected ? 'rgba(255,255,255,.2)' : color}"/><g transform="translate(5 5) scale(.42)">${markerGlyph(property.propertyType, '#ffffff', selected ? color : '#ffffff')}</g>`;
  const glow = selected ? '<defs><filter id="selected-glow" x="-30%" y="-40%" width="160%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0f172a" flood-opacity=".28"/></filter></defs>' : '';
  const dotSpace = withDot ? 10 : 0;
  const dot = withDot ? `<circle cx="${width / 2}" cy="${height + 4}" r="5" fill="${color}" stroke="#ffffff" stroke-width="2"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height + dotSpace}" viewBox="0 0 ${width} ${height + dotSpace}">${glow}<path ${selected ? 'filter="url(#selected-glow)"' : ''} fill="${background}" stroke="${color}" stroke-width="${strokeWidth}" d="M9 2h${width - 18}a7 7 0 0 1 7 7v15a7 7 0 0 1-7 7H${width / 2 + 7}L${width / 2} ${height - 2}l-7-9H9a7 7 0 0 1-7-7V9a7 7 0 0 1 7-7Z"/>${typeIcon}<text x="${textX}" y="20" fill="${foreground}" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${label}</text>${favorite}${dot}</svg>`;
  const icon = svgIcon(svg, width, height + dotSpace, width / 2, withDot ? height + 4 : height);
  markerIcons.set(cacheKey, icon);
  return icon;
};

const markerIconFor = (property, { selected, hovered, tier }) => {
  if (selected || hovered) return priceMarkerIcon(property, selected, hovered, tier === 'dots');
  if (tier === 'dots') return dotMarkerIcon(property);
  if (tier === 'prices') return compactPriceIcon(property) || myMapsIcon(property, 40);
  return myMapsIcon(property, tier === 'icons-sm' ? 32 : 40);
};

// Tamanho do ícone do My Maps em que a estrela de favorito aparece; null quando o próprio pin já mostra.
const favoriteBadgePinSize = (property, tier) => {
  if (tier === 'icons') return 40;
  if (tier === 'icons-sm') return 32;
  if (tier === 'prices' && !compactPriceIcon(property)) return 40;
  return null;
};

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
  const pendingFitRef = useRef(false);
  const onAreaChangeRef = useRef(onAreaChange);
  const onSelectRef = useRef(onSelect);
  const onHoverRef = useRef(onHover);
  const onCreateAtLocationRef = useRef(onCreateAtLocation);
  const selectedPropertyIdRef = useRef(selectedPropertyId);
  const zoomTierRef = useRef('dots');
  const [mapError, setMapError] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [zoomTier, setZoomTier] = useState('dots');
  const mapped = useMemo(() => properties.filter(hasCoordinates), [properties]);
  const mappedRef = useRef(mapped);

  const reportArea = useCallback(area => {
    areaRef.current = area;
    onAreaChangeRef.current?.(area);
  }, []);
  const isVisible = () => containerRef.current?.clientWidth > 0;
  // Escondido (lista do celular, outra aba), o Google não sabe enquadrar: espera o mapa aparecer.
  const fitAll = useCallback(() => {
    if (!mapRef.current || !mappedRef.current.length) return;
    reportArea(null);
    pendingFitRef.current = !isVisible();
    if (!pendingFitRef.current) fitToProperties(mapRef.current, mappedRef.current);
  }, [reportArea]);

  useEffect(() => {
    mapThemeRef.current = resolvedTheme;
    if (mapRef.current) mapRef.current.setOptions(propertyMapThemeOptions(resolvedTheme));
  }, [resolvedTheme, mapReady]);

  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onHoverRef.current = onHover; }, [onHover]);
  useEffect(() => { onAreaChangeRef.current = onAreaChange; }, [onAreaChange]);
  useEffect(() => { mappedRef.current = mapped; }, [mapped]);
  useEffect(() => { onCreateAtLocationRef.current = onCreateAtLocation; }, [onCreateAtLocation]);
  useEffect(() => { selectedPropertyIdRef.current = selectedPropertyId; }, [selectedPropertyId]);

  useEffect(() => {
    if (!googleMapsIsConfigured || !containerRef.current || mapRef.current) return undefined;
    let active = true;
    loadGoogleMaps()
      .then(maps => {
        if (!active || !containerRef.current) return;
        mapRef.current = new maps.Map(containerRef.current, {
          center: { lat: -22.8219, lng: -47.2668 },
          zoom: 12,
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
          const [northEast, southWest] = [bounds.getNorthEast(), bounds.getSouthWest()];
          reportArea({ north: northEast.lat(), east: northEast.lng(), south: southWest.lat(), west: southWest.lng() });
        });
        mapRef.current.addListener('zoom_changed', () => {
          setContextMenu(null);
          const tier = markerTier(mapRef.current?.getZoom() ?? 12);
          zoomTierRef.current = tier;
          setZoomTier(tier);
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
  }, [reportArea]);

  useEffect(() => {
    if (!mapReady || !containerRef.current) return;
    const observer = new ResizeObserver(entries => {
      if (!entries[0]?.contentRect.width || !entries[0]?.contentRect.height) return;
      const map = mapRef.current;
      const center = map?.getCenter();
      window.google?.maps?.event.trigger(map, 'resize');
      if (pendingFitRef.current) fitAll();
      else if (center) map.setCenter(center);
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [fitAll, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.google?.maps) return;
    markersRef.current.forEach(({ marker, favoriteMarker }) => {
      marker.setMap(null);
      favoriteMarker?.setMap(null);
    });

    const markers = mapped.map(property => {
      const position = { lat: Number(property.latitude), lng: Number(property.longitude) };
      const marker = new window.google.maps.Marker({
        map,
        position,
        title: property.title,
        icon: markerIconFor(property, { selected: property.id === selectedPropertyIdRef.current, hovered: false, tier: zoomTierRef.current }),
        optimized: true,
      });
      marker.addListener('click', () => onSelectRef.current(property));
      marker.addListener('mouseover', () => onHoverRef.current?.(property.id));
      marker.addListener('mouseout', () => onHoverRef.current?.(null));
      const favoriteMarker = property.isFavorite ? new window.google.maps.Marker({
        map,
        position,
        title: `${property.title} — favorito`,
        icon: favoriteBadgeIcon(40),
        visible: false,
        zIndex: 1100,
        optimized: true,
      }) : null;
      favoriteMarker?.addListener('click', () => onSelectRef.current(property));
      favoriteMarker?.addListener('mouseover', () => onHoverRef.current?.(property.id));
      favoriteMarker?.addListener('mouseout', () => onHoverRef.current?.(null));
      return { marker, favoriteMarker, property };
    });
    markersRef.current = markers;
  }, [mapReady, mapped]);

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
      pendingFitRef.current = false;
      if (!isVisible()) reportArea(null);
      map.panTo({ lat: Number(focusPoint.latitude), lng: Number(focusPoint.longitude) });
      if ((map.getZoom() || 0) < 16) map.setZoom(16);
    } else if (goToAddress) {
      pendingFitRef.current = false;
    } else if (mapped.length && (!last.fitted || (resultsChanged && (placeChanged || (attributeChanged && nothingInView))))) {
      fitAll();
    }
  }, [attributeFilter, fitAll, focusPoint, locatedAddress, mapReady, mapped, placeFilter, reportArea]);

  // Também roda depois de recriar os pins (properties), para aplicar destaque e zoom atuais.
  useEffect(() => {
    if (!mapReady) return;
    markersRef.current.forEach(entry => {
      const { marker, favoriteMarker, property } = entry;
      const selected = property.id === selectedPropertyId;
      const hovered = property.id === hoveredPropertyId;
      // Passar o mouse muda no máximo dois pins: os outros ficam como estão, sem redesenhar.
      const appliedKey = `${selected}|${hovered}|${zoomTier}`;
      if (entry.appliedKey === appliedKey) return;
      entry.appliedKey = appliedKey;
      marker.setIcon(markerIconFor(property, { selected, hovered, tier: zoomTier }));
      marker.setZIndex(selected ? 2000 : hovered ? 1500 : property.isFavorite ? 500 : undefined);
      if (!favoriteMarker) return;
      const pinSize = favoriteBadgePinSize(property, zoomTier);
      if (pinSize) favoriteMarker.setIcon(favoriteBadgeIcon(pinSize));
      favoriteMarker.setVisible(Boolean(pinSize) && !selected && !hovered);
    });
  }, [hoveredPropertyId, mapReady, properties, selectedPropertyId, zoomTier]);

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
      icon: locationMarkerIcon(),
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
    if (map) map.setZoom((map.getZoom() ?? 12) + delta);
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
      <div className="flex h-full min-h-0 lg:min-h-[520px] items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 p-6">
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
    <div ref={wrapperRef} className="relative h-full min-h-0 lg:min-h-[520px] w-full" onContextMenu={event => event.preventDefault()}>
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

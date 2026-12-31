// Desenho dos pins do mapa. A cor é sempre a da cidade; o status é uma marca: vazado para indisponível
// e um selo escuro, com ícone, para os outros. Cada desenho é { key, svg, width, height, x, y }, em que
// x e y são o ponto do desenho que fica em cima do imóvel e key identifica desenhos iguais.
import { propertyCityColor, propertyMarkerColor } from './propertyConstants.js';

const priceFormatter = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const INK = '#232C37';
// Favorito no azul da marca: o laranja do sistema é só para o que pede atenção.
const FAVORITE = '#15466A';
const SHADOW = 'rgba(15,23,42,.3)';
const UNAVAILABLE = 'Indisponível';

// Capacete (o mesmo ícone da aba Engenharias), relógio e exclamação, em 24x24.
const SEALS = {
  'Com engenharia': '<path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5M14 6a6 6 0 0 1 6 6v3M4 15v-3a6 6 0 0 1 6-6"/><rect x="2" y="15" width="20" height="4" rx="1"/>',
  'Em negociação': '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12h4.5"/>',
  'Confirmando disponibilidade': '<path d="M12 4v10M12 20h.01"/>',
};

const normalizeType = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
const typeFamily = propertyType => {
  const type = normalizeType(propertyType);
  if (type === 'apartamento' || type === 'comercial') return 'building';
  return type === 'lote' || type === 'terreno' ? 'land' : 'house';
};
// Os mesmos símbolos dos pins que vieram do My Maps, em 24x24.
const TYPE_GLYPHS = {
  house: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
  building: 'M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10zm-2-8h-2v2h2v-2zm0 4h-2v2h2v-2z',
  land: 'm14 6-3.75 5 2.85 3.8-1.6 1.2C9.81 13.75 7 10 7 10l-6 8h22L14 6z',
};

// Cor clara (o amarelo de Hortolândia) some no mapa claro com contorno e símbolo brancos.
const isLight = color => {
  const [red, green, blue] = color.match(/[0-9a-f]{2}/gi).map(value => Number.parseInt(value, 16));
  return red * 0.299 + green * 0.587 + blue * 0.114 > 170;
};
const onColor = color => (isLight(color) ? '#3d3500' : '#ffffff');

const starPath = (cx, cy, outer) => `${Array.from({ length: 10 }, (_, index) => {
  const radius = index % 2 ? outer * 0.48 : outer;
  const angle = -Math.PI / 2 + index * Math.PI / 5;
  return `${index ? 'L' : 'M'}${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`;
}).join('')}Z`;

const glyph = (path, cx, cy, size, fill) => `<path transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 24})" fill="${fill}" d="${path}"/>`;

const favoriteStar = (cx, cy, radius) => `<path d="${starPath(cx, cy, radius)}" fill="${FAVORITE}" stroke="#ffffff" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>`;

const statusSeal = (status, cx, cy, radius) => {
  const drawing = SEALS[status];
  if (!drawing) return '';
  const size = radius * 1.35;
  return `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${INK}" stroke="#ffffff" stroke-width="1.5"/><g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 24})" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${drawing}</g>`;
};

// Círculo da cidade: cheio ou, no indisponível, só o anel.
const cityDisc = (color, hollow, cx, cy, radius) => {
  const border = radius > 12 ? 2 : 1.75;
  const edge = isLight(color) ? `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${onColor(color)}" stroke-width="1.25"/>` : '';
  const hole = hollow ? radius - Math.max(2.75, radius * 0.2) : 0;
  return `<circle cx="${cx}" cy="${cy}" r="${radius + border}" fill="#ffffff"/><circle cx="${cx}" cy="${cy}" r="${radius}" fill="${color}"/>${edge}${hollow ? `<circle cx="${cx}" cy="${cy}" r="${hole}" fill="#ffffff"${isLight(color) ? ` stroke="${onColor(color)}" stroke-width="1"` : ''}/>` : ''}`;
};

const wrap = (width, height, content) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>`;

const describe = property => ({
  color: propertyMarkerColor(property),
  hollow: property.status === UNAVAILABLE,
  sealed: Boolean(SEALS[property.status]),
  favorite: Boolean(property.isFavorite),
  family: typeFamily(property.propertyType),
  price: Number(property.price) > 0 && Number.isFinite(Number(property.price)) ? Number(property.price) : null,
});

// De longe: ponto, ou estrela se for favorito. A imagem é maior que o desenho para facilitar o clique.
const dotDrawing = property => {
  const { color, hollow, sealed, favorite } = describe(property);
  const box = sealed ? 28 : 22;
  const center = box / 2;
  let shape = `<circle cx="${center}" cy="${center}" r="8" fill="${SHADOW}"/>${cityDisc(color, hollow, center, center, 5.75)}`;
  if (favorite) {
    const star = starPath(center, center, 9.5);
    shape = `<path d="${star}" fill="${SHADOW}" stroke="${isLight(color) ? onColor(color) : SHADOW}" stroke-width="5" stroke-linejoin="round"/><path d="${star}" fill="#ffffff" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round"/><path d="${starPath(center, center, hollow ? 8 : 9.5)}" fill="${hollow ? '#ffffff' : color}" stroke="${hollow || !isLight(color) ? color : onColor(color)}" stroke-width="${hollow ? 2.5 : isLight(color) ? 1 : 0}" stroke-linejoin="round"/>`;
  }
  return { key: `dot:${color}:${favorite}:${property.status}`, svg: wrap(box, box, shape + statusSeal(property.status, 20.5, 7.5, 5.75)), width: box, height: box, x: center, y: center };
};

// Sem preço para mostrar, o ponto em destaque cresce no mesmo lugar.
const activeDotDrawing = property => {
  const { color, hollow } = describe(property);
  return { key: `dot-active:${color}:${property.status}`, svg: wrap(36, 36, `<circle cx="18" cy="18" r="16" fill="${color}" opacity=".3"/>${cityDisc(color, hollow, 18, 18, 9)}${statusSeal(property.status, 27, 9, 7)}`), width: 36, height: 36, x: 18, y: 18 };
};

// Mais perto: o pin redondo do My Maps com o símbolo do tipo de imóvel.
const iconDrawing = (property, size) => {
  const { color, hollow, favorite, family } = describe(property);
  const [width, height, cx, radius] = [size + 14, size + 4, size / 2 + 7, size * 0.4];
  const cy = height - 2 - size * 0.44;
  const svg = wrap(width, height, `<circle cx="${cx}" cy="${cy + 1.5}" r="${size * 0.445}" fill="${SHADOW}"/>${cityDisc(color, hollow, cx, cy, radius)}${glyph(TYPE_GLYPHS[family], cx, cy, size * (hollow ? 0.42 : 0.5), hollow ? (isLight(color) ? onColor(color) : color) : onColor(color))}${favorite ? favoriteStar(cx + size * 0.33, cy - size * 0.3, size * 0.25) : ''}${statusSeal(property.status, cx + size * 0.33, cy + size * 0.27, size * 0.19)}`);
  return { key: `icon:${color}:${family}:${favorite}:${property.status}:${size}`, svg, width, height, x: cx, y: height };
};

const priceText = (label, x, y, size, fill, hollow) => `<text x="${x}" y="${y}" fill="${fill}" font-family="Arial, sans-serif" font-size="${size}" font-weight="700" text-anchor="middle"${hollow ? ' text-decoration="line-through"' : ''}>${label}</text>`;

// Bem perto: etiqueta de preço compacta.
const compactPriceDrawing = property => {
  const { color, hollow, sealed, favorite, price } = describe(property);
  const label = priceFormatter.format(price);
  const [starSpace, sealSpace] = [favorite ? 14 : 0, sealed ? 16 : 0];
  const width = Math.ceil(label.length * 6.6 + 34 + starSpace + sealSpace);
  const border = isLight(color) ? onColor(color) : color;
  const svg = wrap(width, 32, `<defs><filter id="shadow" x="-10%" y="-20%" width="120%" height="160%"><feDropShadow dx="0" dy="1" stdDeviation="1.2" flood-color="#0f172a" flood-opacity=".25"/></filter></defs><path filter="url(#shadow)" fill="#ffffff" stroke="${border}" stroke-width="1.5" d="M13 2H${width - 13}a11 11 0 0 1 0 22H${width / 2 + 5}l-5 6-5-6H13a11 11 0 0 1 0-22Z"/>${cityDisc(color, hollow, 13, 13, 5)}${priceText(label, (22 + width - 10 - starSpace - sealSpace) / 2, 17, 11.5, hollow ? '#667583' : '#1f2937', hollow)}${statusSeal(property.status, width - 14 - starSpace, 13, 6.5)}${favorite ? `<path d="${starPath(width - 15, 13, 5.5)}" fill="${FAVORITE}"/>` : ''}`);
  return { key: `compact:${color}:${label}:${favorite}:${property.status}`, svg, width, height: 32, x: width / 2, y: 30 };
};

// Etiqueta do imóvel em destaque. withDot: no zoom de pontos ela fica em cima do ponto e a imagem cobre o ponto,
// senão o mouse sairia da etiqueta e ela piscaria.
const activePriceDrawing = (property, selected, withDot) => {
  const { color, hollow, sealed, favorite, family, price } = describe(property);
  const label = `R$ ${priceFormatter.format(price)}`;
  const [starSpace, sealSpace] = [favorite ? 18 : 0, sealed ? 18 : 0];
  const width = Math.max(94, Math.ceil(label.length * 7.2 + 44 + starSpace + sealSpace));
  const height = 44;
  const total = height + (withDot ? 10 : 0);
  const filled = selected && !hollow;
  const border = isLight(color) ? onColor(color) : color;
  const type = filled
    ? `<circle cx="16" cy="16.5" r="10" fill="${onColor(color)}" opacity=".18"/>${glyph(TYPE_GLYPHS[family], 16, 16.5, 13, onColor(color))}`
    : `${cityDisc(color, hollow, 16, 16.5, 9)}${glyph(TYPE_GLYPHS[family], 16, 16.5, hollow ? 9 : 12, hollow ? border : onColor(color))}`;
  const svg = wrap(width, total, `<defs><filter id="glow" x="-30%" y="-40%" width="160%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0f172a" flood-opacity=".28"/></filter></defs><path ${selected ? 'filter="url(#glow)"' : ''} fill="${filled ? color : '#ffffff'}" stroke="${border}" stroke-width="${isLight(color) ? 2 : 3}" d="M9 2h${width - 18}a7 7 0 0 1 7 7v15a7 7 0 0 1-7 7H${width / 2 + 7}L${width / 2} ${height - 2}l-7-9H9a7 7 0 0 1-7-7V9a7 7 0 0 1 7-7Z"/>${type}${priceText(label, (30 + width - 8 - starSpace - sealSpace) / 2, 21, 12, filled ? onColor(color) : hollow ? '#667583' : '#1f2937', hollow)}${statusSeal(property.status, width - 15 - starSpace, 16.5, 7.5)}${favorite ? favoriteStar(width - 15, 16.5, 7.5) : ''}${withDot ? cityDisc(color, hollow, width / 2, height + 3, 4.75) : ''}`);
  return { key: `price:${color}:${family}:${label}:${favorite}:${property.status}:${selected ? 'selected' : 'hovered'}:${withDot}`, svg, width, height: total, x: width / 2, y: withDot ? height + 3 : height };
};

export const markerDrawing = (property, { selected = false, hovered = false, tier }) => {
  const hasPrice = describe(property).price !== null;
  const far = tier === 'dots' || tier === 'groups';
  if (selected || hovered) {
    if (hasPrice) return activePriceDrawing(property, selected, far);
    return far ? activeDotDrawing(property) : iconDrawing(property, 48);
  }
  if (far) return dotDrawing(property);
  if (tier === 'prices' && hasPrice) return compactPriceDrawing(property);
  return iconDrawing(property, tier === 'icons-sm' ? 32 : 40);
};

// Grupo de imóveis próximos da mesma cidade: círculo com a quantidade.
export const groupDrawing = ({ city, items }) => {
  const color = propertyCityColor(city);
  const count = items.length;
  const favorite = items.some(property => property.isFavorite);
  const radius = count >= 100 ? 20 : count >= 30 ? 17.5 : count >= 10 ? 15 : 12.5;
  const box = Math.ceil(radius * 2 + 10);
  const center = box / 2;
  const svg = wrap(box, box, `<circle cx="${center}" cy="${center + 1}" r="${radius + 3}" fill="${SHADOW}"/>${cityDisc(color, false, center, center, radius)}<text x="${center}" y="${center + 4.25}" fill="${onColor(color)}" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${count}</text>${favorite ? favoriteStar(box - 8, 8, 6.5) : ''}`);
  return { key: `group:${color}:${count}:${favorite}`, svg, width: box, height: box, x: center, y: center };
};

export const groupTitle = ({ city, items }) => `${items.length} imóveis ${city ? `em ${city}` : 'sem cidade informada'}`;

export const markerTitle = property => {
  const notes = [property.status && property.status !== 'Disponível' ? property.status.toLocaleLowerCase('pt-BR') : '', property.isFavorite ? 'favorito' : ''].filter(Boolean);
  return `${property.title}${notes.length ? ` (${notes.join(', ')})` : ''}`;
};

export const locatedAddressDrawing = () => ({
  key: 'located-address',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="46" height="46" viewBox="0 0 48 48"><path fill="#15466A" stroke="white" stroke-width="3" d="M24 2C13.5 2 5 10.2 5 20.3 5 34 24 46 24 46s19-12 19-25.7C43 10.2 34.5 2 24 2Z"/><circle cx="24" cy="22" r="9" fill="none" stroke="#ffffff" stroke-width="3"/><circle cx="24" cy="22" r="3.5" fill="#ffffff"/></svg>`,
  width: 46, height: 46, x: 23, y: 46,
});

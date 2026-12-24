// Contas de tela do mapa de imóveis, em pixels: onde ele abre, quais imóveis viram grupo e quanto andar
// para o pin sair de trás da ficha.
const MAX_ZOOM = 16;
const MIN_ZOOM = 3;
// Espaço livre em volta dos pins; embaixo ficam os botões de cidade.
const MARGIN = { side: 40, top: 40, bottom: 70 };

// Posição no mundo com zoom 0 (256 px de lado). Cada nível de zoom dobra a distância.
const worldPoint = ({ latitude, longitude }) => {
  const sine = Math.sin(Number(latitude) * Math.PI / 180);
  return { x: (Number(longitude) + 180) / 360 * 256, y: (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * 256 };
};
const latLngAt = ({ x, y }) => ({ lat: Math.atan(Math.sinh(Math.PI * (1 - y / 128))) * 180 / Math.PI, lng: x / 256 * 360 - 180 });

const extent = points => {
  const [xs, ys] = [points.map(point => point.x), points.map(point => point.y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { width: right - left, height: bottom - top, middle: { x: (left + right) / 2, y: (top + bottom) / 2 } };
};

// Maior conjunto de pontos (já ordenados por y) que cabe numa janela de width x height.
const mostInWindow = (points, width, height) => {
  let best = [];
  for (const { x: left } of points) {
    const column = points.filter(point => point.x >= left && point.x - left <= width);
    if (column.length <= best.length) continue;
    let first = 0;
    column.forEach((point, last) => {
      while (point.y - column[first].y > height) first += 1;
      if (last - first + 1 > best.length) best = column.slice(first, last + 1);
    });
  }
  return best;
};

// O maior zoom em que cabem 97% dos imóveis: um ou outro isolado não afasta o mapa inteiro.
// Com menos de 34 imóveis a conta exige todos. null quando não há imóvel ou o mapa ainda não tem tamanho.
export const openingView = (properties, size, share = 0.97) => {
  const width = size.width - MARGIN.side * 2;
  const height = size.height - MARGIN.top - MARGIN.bottom;
  if (!properties.length || width <= 0 || height <= 0) return null;
  const points = properties.map(worldPoint).sort((first, second) => first.y - second.y);
  const needed = Math.ceil(points.length * share);
  for (let zoom = MAX_ZOOM; zoom >= MIN_ZOOM; zoom -= 1) {
    const scale = 2 ** zoom;
    const visible = mostInWindow(points, width / scale, height / scale);
    if (visible.length < needed && zoom > MIN_ZOOM) continue;
    const { middle } = extent(visible);
    return { zoom, center: latLngAt({ x: middle.x, y: middle.y + (MARGIN.bottom - MARGIN.top) / 2 / scale }), leftOut: points.length - visible.length };
  }
  return null;
};

const middleOf = members => ({
  x: members.reduce((total, { point }) => total + point.x, 0) / members.length,
  y: members.reduce((total, { point }) => total + point.y, 0) / members.length,
});
const distance = (first, second) => Math.hypot(first.x - second.x, first.y - second.y);

// Na divisa, grupos de cidades diferentes podem cair um em cima do outro: afasta os dois até o número aparecer.
const pushApart = (groups, limit) => {
  for (let round = 0; round < 12; round += 1) {
    let moved = false;
    groups.forEach((first, index) => groups.slice(index + 1).forEach(second => {
      const gap = distance(first.middle, second.middle);
      if (gap >= limit * 0.999) return;
      const [x, y] = gap ? [(second.middle.x - first.middle.x) / gap, (second.middle.y - first.middle.y) / gap] : [1, 0];
      const step = (limit - gap) / 2;
      first.middle = { x: first.middle.x - x * step, y: first.middle.y - y * step };
      second.middle = { x: second.middle.x + x * step, y: second.middle.y + y * step };
      moved = true;
    }));
    if (!moved) return;
  }
};

// Imóveis da mesma cidade a menos de `reach` pixels viram um grupo. Cidades diferentes nunca se juntam,
// porque a cor do grupo é a da cidade.
export const groupProperties = (properties, zoom, reach = 38) => {
  const limit = reach / 2 ** zoom;
  const cities = new Map();
  for (const property of properties) {
    const city = String(property.city || '').trim();
    if (!cities.has(city)) cities.set(city, []);
    const groups = cities.get(city);
    const point = worldPoint(property);
    const near = groups.find(group => distance(group.middle, point) <= limit);
    if (near) {
      near.members.push({ property, point });
      near.middle = middleOf(near.members);
    } else groups.push({ members: [{ property, point }], middle: point });
  }
  const all = [...cities.entries()].flatMap(([city, groups]) => {
    // O centro anda conforme o grupo cresce: junta os que acabaram perto demais.
    for (let index = 0; index < groups.length; index += 1) {
      const other = groups.findIndex((group, position) => position > index && distance(group.middle, groups[index].middle) <= limit);
      if (other < 0) continue;
      groups[index].members.push(...groups[other].members);
      groups[index].middle = middleOf(groups[index].members);
      groups.splice(other, 1);
      index = -1;
    }
    return groups.map(({ members, middle }) => ({ city, items: members.map(member => member.property), middle }));
  });
  pushApart(all.filter(group => group.items.length > 1), limit);
  return all.map(({ city, items, middle }) => ({ city, items, position: latLngAt(middle) }));
};

// Clique no grupo: enquadra os imóveis dele. Sempre aproxima pelo menos um nível e para no zoom 16.
export const groupView = (items, size, currentZoom) => {
  const { width, height, middle } = extent(items.map(worldPoint));
  const room = Math.min((size.width - 160) / (width || 1e-9), (size.height - 160) / (height || 1e-9));
  const zoom = room > 0 ? Math.floor(Math.log2(room)) : 0;
  return { center: latLngAt(middle), zoom: Math.min(MAX_ZOOM, Math.max(Math.round(currentZoom) + 1, zoom)) };
};

// Onde o imóvel está dentro do mapa, em pixels.
export const pixelInMap = (property, center, zoom, size) => {
  const [point, middle, scale] = [worldPoint(property), worldPoint({ latitude: center.lat, longitude: center.lng }), 2 ** zoom];
  return { x: (point.x - middle.x) * scale + size.width / 2, y: (point.y - middle.y) * scale + size.height / 2 };
};

// Metade da etiqueta de preço para cada lado, a etiqueta inteira para cima e uma folga embaixo do pin.
const PIN = { side: 84, above: 60, below: 24 };

// Quanto o mapa anda para o pin (e a etiqueta) sair de trás da ficha; null se já está livre ou não há para onde ir.
// map e panel são retângulos da janela; pin é relativo ao mapa.
export const uncoverShift = (pin, map, panel) => {
  const [x, y] = [pin.x + map.left, pin.y + map.top];
  if (x + PIN.side <= panel.left || x - PIN.side >= panel.right || y + PIN.below <= panel.top || y - PIN.above >= panel.bottom) return null;
  const options = [];
  if (panel.left - map.left >= PIN.side * 2) options.push({ x: x + PIN.side - panel.left, y: 0 });
  if (panel.top - map.top >= PIN.above + PIN.below) options.push({ x: 0, y: y + PIN.below - panel.top });
  return options.sort((first, second) => (first.x + first.y) - (second.x + second.y))[0] || null;
};

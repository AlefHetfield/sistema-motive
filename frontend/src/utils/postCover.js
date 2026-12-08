// Capa de post de imóvel (Instagram) no padrão visual da Motive, desenhada em canvas.
// As medidas vêm das artes originais ("Modelo Capa Nova"): cada layout é desenhado numa unidade própria (U de largura)
// e ampliado para a saída. Quadrada: 1080 × 1080 com 1 foto. Vertical (stories): 1080 × 1920 com 3 fotos.

export const COVER_FONT = 'Montserrat';
export const COVER_FONT_WEIGHTS = ['600', '700', '900'];

const C = { navy: '#061831', slate: '#20364D', gold: '#C08C35', goldLight: '#C99D6C', blue: '#5C80A2', paper: '#F8F8F8', dots: '#4A2A48' };

export const COVER_LAYOUTS = {
  sq: {
    id: 'sq', name: 'quadrada', label: 'Quadrado', hint: '1080 × 1080 · 1 foto', U: 902, H: 902, outW: 1080, outH: 1080,
    slots: [{ x: 0, y: 0, w: 902, h: 760, r: 0 }],
    tag: { x: 26, y: 26, h: 150 },
  },
  vt: {
    id: 'vt', name: 'vertical', label: 'Vertical', hint: '1080 × 1920 · 3 fotos', U: 812, H: 1443.6, outW: 1080, outH: 1920,
    slots: [{ x: 14, y: 21, w: 782, h: 725, r: 18 }, { x: 13, y: 757, w: 388, h: 400, r: 18 }, { x: 409, y: 757, w: 387, h: 400, r: 18 }],
    tag: { x: 32, y: 40, h: 132 },
  },
};

// Selos na ordem em que aparecem na capa, da esquerda para a direita.
export const COVER_TAGS = [
  { id: 'preco', label: 'Baixou o preço' },
  { id: 'doc', label: 'Documentação inclusa' },
];

export const MAX_COVER_ZOOM = 3;
export const emptyFrame = () => ({ z: 1, x: 0, y: 0 });

const font = (weight, size) => `${weight} ${size}px ${COVER_FONT}, sans-serif`;

// Tamanho e posição da foto dentro do espaço dela: cobre o espaço todo (como object-fit: cover), com zoom e
// deslocamento. O deslocamento é limitado para a foto nunca deixar uma borda vazia.
export function photoPlacement(slot, image, frame = emptyFrame()) {
  const zoom = Math.min(MAX_COVER_ZOOM, Math.max(1, Number(frame.z) || 1));
  const scale = Math.max(slot.w / image.width, slot.h / image.height) * zoom;
  const w = image.width * scale, h = image.height * scale;
  const mx = (w - slot.w) / 2, my = (h - slot.h) / 2;
  const x = Math.max(-mx, Math.min(mx, Number(frame.x) || 0));
  const y = Math.max(-my, Math.min(my, Number(frame.y) || 0));
  return { frame: { z: zoom, x, y }, dx: slot.x + (slot.w - w) / 2 + x, dy: slot.y + (slot.h - h) / 2 + y, w, h };
}

export const clampFrame = (slot, image, frame) => (image ? photoPlacement(slot, image, frame).frame : emptyFrame());

// Índice do espaço de foto sob um ponto (em unidades do layout), ou -1.
export const slotAt = (layout, point) => layout.slots.findIndex(slot => point.x >= slot.x && point.x <= slot.x + slot.w && point.y >= slot.y && point.y <= slot.y + slot.h);

// "360 Mil", "215,5 Mil", "1,2 Milhão", "2,35 Milhões": o jeito que o valor aparece nas capas.
export function formatCoverPrice(price) {
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) return '';
  const number = (amount, digits) => amount.toLocaleString('pt-BR', { maximumFractionDigits: digits });
  if (value >= 1_000_000) {
    const millions = Math.round(value / 10_000) / 100;
    return `${number(millions, 2)} ${millions < 2 ? 'Milhão' : 'Milhões'}`;
  }
  if (value >= 1000) return `${number(Math.round(value / 100) / 10, 1)} Mil`;
  return number(Math.round(value), 0);
}

// ===== Valores digitados =====
// Entrada e parcelas em reais, com ponto de milhar enquanto se digita: "20000" → "20.000", "2059,9" → "2.059,9".
export function formatMoneyInput(text) {
  const [integerPart, ...rest] = String(text ?? '').split(',');
  const digits = integerPart.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const decimals = rest.length ? rest.join('').replace(/\D/g, '').slice(0, 2) : null;
  if (!digits && decimals === null) return '';
  const grouped = (digits || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimals === null ? grouped : `${grouped},${decimals}`;
}

// Onde o cursor fica depois de formatar: depois do mesmo número de algarismos (e vírgula) que havia antes dele.
export function moneyCaret(raw, caret, formatted) {
  const wanted = (String(raw).slice(0, caret).match(/[\d,]/g) || []).length;
  let position = 0;
  for (let seen = 0; position < formatted.length && seen < wanted; position += 1) {
    if (/[\d,]/.test(formatted[position])) seen += 1;
  }
  return position;
}

// Valores guardados antes da formatação ("20000") passam a "20.000"; textos com letras ficam como estão.
export const tidyMoneyValue = value => (/^[\d.,\s]+$/.test(String(value ?? '')) ? formatMoneyInput(value) : String(value ?? ''));

// Valor do imóvel digitado só com números ("335000", "335.000", "1.250.000,00") vira o formato da capa.
export function normalizeCoverPrice(text) {
  const value = String(text ?? '').trim();
  if (!/^\d[\d.\s]*(,\d{1,2})?$/.test(value)) return value;
  const amount = Number(value.replace(/[.\s]/g, '').replace(',', '.'));
  return amount >= 1000 ? formatCoverPrice(amount) : value;
}

// Campos da capa que vêm do cadastro do imóvel. Entrada, parcelas e o texto do botão ficam com quem monta a capa.
export const propertyCoverValues = property => ({
  cidade: String(property?.city || '').trim(),
  bairro: String(property?.neighborhood || '').trim(),
  preco: formatCoverPrice(property?.price),
});

const slug = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60);

export const coverFileName = (layout, bairro) => `capa-${layout.name}-${slug(bairro) || 'imovel'}.png`;
export const coverZipName = bairro => `capas-${slug(bairro) || 'imovel'}.zip`;

// Espaços de foto ainda vazios num layout (índices) e o aviso para quem tenta exportar assim.
export const missingPhotoSlots = (layoutId, photos) => (COVER_LAYOUTS[layoutId] || COVER_LAYOUTS.sq).slots
  .map((_, index) => index).filter(index => !photos?.[index]);

export function missingPhotosMessage(layoutId, missing) {
  const layout = COVER_LAYOUTS[layoutId] || COVER_LAYOUTS.sq;
  if (!missing.length) return '';
  if (layout.slots.length === 1) return `A capa ${layout.name} está sem foto.`;
  const numbers = missing.map(index => index + 1);
  if (numbers.length === 1) return `A capa ${layout.name} está sem a foto ${numbers[0]}.`;
  return `A capa ${layout.name} está sem as fotos ${numbers.slice(0, -1).join(', ')} e ${numbers.at(-1)}.`;
}

// Ao reabrir a capa guardada: cada espaço volta com a foto do Drive que estava nele (se ainda existir na pasta);
// os espaços que sobrarem recebem as próximas fotos da pasta, na ordem.
export function planCoverPhotos(files, savedIds = [], count = 3) {
  const byId = new Map(files.map(file => [file.id, file]));
  const plan = Array.from({ length: count }, (_, index) => {
    const file = byId.get(savedIds?.[index]);
    return file ? { file, saved: true } : null;
  });
  const used = new Set(plan.filter(Boolean).map(item => item.file.id));
  const spare = files.filter(file => !used.has(file.id));
  return plan.map(item => item || (spare.length ? { file: spare.shift(), saved: false } : null));
}

// ===== Legenda do post =====
const TYPE_TITLES = { Comercial: 'Imóvel comercial', Outro: 'Imóvel' };
const LAND_TYPES = ['Lote', 'Terreno'];
const plural = (count, singular, pluralForm) => `${count} ${Number(count) === 1 ? singular : pluralForm}`;
const squareMeters = value => (Number(value) > 0 ? `${Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m²` : '');
const hashtag = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

function propertyDetails(property) {
  if (!property) return [];
  if (LAND_TYPES.includes(property.propertyType)) return [squareMeters(property.landArea || property.area)].filter(Boolean);
  return [
    Number(property.bedrooms) > 0 ? plural(property.bedrooms, 'dormitório', 'dormitórios') : '',
    Number(property.suites) > 0 ? plural(property.suites, 'suíte', 'suítes') : '',
    Number(property.bathrooms) > 0 ? plural(property.bathrooms, 'banheiro', 'banheiros') : '',
    Number(property.parkingSpaces) > 0 ? plural(property.parkingSpaces, 'vaga', 'vagas') : '',
    squareMeters(property.area),
    Number(property.landArea) > 0 && property.landArea !== property.area ? `terreno de ${squareMeters(property.landArea)}` : '',
  ].filter(Boolean);
}

// Legenda pronta para o Instagram com o que está na capa (e, havendo imóvel, quartos, vagas e área).
export function buildCoverCaption({ values = {}, showEntrada = true, showParcelas = true, tags = {}, property = null } = {}) {
  const v = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value ?? '').trim()]));
  const type = TYPE_TITLES[property?.propertyType] || property?.propertyType || 'Imóvel';
  const place = [v.bairro, v.cidade].filter(Boolean).join(', ');
  const conditions = [
    v.preco ? `💰 R$ ${v.preco}` : '',
    showEntrada && v.entrada ? `✅ Entrada de R$ ${v.entrada}` : '',
    showParcelas && v.parcelas ? `✅ Parcelas de R$ ${v.parcelas}` : '',
    tags.doc ? '📄 Documentação inclusa' : '',
  ].filter(Boolean);
  const details = propertyDetails(property);
  const hashtags = [...new Set(['imoveis', 'imovelavenda', `${hashtag(type)}avenda`, hashtag(v.cidade), hashtag(v.bairro)].filter(Boolean))];
  const blocks = [
    [`🏡 ${type} à venda${place ? ` em ${place}` : ''}`, tags.preco ? '⬇️ BAIXOU O PREÇO!' : ''].filter(Boolean),
    conditions,
    details.length ? [`📐 ${details.join(' · ')}`] : [],
    ['📲 Chame no direct ou no WhatsApp e agende sua visita!', property?.code ? `Código: ${property.code}` : ''].filter(Boolean),
    [hashtags.map(tag => `#${tag}`).join(' ')],
  ];
  return blocks.filter(block => block.length).map(block => block.join('\n')).join('\n\n');
}

function fitSize(ctx, text, weight, size, max) {
  ctx.font = font(weight, size);
  const measured = ctx.measureText(text).width;
  return measured > max ? size * max / measured : size;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (r && ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function drawSlot(ctx, layout, index, image, frame, shadeFrom) {
  const slot = layout.slots[index];
  ctx.save();
  roundedRect(ctx, slot.x, slot.y, slot.w, slot.h, slot.r);
  ctx.clip();
  if (!image) {
    const gradient = ctx.createLinearGradient(0, slot.y, 0, slot.y + slot.h);
    gradient.addColorStop(0, '#5d6f86');
    gradient.addColorStop(1, '#26364d');
    ctx.fillStyle = gradient;
    ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.textAlign = 'center';
    const main = index === 0;
    const cy = main ? slot.y + slot.h * 0.5 : slot.y + slot.h * 0.38;
    ctx.font = font(700, main ? 26 : 20);
    ctx.fillText(`Foto ${index + 1}`, slot.x + slot.w / 2, cy - 14);
    ctx.font = font(600, main ? 20 : 15);
    ctx.fillText('clique ou arraste aqui', slot.x + slot.w / 2, cy + 14);
  } else {
    const { dx, dy, w, h } = photoPlacement(slot, image, frame);
    ctx.drawImage(image, dx, dy, w, h);
  }
  if (shadeFrom) {
    const bottom = slot.y + slot.h;
    const gradient = ctx.createLinearGradient(0, shadeFrom, 0, bottom);
    gradient.addColorStop(0, 'rgba(6,24,49,0)');
    gradient.addColorStop(1, 'rgba(6,24,49,.55)');
    ctx.fillStyle = gradient;
    ctx.fillRect(slot.x, shadeFrom, slot.w, bottom - shadeFrom);
  }
  ctx.restore();
}

function drawTags(ctx, layout, tags, tagImages) {
  const { x, y, h } = layout.tag;
  let left = x;
  for (const { id } of COVER_TAGS) {
    const image = tagImages?.[id];
    if (!tags?.[id] || !image?.naturalWidth) continue;
    const w = h * image.naturalWidth / image.naturalHeight;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(image, left, y, w, h);
    ctx.restore();
    left += w + 12;
  }
}

// Faixa de entrada/parcelas: centralizada em `cx` (vertical) ou com o texto terminando em `right` (quadrada).
function bar(ctx, label, value, y, h, size, options) {
  ctx.font = font(600, size);
  const prefix = `${label} `;
  const prefixWidth = ctx.measureText(prefix).width;
  ctx.font = font(900, size);
  const textWidth = prefixWidth + ctx.measureText(value).width;
  let textX, left, right;
  if (options.cx != null) {
    textX = options.cx - textWidth / 2;
    left = textX - options.pad;
    right = options.cx + textWidth / 2 + options.pad;
  } else {
    textX = options.right - textWidth;
    left = textX - 38;
    right = options.U;
  }
  ctx.fillStyle = C.navy;
  ctx.fillRect(left, y, right - left, h);
  const baseline = y + h / 2 + size * 0.35;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = font(600, size);
  ctx.fillText(prefix, textX, baseline);
  ctx.fillStyle = C.gold;
  ctx.font = font(900, size);
  ctx.fillText(value, textX + prefixWidth, baseline);
}

function bars(ctx, cover, options) {
  const { values, showEntrada, showParcelas } = cover;
  let y = options.y1;
  if (showEntrada && values.entrada) {
    bar(ctx, 'ENTRADA', `R$ ${values.entrada.toUpperCase()}`, options.y1, options.h1, options.s1, options);
    y = options.y2;
  }
  if (showParcelas && values.parcelas) {
    bar(ctx, 'PARCELAS', `R$ ${values.parcelas.toUpperCase()}`, y, options.h2, options.s2, { ...options, pad: options.pad2, right: options.right2 });
  }
}

// Cidade, bairro, valor com os traços dourados e o botão.
function info(ctx, values, cx, m, maxBairro) {
  ctx.textAlign = 'center';
  if (values.cidade) {
    ctx.fillStyle = C.blue;
    ctx.font = font(600, fitSize(ctx, values.cidade, 600, m.cs, 520));
    ctx.fillText(values.cidade, cx, m.cb);
  }
  if (values.bairro) {
    const text = values.bairro.toUpperCase();
    ctx.fillStyle = C.navy;
    ctx.font = font(900, fitSize(ctx, text, 900, m.bs, maxBairro));
    ctx.fillText(text, cx, m.bb);
  }
  if (values.preco) {
    const text = `R$ ${values.preco}`;
    ctx.font = font(600, fitSize(ctx, text, 600, m.ps, 460));
    const w = ctx.measureText(text).width;
    ctx.fillStyle = C.blue;
    ctx.fillText(text, cx, m.pb);
    ctx.fillStyle = C.gold;
    ctx.fillRect(cx - w / 2 - 17 - m.ll, m.ly, m.ll, 10);
    ctx.fillRect(cx + w / 2 + 17, m.ly, m.ll, 10);
  }
  if (values.botao) {
    const text = values.botao.toUpperCase();
    ctx.font = font(700, m.ts);
    const w = Math.max(m.tw, ctx.measureText(text).width + m.tp);
    roundedRect(ctx, cx - w / 2, m.ty, w, m.th, 4);
    ctx.fillStyle = C.paper;
    ctx.fill();
    ctx.lineWidth = m.tl;
    ctx.strokeStyle = C.gold;
    ctx.stroke();
    ctx.fillStyle = C.slate;
    ctx.fillText(text, cx, m.tb);
  }
}

function dots(ctx, xs, y, rows) {
  ctx.fillStyle = C.dots;
  for (const gx of xs) for (let row = 0; row < rows; row += 1) for (let col = 0; col < 4; col += 1) {
    ctx.beginPath();
    ctx.arc(gx + col * 15.5, y + row * 13.2, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSquare(ctx, cover) {
  const layout = COVER_LAYOUTS.sq, U = layout.U;
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, U, U);
  drawSlot(ctx, layout, 0, cover.photos[0], cover.frames[0], 540);
  drawTags(ctx, layout, cover.tags, cover.tagImages);
  bars(ctx, cover, { U, right: 862, right2: 855, y1: 76, h1: 52, s1: 39.7, y2: 135, h2: 43, s2: 30.3 });
  const roof = dy => {
    ctx.beginPath();
    ctx.moveTo(-2, 720 + dy); ctx.lineTo(U / 2, 657 + dy); ctx.lineTo(U + 2, 720 + dy);
    ctx.lineTo(U + 2, U + 2); ctx.lineTo(-2, U + 2); ctx.closePath();
  };
  ctx.fillStyle = C.goldLight; roof(-6); ctx.fill();
  ctx.fillStyle = C.paper; roof(0); ctx.fill();
  info(ctx, cover.values, U / 2, { cs: 33.6, cb: 711, bs: 53.4, bb: 766, ps: 50.6, pb: 826, ly: 806, ll: 116, ts: 14.3, tw: 166, tp: 60, ty: 848, th: 32, tl: 2.4, tb: 869 }, 820);
  dots(ctx, [30, 825], 829, 5);
}

function drawVertical(ctx, cover) {
  const layout = COVER_LAYOUTS.vt, U = layout.U, H = layout.H;
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, U, H);
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 1196, U, H - 1196);
  drawSlot(ctx, layout, 0, cover.photos[0], cover.frames[0], 0);
  drawSlot(ctx, layout, 1, cover.photos[1], cover.frames[1], 960);
  drawSlot(ctx, layout, 2, cover.photos[2], cover.frames[2], 960);
  drawTags(ctx, layout, cover.tags, cover.tagImages);
  bars(ctx, cover, { cx: U / 2, pad: 46, pad2: 52, y1: 685, h1: 63, s1: 47.9, y2: 752, h2: 52, s2: 36.6 });
  // Faixa clara: telhado em cima, curva embaixo, contorno dourado.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-6, 1146); ctx.lineTo(U / 2, 1098); ctx.lineTo(U + 6, 1146); ctx.lineTo(U + 6, 1314);
  ctx.quadraticCurveTo(U / 2, 1400, -6, 1314); ctx.closePath();
  ctx.shadowColor = 'rgba(6,24,49,.45)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = C.paper;
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 5.25;
  ctx.strokeStyle = C.gold;
  ctx.stroke();
  info(ctx, cover.values, U / 2, { cs: 33.9, cb: 1149, bs: 53.8, bb: 1212, ps: 51, pb: 1275, ly: 1256, ll: 117, ts: 12.9, tw: 150, tp: 56, ty: 1337, th: 29, tl: 3.75, tb: 1356 }, 740);
  dots(ctx, [26, 740], 1243, 4);
}

// cover: { layout: 'sq' | 'vt', values: { entrada, parcelas, cidade, bairro, preco, botao }, showEntrada, showParcelas,
//          tags: { preco, doc }, tagImages: { preco, doc }, photos: [imagem | null], frames: [{ z, x, y }] }
// O canvas precisa ter o tamanho de saída do layout (outW × outH) multiplicado por `scale` (miniaturas usam menos de 1).
export function drawPostCover(ctx, cover, { scale = 1 } = {}) {
  const layout = COVER_LAYOUTS[cover.layout] || COVER_LAYOUTS.sq;
  const values = Object.fromEntries(Object.entries(cover.values || {}).map(([key, value]) => [key, String(value ?? '').trim()]));
  const normalized = { ...cover, values, photos: cover.photos || [], frames: cover.frames || [] };
  const k = layout.outW / layout.U * scale;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.textBaseline = 'alphabetic';
  (layout.id === 'sq' ? drawSquare : drawVertical)(ctx, normalized);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

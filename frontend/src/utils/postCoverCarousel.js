// As outras páginas do carrossel do Instagram, no padrão da capa retrato (que é a primeira página): uma foto por página,
// com o nome do cômodo se a pessoa quiser, e um fechamento com os dados do imóvel e o contato.
import { COVER_INK as C, COVER_LAYOUTS, coverFont as font, fitSize, photoPlacement } from './postCover.js';
import { COMPANY, propertyDetails, propertyTypeTitle } from './postCoverCaption.js';

export const MAX_CAROUSEL_PHOTOS = 8; // com a capa e o fechamento dá 10 páginas
export const CAROUSEL_START = 5; // quantas fotos entram sozinhas ao abrir o carrossel pela primeira vez
export const ROOM_LABELS = ['Fachada', 'Sala', 'Cozinha', 'Quarto', 'Suíte', 'Banheiro', 'Lavanderia', 'Garagem', 'Quintal', 'Área gourmet', 'Varanda', 'Lazer'];
const PAGE = COVER_LAYOUTS.pt;
export const PAGE_SLOT = { x: 0, y: 0, w: PAGE.U, h: PAGE.H, r: 0 };

function setup(ctx, scale) {
  const k = PAGE.outW / PAGE.U * scale;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.textBaseline = 'alphabetic';
}

// Foto na página inteira; com nome, uma faixa com o telhado da capa embaixo.
export function drawPhotoPage(ctx, { image, frame, label = '' }, { scale = 1 } = {}) {
  const { U, H } = PAGE;
  setup(ctx, scale);
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, U, H);
  if (image) {
    const { dx, dy, w, h } = photoPlacement(PAGE_SLOT, image, frame);
    ctx.drawImage(image, dx, dy, w, h);
  }
  const text = String(label || '').trim().toUpperCase();
  if (text) {
    const roof = dy => {
      ctx.beginPath();
      ctx.moveTo(-2, H - 82 + dy); ctx.lineTo(U / 2, H - 130 + dy); ctx.lineTo(U + 2, H - 82 + dy);
      ctx.lineTo(U + 2, H + 2); ctx.lineTo(-2, H + 2); ctx.closePath();
    };
    ctx.fillStyle = C.goldLight; roof(-6); ctx.fill();
    ctx.fillStyle = C.paper; roof(0); ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.navy;
    ctx.font = font(900, fitSize(ctx, text, 900, 46, U - 160));
    ctx.fillText(text, U / 2, H - 38);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Fechamento: logo, onde fica, o que tem, condições e por onde falar.
export function drawClosingPage(ctx, { values = {}, showEntrada, showParcelas, tags = {}, property = null, phone = '', logo = null }, { scale = 1 } = {}) {
  const { U, H } = PAGE;
  const v = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value ?? '').trim()]));
  const sold = tags.vendido === true;
  setup(ctx, scale);
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, U, H);
  ctx.textAlign = 'center';
  if (logo) {
    const w = 330, h = w * logo.height / logo.width;
    ctx.drawImage(logo, (U - w) / 2, 62, w, h);
  }
  const write = (text, weight, size, color, y, max = 760) => {
    ctx.fillStyle = color;
    ctx.font = font(weight, fitSize(ctx, text, weight, size, max));
    ctx.fillText(text, U / 2, y);
  };
  write(sold ? 'Este já foi. O próximo pode ser o seu!' : 'Gostou? Venha conhecer.', 600, 38, '#FFFFFF', 372);
  const details = propertyDetails(property);
  const lines = [];
  for (const item of details) {
    const last = lines.at(-1);
    if (last && `${last}, ${item}`.length <= 36) lines[lines.length - 1] = `${last}, ${item}`; else lines.push(item);
  }
  const conditions = sold ? [] : [
    v.preco && ['VALOR', `R$ ${v.preco}`],
    showEntrada && v.entrada && ['ENTRADA', `R$ ${v.entrada}`],
    showParcelas && v.parcelas && ['PARCELAS', `R$ ${v.parcelas}`],
  ].filter(Boolean);
  // O quadro claro com o telhado da capa; o texto fica centralizado nele.
  const top = 480, bottom = 900;
  const roof = dy => {
    ctx.beginPath();
    ctx.moveTo(-2, top + dy); ctx.lineTo(U / 2, top - 63 + dy); ctx.lineTo(U + 2, top + dy);
    ctx.lineTo(U + 2, bottom); ctx.lineTo(-2, bottom); ctx.closePath();
  };
  ctx.fillStyle = C.goldLight; roof(-6); ctx.fill();
  ctx.fillStyle = C.paper; roof(0); ctx.fill();
  ctx.fillStyle = C.gold;
  ctx.fillRect(0, bottom, U, 6);
  const rows = [
    { text: [propertyTypeTitle(property), v.cidade].filter(Boolean).join(' em '), weight: 600, size: 32, color: C.blue, height: 46 },
    v.bairro && { text: v.bairro.toUpperCase(), weight: 900, size: 52, color: C.navy, height: 64 },
    ...lines.map((text, index) => ({ text, weight: 600, size: 30, color: C.slate, height: index ? 42 : 54 })),
  ].filter(Boolean);
  const height = rows.reduce((sum, row) => sum + row.height, 0) + (conditions.length ? 108 : 0);
  let y = top - 14 + (bottom - top + 14 - height) / 2;
  for (const row of rows) { y += row.height; write(row.text, row.weight, row.size, row.color, y - 10, 800); }
  if (conditions.length) {
    const column = (U - 100) / conditions.length;
    conditions.forEach(([label, value], index) => {
      const cx = 50 + column * (index + .5);
      ctx.fillStyle = C.blue;
      ctx.font = font(700, 20);
      ctx.fillText(label, cx, y + 46);
      ctx.fillStyle = C.gold;
      ctx.font = font(900, fitSize(ctx, value, 900, 40, column - 24));
      ctx.fillText(value, cx, y + 90);
    });
  }
  write('Chame no WhatsApp', 600, 28, '#C9D6E4', 966);
  write(phone || COMPANY.phone, 900, 60, '#FFFFFF', 1030);
  write(`${COMPANY.site}   ${COMPANY.creci}`, 600, 24, '#C9D6E4', 1082);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

const slug = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60);
// Numerados, para o celular e o Instagram manterem a ordem.
export const carouselFileName = (index, bairro) => `carrossel-${slug(bairro) || 'imovel'}-${String(index + 1).padStart(2, '0')}.jpg`;
export const carouselZipName = bairro => `carrossel-${slug(bairro) || 'imovel'}.zip`;

// A legenda que acompanha a capa, montada com o que está na arte e, havendo imóvel, com os dados do cadastro.
// Três jeitos: completa (Instagram), curta (Instagram) e para WhatsApp (negrito com asteriscos, sem hashtags).

export const MAX_CAPTION = 2200; // limite do Instagram
export const CAPTION_STYLES = [
  { value: 'completa', label: 'Completa' },
  { value: 'curta', label: 'Curta' },
  { value: 'whatsapp', label: 'WhatsApp' },
];
// Contato da imobiliária (o mesmo do rodapé do contrato). Quem monta a capa pode trocar só o telefone.
export const COMPANY = Object.freeze({ phone: '(19) 98293-8955', creci: 'CRECI 43789J', site: 'motiveimoveis.com' });

const TYPE_TITLES = { Comercial: 'Imóvel comercial', Outro: 'Imóvel' };
const LAND_TYPES = ['Lote', 'Terreno'];
const plural = (count, singular, pluralForm) => `${count} ${Number(count) === 1 ? singular : pluralForm}`;
const squareMeters = value => (Number(value) > 0 ? `${Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m²` : '');
const hashtag = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

export const propertyTypeTitle = property => TYPE_TITLES[property?.propertyType] || property?.propertyType || 'Imóvel';

// "3 dormitórios", "1 suíte", "120 m²"…
export function propertyDetails(property) {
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

const joined = blocks => blocks.map(block => block.filter(Boolean)).filter(block => block.length).map(block => block.join('\n')).join('\n\n');

// `contact`: { phone } assina a legenda com telefone e CRECI; sem ele, ela sai sem assinatura.
export function buildCoverCaption({ values = {}, showEntrada = true, showParcelas = true, tags = {}, property = null, style = 'completa', contact = null } = {}) {
  const v = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value ?? '').trim()]));
  const type = propertyTypeTitle(property);
  const place = [v.bairro, v.cidade].filter(Boolean).join(', ');
  const where = place ? ` em ${place}` : '';
  const sold = tags.vendido === true;
  const details = propertyDetails(property);
  const code = property?.code ? `Código: ${property.code}` : '';
  const phone = contact ? contact.phone || COMPANY.phone : '';
  const hashtags = [...new Set(['imoveis', ...(sold ? ['vendido'] : ['imovelavenda', `${hashtag(type)}avenda`]), hashtag(v.cidade), hashtag(v.bairro)].filter(Boolean))].map(tag => `#${tag}`);

  if (style === 'whatsapp') {
    const link = /^https?:\/\//i.test(property?.sourceUrl || '') ? property.sourceUrl : '';
    if (sold) return joined([[`*${type} vendido${where}* 🎉`], ['Quer vender ou comprar o seu? É só responder esta mensagem.'], contact ? [`Motive Imóveis, ${COMPANY.creci}`] : []]);
    return joined([
      [`*${type} à venda${where}*`, tags.preco && '⬇️ *Baixou o preço!*', tags.novo && '✨ Acabou de chegar'],
      [
        v.preco && `*Valor:* R$ ${v.preco}`,
        showEntrada && v.entrada && `*Entrada:* R$ ${v.entrada}`,
        showParcelas && v.parcelas && `*Parcelas:* R$ ${v.parcelas}`,
      ],
      [...details, tags.doc && 'documentação inclusa', tags.fgts && 'aceita FGTS', tags.mcmv && 'Minha Casa, Minha Vida', tags.pronto && 'pronto para morar', tags.exclusivo && 'imóvel exclusivo'].filter(Boolean).map(item => `• ${item[0].toUpperCase()}${item.slice(1)}`),
      [link && `Fotos e detalhes: ${link}`, 'Quer visitar? É só responder esta mensagem.', code],
      contact ? [`Motive Imóveis, ${COMPANY.creci}`] : [],
    ]);
  }

  const signature = contact ? [`📞 ${phone}`, `Motive Imóveis, ${COMPANY.creci}`] : [];
  if (sold) return joined([[`🎉 VENDIDO! ${type}${where}`], ['Mais uma família de casa nova. Quer vender ou comprar o seu? Chame no direct ou no WhatsApp!'], signature, [hashtags.join(' ')]]);
  const conditions = [
    v.preco && `💰 R$ ${v.preco}`,
    showEntrada && v.entrada && `✅ Entrada de R$ ${v.entrada}`,
    showParcelas && v.parcelas && `✅ Parcelas de R$ ${v.parcelas}`,
    tags.doc && '📄 Documentação inclusa',
    tags.fgts && '✅ Aceita FGTS',
    tags.mcmv && '✅ Minha Casa, Minha Vida',
    tags.pronto && '🔑 Pronto para morar',
  ];
  const news = [tags.preco && '⬇️ BAIXOU O PREÇO!', tags.novo && '✨ ACABOU DE CHEGAR!', tags.exclusivo && '⭐ Imóvel exclusivo'];
  if (style === 'curta') {
    const price = [v.preco && `R$ ${v.preco}`, showEntrada && v.entrada && `entrada de R$ ${v.entrada}`, showParcelas && v.parcelas && `parcelas de R$ ${v.parcelas}`].filter(Boolean).join(', ');
    return joined([[`🏡 ${type} à venda${where}`, ...news, price && `💰 ${price}`, '📲 Chame no direct e agende sua visita!'], signature, [hashtags.slice(0, 5).join(' ')]]);
  }
  return joined([
    [`🏡 ${type} à venda${where}`, ...news],
    conditions,
    details.length ? [`📐 ${details.join(' · ')}`] : [],
    ['📲 Chame no direct ou no WhatsApp e agende sua visita!', code],
    signature,
    [hashtags.join(' ')],
  ]);
}

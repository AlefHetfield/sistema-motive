export const PROPERTY_STATUSES = ['Disponível', 'Com engenharia', 'Em negociação', 'Indisponível', 'Confirmando disponibilidade'];
// À venda: o que se oferece a um interessado, se publica e se fotografa.
export const OFFERED_STATUSES = ['Disponível', 'Com engenharia'];

// A partir desta idade (ou nunca confirmada) a disponibilidade precisa ser revisada.
export const AVAILABILITY_REVIEW_DAYS = 15;

const normalizeCity = value => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLocaleLowerCase('pt-BR');

const PROPERTY_CITY_COLORS = {
  sumare: '#0288d1',
  'nova odessa': '#9c27b0',
  hortolandia: '#ffea00',
  americana: '#0f9d58',
  paulinia: '#757575',
  campinas: '#000000',
  'monte mor': '#ff5252',
};

export const PROPERTY_CITY_PRIORITY = ['Sumaré', 'Nova Odessa', 'Hortolândia', 'Americana', 'Paulínia', 'Campinas', 'Monte Mor'];
export const DEFAULT_PROPERTY_CITY_COLOR = '#757575';
export const propertyCityColor = city => PROPERTY_CITY_COLORS[normalizeCity(city)] || DEFAULT_PROPERTY_CITY_COLOR;
// A cor do pin é sempre a da cidade; o status é uma marca no desenho (propertyMarkers.js).
export const propertyMarkerColor = property => propertyCityColor(property?.city);

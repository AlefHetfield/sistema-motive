// Configuração do terreno das casas e sobrados, calculada pela metragem do terreno:
// até 125 m² é Meio, acima de 125 e abaixo de 250 m² é Intermediário, 250 m² ou mais é Inteiro.
// A mesma regra está em api/landConfiguration.js (o teste confere as duas).
export const LAND_CONFIGURATION_TYPES = ['Casa', 'Sobrado'];
export const LAND_CONFIGURATIONS = ['Meio', 'Intermediário', 'Inteiro'];
export const LAND_CONFIGURATION_RANGES = { Meio: 'até 125 m²', Intermediário: '126 a 249 m²', Inteiro: '250 m² ou mais' };

export function landConfigurationFromArea(landArea) {
  if (landArea === null || landArea === undefined || landArea === '') return null;
  const area = Number(landArea);
  if (!Number.isFinite(area) || area <= 0) return null;
  if (area <= 125) return 'Meio';
  if (area < 250) return 'Intermediário';
  return 'Inteiro';
}

// O que o mapa mostra e filtra: pela metragem quando ela existe; senão, a escolha manual salva.
export function propertyLandConfiguration(property) {
  if (!LAND_CONFIGURATION_TYPES.includes(property?.propertyType)) return null;
  return landConfigurationFromArea(property.landArea) || property.landConfiguration || null;
}

export const landConfigurationOptionLabel = value => `${value} · ${LAND_CONFIGURATION_RANGES[value]}`;

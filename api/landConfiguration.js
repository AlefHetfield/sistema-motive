// Configuração do terreno das casas e sobrados, calculada pela metragem do terreno:
// até 125 m² é Meio, acima de 125 e abaixo de 250 m² é Intermediário, 250 m² ou mais é Inteiro.
// A mesma regra está em frontend/src/utils/landConfiguration.js (o teste confere as duas).
export const LAND_CONFIGURATION_TYPES = ['Casa', 'Sobrado'];

export function landConfigurationFromArea(landArea) {
  if (landArea === null || landArea === undefined || landArea === '') return null;
  const area = Number(landArea);
  if (!Number.isFinite(area) || area <= 0) return null;
  if (area <= 125) return 'Meio';
  if (area < 250) return 'Intermediário';
  return 'Inteiro';
}

// Cadastro completo (criar, editar, importar): casa/sobrado com metragem é classificado pela metragem;
// sem metragem, vale a escolha manual; outros tipos não têm configuração de terreno.
export function withLandConfiguration(data) {
  if (!LAND_CONFIGURATION_TYPES.includes(data.propertyType)) {
    data.landConfiguration = null;
    return data;
  }
  data.landConfiguration = landConfigurationFromArea(data.landArea) || data.landConfiguration || null;
  return data;
}

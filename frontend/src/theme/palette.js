// Paleta do sistema: a única fonte das cores da interface. O tailwind.config.js monta as classes e as
// variáveis de CSS a partir daqui. Azul (o do logo, mais escuro) é o que anda e a ação principal;
// tijolo, só o que parou ou pede atenção.
export const brand = {
  marca: '#15466A',
  marcaClara: '#D2E6F8',
  grafite: '#343F4D',
  nevoa: '#EEF0F3',
  folha: '#FFFFFF',
  tijolo: '#C8501E',
};

export const scales = {
  // Neutro: textos, linhas e fundos.
  grafite: { 50: '#F5F8F9', 100: '#EEF0F3', 200: '#DADFE3', 300: '#BEC5CC', 400: '#6C757D', 500: '#5B646D', 600: '#49565C', 700: '#3D4954', 800: '#343F4D', 900: '#232C37', 950: '#161D25' },
  marca: { 50: '#EEF5FC', 100: '#DEEDFB', 200: '#D2E6F8', 300: '#ABCEEC', 400: '#6AA4D6', 500: '#3C79AB', 600: '#1E5F90', 700: '#15466A', 800: '#103552', 900: '#0B283E', 950: '#061A2A' },
  tijolo: { 50: '#FDF2EC', 100: '#FBE3D7', 200: '#F5C6B0', 300: '#EDA281', 400: '#DF7547', 500: '#C8501E', 600: '#B34417', 700: '#963812', 800: '#7A2F12', 900: '#632812', 950: '#381306' },
  // Informação sem urgência: o grafite do logo, um pouco mais frio que o neutro.
  aco: { 50: '#F1F4F6', 100: '#E3E8EC', 200: '#CAD3DB', 300: '#A7B4C0', 400: '#7A8A9A', 500: '#5C6C7C', 600: '#4A5968', 700: '#3B4857', 800: '#343F4D', 900: '#252E39', 950: '#171D25' },
  // Erro e exclusão: puxado para o vinho, para não se confundir com o tijolo.
  rubi: { 50: '#FCF0F2', 100: '#F9DEE3', 200: '#F1BAC4', 300: '#E58C9C', 400: '#D25670', 500: '#BE2F4D', 600: '#A8213F', 700: '#8B1933', 800: '#72172C', 900: '#5E1728', 950: '#340914' },
};

export const lightTheme = {
  primary: brand.marca,
  'primary-hover': '#103552',
  background: brand.nevoa,
  surface: brand.folha,
  'surface-muted': '#F5F8F9',
  'surface-raised': brand.folha,
  control: brand.folha,
  'control-hover': '#F5F8F9',
  'text-primary': '#232C37',
  'text-secondary': '#49565C',
  'text-muted': '#5B646D',
  border: '#DADFE3',
  link: brand.marca,
  alert: '#963812',
};

export const darkTheme = {
  primary: '#316895',
  'primary-hover': '#3A78AA',
  background: '#0F1C27',
  surface: '#162736',
  'surface-muted': '#13212D',
  'surface-raised': '#1E3345',
  control: '#12222F',
  'control-hover': '#1C3041',
  'text-primary': '#E9EFF6',
  'text-secondary': '#B0BECB',
  'text-muted': '#92A5B7',
  border: '#2B4155',
  link: '#9CCAF4',
  alert: '#F2A27E',
};

const channels = hex => [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16));

// "21 70 106": o formato que o Tailwind usa para aceitar transparência (bg-primary/10).
export const rgbChannels = hex => channels(hex).join(' ');

const luminance = hex => {
  const [red, green, blue] = channels(hex).map(value => value / 255).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
};

// Contraste entre duas cores (WCAG), de 1 a 21.
export function contrast(first, second) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

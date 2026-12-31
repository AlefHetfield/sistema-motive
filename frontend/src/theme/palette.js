// Paleta do sistema: a única fonte das cores da interface. O tailwind.config.js monta as classes e as
// variáveis de CSS a partir daqui. Verde é o que anda e a ação principal; tijolo, só o que parou ou pede atenção.
export const brand = {
  mata: '#0E4D45',
  menta: '#CFEBDD',
  grafite: '#343F4D',
  nevoa: '#EDF1F0',
  folha: '#FFFFFF',
  tijolo: '#C8501E',
};

export const scales = {
  // Neutro: textos, linhas e fundos.
  grafite: { 50: '#F5F8F7', 100: '#EDF1F0', 200: '#D9E0DE', 300: '#BCC7C4', 400: '#697777', 500: '#586668', 600: '#49565C', 700: '#3D4954', 800: '#343F4D', 900: '#232C37', 950: '#161D25' },
  mata: { 50: '#EEF7F2', 100: '#DDF1E6', 200: '#CFEBDD', 300: '#A5D6C0', 400: '#63B096', 500: '#2A8570', 600: '#17695B', 700: '#0E4D45', 800: '#0A3B35', 900: '#072C28', 950: '#041D1A' },
  tijolo: { 50: '#FDF2EC', 100: '#FBE3D7', 200: '#F5C6B0', 300: '#EDA281', 400: '#DF7547', 500: '#C8501E', 600: '#B34417', 700: '#963812', 800: '#7A2F12', 900: '#632812', 950: '#381306' },
  // Informação sem urgência: o grafite do logo, um pouco mais frio que o neutro.
  aco: { 50: '#F1F4F6', 100: '#E3E8EC', 200: '#CAD3DB', 300: '#A7B4C0', 400: '#7A8A9A', 500: '#5C6C7C', 600: '#4A5968', 700: '#3B4857', 800: '#343F4D', 900: '#252E39', 950: '#171D25' },
  // Erro e exclusão: puxado para o vinho, para não se confundir com o tijolo.
  rubi: { 50: '#FCF0F2', 100: '#F9DEE3', 200: '#F1BAC4', 300: '#E58C9C', 400: '#D25670', 500: '#BE2F4D', 600: '#A8213F', 700: '#8B1933', 800: '#72172C', 900: '#5E1728', 950: '#340914' },
};

export const lightTheme = {
  primary: brand.mata,
  'primary-hover': '#0A3B35',
  background: brand.nevoa,
  surface: brand.folha,
  'surface-muted': '#F5F8F7',
  'surface-raised': brand.folha,
  control: brand.folha,
  'control-hover': '#F5F8F7',
  'text-primary': '#232C37',
  'text-secondary': '#49565C',
  'text-muted': '#586668',
  border: '#D9E0DE',
  link: brand.mata,
  alert: '#963812',
};

export const darkTheme = {
  primary: '#1B7364',
  'primary-hover': '#218473',
  background: '#0F1E1B',
  surface: '#162A26',
  'surface-muted': '#122320',
  'surface-raised': '#1D3631',
  control: '#12241F',
  'control-hover': '#1C332E',
  'text-primary': '#E8F1ED',
  'text-secondary': '#ADC2BA',
  'text-muted': '#90A9A0',
  border: '#2B453E',
  link: '#8FD6BC',
  alert: '#F2A27E',
};

const channels = hex => [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16));

// "14 77 69": o formato que o Tailwind usa para aceitar transparência (bg-primary/10).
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

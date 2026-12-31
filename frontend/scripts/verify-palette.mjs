// Paleta do sistema: valores aprovados, contraste dos textos e nenhum resto do azul antigo nas telas refeitas.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { brand, contrast, darkTheme, lightTheme, scales } from '../src/theme/palette.js';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const MINIMUM = 4.5;
const readable = (text, background, where) => {
  const ratio = contrast(text, background);
  assert.ok(ratio >= MINIMUM, `${where}: ${text} em ${background} tem ${ratio.toFixed(2)}:1`);
};

test('as cores da marca são as aprovadas', () => {
  assert.deepEqual(brand, { mata: '#0E4D45', menta: '#CFEBDD', grafite: '#343F4D', nevoa: '#EDF1F0', folha: '#FFFFFF', tijolo: '#C8501E' });
});

test('contrast segue a fórmula da WCAG', () => {
  assert.equal(contrast('#000000', '#FFFFFF'), 21);
  assert.equal(contrast('#FFFFFF', '#FFFFFF'), 1);
});

test('texto legível em toda escala: tons 400 a 900 no branco, 700 no tom 50 e 100, branco nos tons cheios', () => {
  for (const [name, scale] of Object.entries(scales)) {
    for (const step of [600, 700, 800, 900]) readable(scale[step], '#FFFFFF', `${name}-${step} no branco`);
    readable(scale[700], scale[50], `${name}-700 em ${name}-50`);
    readable(scale[700], scale[100], `${name}-700 em ${name}-100`);
    readable('#FFFFFF', scale[600], `branco em ${name}-600`);
  }
  for (const step of [400, 500]) readable(scales.grafite[step], '#FFFFFF', `grafite-${step} no branco`);
  readable(scales.grafite[500], brand.nevoa, 'texto secundário na névoa');
  readable('#FFFFFF', brand.tijolo, 'branco no tijolo');
});

test('texto legível nas superfícies dos dois temas', () => {
  for (const [name, theme] of Object.entries({ claro: lightTheme, escuro: darkTheme })) {
    for (const surface of ['background', 'surface', 'surface-muted', 'surface-raised']) {
      for (const text of ['text-primary', 'text-secondary', 'text-muted', 'link', 'alert']) readable(theme[text], theme[surface], `${name}: ${text} em ${surface}`);
    }
    readable('#FFFFFF', theme.primary, `${name}: branco no botão principal`);
  }
});

test('texto legível no topo verde e na faixa das etapas, nos dois temas', async () => {
  const css = await read('src/components/processTrack.css');
  const block = (pattern, source = css) => Object.fromEntries([...source.match(pattern)[1].matchAll(/--([a-z-]+): (#[0-9a-f]{6})/g)].map(([, name, value]) => [name, value]));
  // A cor do topo fica no index.css: o login também a usa, sem a faixa das etapas.
  const light = { ...block(/:root \{([^}]+)\}/, await read('src/index.css')), ...block(/:root \{([^}]+)\}/) };
  const dark = { ...light, ...block(/:root\[data-theme="dark"\] \{([^}]+)\}/) };
  const band = block(/\.process-band \.process-track \{([^}]+)\}/);
  for (const [theme, colors] of [['claro', light], ['escuro', dark], ['claro no topo', { ...light, ...band }], ['escuro no topo', { ...dark, ...band }]]) {
    for (const fill of ['track-fill', 'track-fill-hover', 'track-rest']) readable(colors['track-text'], colors[fill], `${theme}: nome em ${fill}`);
    readable(colors['track-alert'], colors['track-fill'], `${theme}: aviso`);
    readable(colors['track-active-text'], colors['track-active'], `${theme}: escolhida`);
    readable(colors['track-active-alert'], colors['track-active'], `${theme}: aviso da escolhida`);
    if (!theme.includes('topo')) readable(colors['track-empty-text'], colors['track-empty'], `${theme}: vazia`);
  }
  readable('#FFFFFF', light.band, 'branco no topo');
  readable(brand.menta, light.band, 'menta no topo');
  // Vazia no topo: branco a 10% sobre a mata.
  readable(brand.menta, '#265F58', 'etapa vazia no topo');
  readable(scales.tijolo[300], light.band, 'aviso no topo');
});

// Cada etapa do visual novo acrescenta aqui os arquivos que refez.
const REDONE = [
  'index.html', 'tailwind.config.js', 'src/index.css', 'src/theme.css', 'src/toasts.css', 'src/utils/theme.js',
  'src/components/processTrack.css', 'src/components/LoadingAnimation.jsx', 'src/components/LoadingSpinner.jsx', 'src/components/AppLayout.jsx', 'src/components/ui/Button.jsx', 'src/components/ui/styles.js', 'src/pages/Dashboard.jsx', 'src/pages/Login.jsx', 'src/components/loginSteps.css', 'src/pages/ClientsList.jsx',
  'src/components/KanbanBoard.jsx', 'src/components/KanbanColumn.jsx', 'src/components/KanbanCard.jsx',
];
// Etapa 2: Tarefas, Agenda, Imóveis e Notas.
const WORK_SCREENS = [
  ...['Tasks', 'Calendar', 'Notes', 'PropertiesWorkspace', 'PropertiesMap', 'Engineerings', 'PropertyProspects'].map(name => `src/pages/${name}.jsx`),
  'src/components/TaskEditor.jsx', 'src/components/ui/Band.jsx', 'src/components/ui/FeedbackState.jsx',
];
const WORK_FOLDERS = ['tasks', 'notes', 'engineering', 'prospects', 'properties'];
const workFiles = async () => [...WORK_SCREENS, ...(await Promise.all(WORK_FOLDERS.map(async folder =>
  (await readdir(new URL(`../src/components/${folder}`, import.meta.url))).filter(name => /\.(jsx|js|css)$/.test(name)).map(name => `src/components/${folder}/${name}`)))).flat()];
const OLD_BLUES = /#(315B78|274D68|172F43|203F56|DDE4E8|BAC9D2|41779B|457B9F|EEF2F4|96C4E3|101923|192733)|rgba\((49, 91, 120|23, 47, 67)/i;

test('nenhum azul antigo nos arquivos já refeitos', async () => {
  for (const path of [...REDONE, ...await workFiles()]) assert.doesNotMatch(await read(path), OLD_BLUES, path);
});

test('telas de trabalho sem etiqueta em maiúsculas, degradê decorativo ou dourado', async () => {
  const files = await workFiles();
  assert.ok(files.length > 40, 'as pastas foram lidas');
  for (const path of files) assert.doesNotMatch(await read(path), /\buppercase\b|\bbg-gradient-|#(C08C35|E2B867|D99A35)/i, path);
});

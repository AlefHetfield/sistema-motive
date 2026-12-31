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
  assert.deepEqual(brand, { marca: '#15466A', marcaClara: '#D2E6F8', grafite: '#343F4D', nevoa: '#EEF0F3', folha: '#FFFFFF', tijolo: '#C8501E' });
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

test('texto legível na faixa do topo e na faixa das etapas, nos dois temas', async () => {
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
  readable(brand.marcaClara, light.band, 'azul claro no topo');
  // Vazia no topo: branco a 10% sobre o azul da faixa.
  readable(brand.marcaClara, '#2C5879', 'etapa vazia no topo');
  readable(scales.tijolo[300], light.band, 'aviso no topo');
});

// Cada etapa do visual novo acrescenta aqui os arquivos que refez.
const OLD_BLUES = /#(315B78|274D68|172F43|203F56|DDE4E8|BAC9D2|41779B|457B9F|EEF2F4|96C4E3|101923|192733)|rgba\((49, 91, 120|23, 47, 67)/i;
// Todo o código da interface está no visual novo. Ficam de fora só os papéis e as artes que o sistema gera
// (contrato, recibo, PDF da simulação, capas e marca-d'água): têm cores próprias e não mudam com o visual.
const GENERATED = /\/(ContractLivePreview\.jsx|ReceiptPreview\.jsx|housingSimulationPdf\.js|postCover\w*\.js|watermark\w*\.js)$/i;
const walk = async folder => (await Promise.all((await readdir(new URL(`../${folder}`, import.meta.url), { withFileTypes: true })).map(entry =>
  entry.isDirectory() ? walk(`${folder}/${entry.name}`) : /\.(jsx|js|css)$/.test(entry.name) ? [`${folder}/${entry.name}`] : []))).flat();
const screenFiles = async () => {
  const files = (await walk('src')).filter(path => !GENERATED.test(path));
  assert.ok(files.length > 120, 'as pastas foram lidas');
  return files;
};
const offenders = async pattern => (await Promise.all((await screenFiles()).map(async path => ((await read(path)).match(pattern) ? path : null)))).filter(Boolean);

test('nenhum azul antigo na interface', async () => {
  for (const path of ['index.html', 'tailwind.config.js']) assert.doesNotMatch(await read(path), OLD_BLUES, path);
  assert.deepEqual(await offenders(OLD_BLUES), []);
});

// A primeira versão do visual novo era verde; a cor da marca passou a ser o azul do logo.
const OLD_GREENS = /#(0E4D45|0A3B35|072C28|CFEBDD|DDF1E6|A5D6C0|63B096|2A8570|17695B|1B7364|218473|8FD6BC|162A26|0F1E1B|1D3631|EDF1F0|D9E0DE)\b|rgba?\((14|7|26|119|142|121|144)[ ,]+(77|44|47|200|209|175|210)[ ,]+(69|40|41|178|191|161|192)\b|-(mata|menta)\b/i;
test('nenhum resto do verde da primeira versão', async () => {
  for (const path of ['index.html', 'tailwind.config.js']) assert.doesNotMatch(await read(path), OLD_GREENS, path);
  assert.deepEqual(await offenders(OLD_GREENS), []);
});

test('sem degradê decorativo nem dourado nas telas', async () => {
  assert.deepEqual(await offenders(/\bbg-gradient-|#(C08C35|E2B867|D99A35)/i), []);
});

test('sem etiqueta em maiúsculas; só a inicial de quem entra, no login', async () => {
  assert.deepEqual(await offenders(/["'`\s]uppercase["'`\s]/), ['src/pages/Login.jsx']);
});

test('janelas sem fundo desfocado e textos sem o negrito antigo', async () => {
  assert.deepEqual(await offenders(/\bbackdrop-blur|\bshadow-2xl\b|\bfont-(bold|extrabold|black)\b/), []);
});

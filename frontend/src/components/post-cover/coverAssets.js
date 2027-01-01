// O que toda capa usa além das fotos: a fonte (Montserrat, carregada só nesta página), os dois selos prontos e o logo.
import { useEffect, useState } from 'react';
import { COVER_FONT, COVER_FONT_WEIGHTS } from '../../utils/postCover';
import tagPrecoUrl from '../../assets/post-cover/selo-baixou-preco.webp';
import tagDocUrl from '../../assets/post-cover/selo-documentacao-inclusa.webp';
import logoUrl from '../../assets/marca-dagua-motive.png';

const FONT_URL = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;900&display=swap';
const FONT_TIMEOUT_MS = 10_000;

export const loadImage = src => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Não foi possível abrir a imagem.'));
  image.src = src;
});

// A foto vira um endereço local (blob:) antes de ir para o canvas: assim a capa pode ser exportada mesmo com fotos que
// vieram da API em outro endereço (no desenvolvimento, API e site ficam em portas diferentes).
export async function openBlob(blob) {
  const url = URL.createObjectURL(blob);
  const close = () => URL.revokeObjectURL(url);
  try {
    return { image: await loadImage(url), close };
  } catch (error) {
    close();
    throw error;
  }
}

let fontRequest;
function loadCoverFont() {
  if (fontRequest) return fontRequest;
  const stylesheet = new Promise(resolve => {
    let link = document.querySelector('link[data-post-cover-font]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = FONT_URL;
      link.dataset.postCoverFont = 'true';
      document.head.appendChild(link);
    }
    if (link.sheet) resolve();
    else {
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
    }
  });
  const fonts = stylesheet
    .then(() => Promise.all(COVER_FONT_WEIGHTS.map(weight => document.fonts.load(`${weight} 40px ${COVER_FONT}`))))
    .then(loaded => loaded.every(list => list.length > 0))
    .catch(() => false);
  let timer;
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(false), FONT_TIMEOUT_MS); });
  fontRequest = Promise.race([fonts, timeout]).then(ok => {
    clearTimeout(timer);
    if (!ok) fontRequest = null; // tenta de novo na próxima visita
    return ok;
  });
  return fontRequest;
}

let imagesRequest;
const loadImages = () => {
  imagesRequest ??= Promise.all(Object.entries({ preco: tagPrecoUrl, doc: tagDocUrl, logo: logoUrl }).map(([id, url]) => loadImage(url).then(image => [id, image]).catch(() => null)))
    .then(entries => Object.fromEntries(entries.filter(Boolean)));
  return imagesRequest;
};

/** font: 'loading' | 'ready' | 'failed'. A arte aparece antes da fonte chegar e é desenhada de novo depois. */
export default function useCoverAssets() {
  const [assets, setAssets] = useState({ font: 'loading', tagImages: {}, logo: null });
  useEffect(() => {
    let active = true;
    loadCoverFont().then(ok => { if (active) setAssets(current => ({ ...current, font: ok ? 'ready' : 'failed' })); });
    loadImages().then(({ logo = null, ...tagImages }) => { if (active) setAssets(current => ({ ...current, logo, tagImages })); });
    return () => { active = false; };
  }, []);
  return assets;
}

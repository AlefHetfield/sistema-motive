// De onde vêm as fotos do imóvel: a pasta do Google Drive ou um álbum compartilhado do Google Fotos (o link fica no
// mesmo campo do imóvel, driveFolderUrl). Aqui ficam os nomes de cada um, para os textos das telas, e os avisos de
// quando o imóvel não tem fotos para usar.

export const isGooglePhotosAlbumUrl = value => /^https?:\/\/(photos\.app\.goo\.gl|photos\.google\.com)\//i.test(String(value || '').trim());
export const photoSourceKind = value => (isGooglePhotosAlbumUrl(value) ? 'album' : 'drive');

const NAMES = Object.freeze({
  drive: Object.freeze({ place: 'pasta do Drive', inPlace: 'na pasta do Drive', from: 'do Drive', link: 'Pasta de fotos no Drive', open: 'Abrir a pasta' }),
  album: Object.freeze({ place: 'álbum do Google Fotos', inPlace: 'no álbum do Google Fotos', from: 'do álbum', link: 'Álbum no Google Fotos', open: 'Abrir o álbum' }),
});
export const photoSourceNames = value => NAMES[photoSourceKind(value)];

// Aviso quando não há fotos: missing (sem link), unreachable (o sistema não abre), empty ou error. alternative: o
// que dá para fazer sem as fotos do imóvel (ex.: 'envie as fotos do computador'). Sem aviso, devolve ''.
export function photoSourceNotice(status, sourceUrl, alternative = '') {
  const album = photoSourceKind(sourceUrl) === 'album';
  const or = alternative ? `, ou ${alternative}` : '';
  switch (status) {
    case 'missing':
      return `Este imóvel não tem fotos cadastradas. Cole no imóvel o link da pasta do Drive ou do álbum do Google Fotos${or}.`;
    case 'unreachable':
      return album
        ? 'O sistema não consegue abrir o álbum do Google Fotos deste imóvel. Confira o link no cadastro e se o álbum continua compartilhado por link.'
        : 'O sistema não consegue abrir a pasta do Drive deste imóvel. Confira o link no cadastro ou compartilhe a pasta com a conta do sistema.';
    case 'empty':
      return album ? `O álbum do Google Fotos deste imóvel não tem fotos${or}.` : `A pasta do Drive deste imóvel está vazia. Coloque as fotos nela${or}.`;
    case 'error':
      return `Não foi possível buscar as fotos ${album ? 'do álbum' : 'do Drive'} agora.`;
    default:
      return '';
  }
}

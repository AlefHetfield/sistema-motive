// De onde vêm as fotos do imóvel: o mesmo campo aceita a pasta do Drive ou o álbum do Google Fotos, e as telas falam
// do lugar certo (pasta ou álbum) nos nomes e nos avisos de quando não há fotos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isGooglePhotosAlbumUrl, photoSourceKind, photoSourceNames, photoSourceNotice } from '../src/utils/photoSource.js';

const DRIVE = 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp';
const SHORT = 'https://photos.app.goo.gl/AbCdEf123456';
const PAGE = 'https://photos.google.com/share/AF1QipExemplo?key=Chave123';

test('link do Google Fotos (curto ou da página) é álbum; o resto é pasta do Drive', () => {
  assert.equal(isGooglePhotosAlbumUrl(SHORT), true);
  assert.equal(isGooglePhotosAlbumUrl(` ${PAGE} `), true);
  assert.equal(isGooglePhotosAlbumUrl(DRIVE), false);
  assert.equal(isGooglePhotosAlbumUrl(''), false);
  assert.equal(isGooglePhotosAlbumUrl(null), false);
  assert.equal(photoSourceKind(SHORT), 'album');
  assert.equal(photoSourceKind(DRIVE), 'drive');
  assert.equal(photoSourceKind(undefined), 'drive');
});

test('nomes para as telas: pasta do Drive ou álbum do Google Fotos', () => {
  assert.equal(photoSourceNames(DRIVE).link, 'Pasta de fotos no Drive');
  assert.equal(photoSourceNames(SHORT).link, 'Álbum no Google Fotos');
  assert.equal(`Fotos ${photoSourceNames(SHORT).from}`, 'Fotos do álbum');
  assert.equal(`3 fotos ${photoSourceNames(PAGE).inPlace}`, '3 fotos no álbum do Google Fotos');
  assert.equal(photoSourceNames(DRIVE).open, 'Abrir a pasta');
  assert.equal(photoSourceNames(SHORT).open, 'Abrir o álbum');
});

test('avisos de quando não há fotos falam do lugar certo e da alternativa', () => {
  assert.match(photoSourceNotice('missing', '', 'envie as fotos do computador'), /pasta do Drive ou do álbum do Google Fotos, ou envie as fotos do computador\.$/);
  assert.match(photoSourceNotice('unreachable', SHORT), /álbum do Google Fotos.*compartilhado por link/);
  assert.match(photoSourceNotice('unreachable', DRIVE), /pasta do Drive.*conta do sistema/);
  assert.equal(photoSourceNotice('empty', SHORT, 'use fotos do computador'), 'O álbum do Google Fotos deste imóvel não tem fotos, ou use fotos do computador.');
  assert.equal(photoSourceNotice('empty', DRIVE), 'A pasta do Drive deste imóvel está vazia. Coloque as fotos nela.');
  assert.equal(photoSourceNotice('error', SHORT), 'Não foi possível buscar as fotos do álbum agora.');
  assert.equal(photoSourceNotice('ok', SHORT), '');
  assert.equal(photoSourceNotice('', DRIVE), '');
});

// De onde vêm as fotos de um imóvel: uma pasta do Google Drive ou um álbum compartilhado do Google Fotos. O link
// fica no mesmo campo do imóvel (driveFolderUrl) e cada foto, no resto do sistema, é só um id: o do arquivo no Drive
// ou o da foto no álbum (começa com AF1Qip). Aqui se decide qual dos dois atende.
import { LARGE_THUMBNAIL_SIZE, driveFolderReachable, fetchDriveImage, fetchDriveThumbnail, listDriveFolderImages, normalizeDriveFolderUrl } from './googleDrive.js';
import { GOOGLE_PHOTO_ID, fetchGooglePhoto, isGooglePhotosAlbumUrl, listGooglePhotosAlbum, normalizeGooglePhotosAlbumUrl } from './googlePhotos.js';

export { LARGE_THUMBNAIL_SIZE, isGooglePhotosAlbumUrl };
export const INVALID_PHOTO_SOURCE = 'Informe o link de uma pasta do Google Drive ou de um álbum compartilhado do Google Fotos.';
const THUMBNAIL_SIZE = 400;

// O álbum vem antes: a pasta do Drive também aceita só o id, e o link do álbum nunca é um id de pasta.
export const normalizePhotoSourceUrl = value => normalizeGooglePhotosAlbumUrl(value) || normalizeDriveFolderUrl(value);

// Lista das fotos ({ id, name, mimeType, size?, imageMediaMetadata }), na ordem da pasta ou do álbum.
export async function listPropertyPhotos(sourceUrl, options) {
  if (isGooglePhotosAlbumUrl(sourceUrl)) return (await listGooglePhotosAlbum(sourceUrl, options)).files;
  return listDriveFolderImages(sourceUrl);
}

// Fotos e situação da fonte: ok (tem fotos), empty (vazia) ou unreachable (o sistema não abre: link errado, pasta
// não compartilhada com a conta do sistema, álbum que deixou de ser compartilhado).
export async function readPropertyPhotos(sourceUrl) {
  if (isGooglePhotosAlbumUrl(sourceUrl)) {
    try {
      const { files } = await listGooglePhotosAlbum(sourceUrl);
      return { files, folder: files.length ? 'ok' : 'empty' };
    } catch (error) {
      if (error.code === 'unreachable') return { files: [], folder: 'unreachable' };
      throw error;
    }
  }
  const files = await listDriveFolderImages(sourceUrl);
  if (files.length) return { files, folder: 'ok' };
  return { files, folder: (await driveFolderReachable(sourceUrl)) ? 'empty' : 'unreachable' };
}

// A foto inteira ou a miniatura (size: 'small' | 'large'). locate(id, { fresh }) acha o álbum de uma foto do
// Google Fotos que o servidor ainda não conhece.
export async function fetchPropertyPhoto(photoId, { size = null, locate = null } = {}) {
  const id = String(photoId || '');
  if (GOOGLE_PHOTO_ID.test(id)) {
    return fetchGooglePhoto(id, { size: size === 'large' ? LARGE_THUMBNAIL_SIZE : size === 'small' ? THUMBNAIL_SIZE : null, locate });
  }
  if (!size) return fetchDriveImage(id);
  return fetchDriveThumbnail(id, size === 'large' ? { size: LARGE_THUMBNAIL_SIZE } : undefined);
}

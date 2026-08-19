import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DIR = path.join(__dirname, '..', 'data', 'local-store');

/**
 * Jeton du store Blob. Vercel l'expose sous BLOB_READ_WRITE_TOKEN, sauf
 * quand le store porte un nom personnalisé : la variable est alors
 * préfixée (MONSTORE_READ_WRITE_TOKEN). On accepte les deux formes plutôt
 * que d'exiger un nom de store précis.
 */
function findBlobToken() {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return { token: process.env.BLOB_READ_WRITE_TOKEN, envName: 'BLOB_READ_WRITE_TOKEN' };
  }

  for (const [envName, value] of Object.entries(process.env)) {
    if (envName.endsWith('READ_WRITE_TOKEN') && value?.startsWith('vercel_blob_rw_')) {
      return { token: value, envName };
    }
  }

  return { token: null, envName: null };
}

const { token: BLOB_TOKEN, envName: BLOB_ENV_NAME } = findBlobToken();
const useBlob = Boolean(BLOB_TOKEN);

export const isPersistent = useBlob;
export const blobEnvName = BLOB_ENV_NAME;

function localPath(key) {
  return path.join(LOCAL_DIR, `${key.replace(/\//g, '__')}`);
}

/**
 * Lecture d'un objet JSON du stockage partagé.
 *
 * En production (Vercel) : Vercel Blob, accessible depuis n'importe quelle
 * instance serverless. En dev local sans store connecté : fichiers sur
 * disque, pour ne pas bloquer le développement.
 */
export async function readJson(key, fallback) {
  if (useBlob) {
    const { head } = await import('@vercel/blob');
    try {
      const meta = await head(key, { token: BLOB_TOKEN });
      // Le CDN sert les blobs publics avec un cache long : on force une
      // lecture fraîche, indispensable pour des données mutables comme
      // les contributions des visiteurs.
      const res = await fetch(`${meta.url}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return fallback;
      return await res.json();
    } catch (err) {
      if (err?.name === 'BlobNotFoundError') return fallback;
      throw err;
    }
  }

  try {
    return JSON.parse(await fs.readFile(localPath(key), 'utf-8'));
  } catch {
    return fallback;
  }
}

export async function writeJson(key, data) {
  const body = JSON.stringify(data, null, 2);

  // Sur Vercel, le filesystem est en lecture seule : sans store Blob le repli
  // disque échouerait avec un EROFS opaque. On le dit franchement à la place.
  if (!useBlob && process.env.VERCEL) {
    const err = new Error(
      "Le stockage partagé n'est pas configuré : connecte un store Vercel Blob au projet (Storage → Create Database → Blob) pour activer les ajouts."
    );
    err.status = 503;
    throw err;
  }

  if (useBlob) {
    const { put } = await import('@vercel/blob');
    await put(key, body, {
      access: 'public',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 0,
      token: BLOB_TOKEN,
    });
    return;
  }

  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(localPath(key), body, 'utf-8');
}

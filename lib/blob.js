import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DIR = path.join(__dirname, '..', 'data', 'local-store');

const useBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export const isPersistent = useBlob;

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
      const meta = await head(key);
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
    });
    return;
  }

  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(localPath(key), body, 'utf-8');
}

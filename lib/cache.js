import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_CACHE_FILE = path.join(__dirname, '..', 'data', 'cache.local.json');

const useBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

function blobKey(destinationId, activityId) {
  return `cache/${destinationId}__${activityId}.json`;
}

function localKey(destinationId, activityId) {
  return `${destinationId}/${activityId}`;
}

async function readLocalCache() {
  try {
    return JSON.parse(await fs.readFile(LOCAL_CACHE_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

async function writeLocalCache(cache) {
  await fs.writeFile(LOCAL_CACHE_FILE, JSON.stringify(cache, null, 2), 'utf-8');
}

/**
 * Cache partagé entre tous les utilisateurs. En production (Vercel), le
 * filesystem des fonctions serverless est éphémère et propre à chaque
 * instance : on utilise donc Vercel Blob (objet persistant, accessible
 * depuis n'importe quelle instance) dès que BLOB_READ_WRITE_TOKEN est
 * présent. En dev local sans store Blob connecté, on retombe sur un
 * fichier JSON sur disque pour ne pas bloquer le développement.
 */
export async function getCached(destinationId, activityId) {
  if (useBlob) {
    const { head } = await import('@vercel/blob');
    try {
      const meta = await head(blobKey(destinationId, activityId));
      const res = await fetch(meta.url);
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      if (err?.name === 'BlobNotFoundError') return null;
      throw err;
    }
  }

  const cache = await readLocalCache();
  return cache[localKey(destinationId, activityId)] || null;
}

export async function setCached(destinationId, activityId, data) {
  if (useBlob) {
    const { put } = await import('@vercel/blob');
    await put(blobKey(destinationId, activityId), JSON.stringify(data), {
      access: 'public',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }

  const cache = await readLocalCache();
  cache[localKey(destinationId, activityId)] = data;
  await writeLocalCache(cache);
}

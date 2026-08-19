import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { activeProvider, generateDetail } from './lib/generate.js';
import { blobEnvName, isPersistent } from './lib/blob.js';
import { getCached, setCached } from './lib/cache.js';
import { addActivity, addDestination, findActivity, loadDestinations } from './lib/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

// Lus en mémoire avec des chemins littéraux au chargement du module : le
// bundler serverless de Vercel ne suit que les fichiers référencés ainsi
// (statiquement analysables), pas les sendFile() sur un chemin construit
// dynamiquement — sinon les fichiers manquent au runtime (404).
const STATIC_ASSETS = {
  '/index.html': { body: fs.readFileSync(path.join(__dirname, 'index.html')), type: 'text/html; charset=utf-8' },
  '/style.css': { body: fs.readFileSync(path.join(__dirname, 'style.css')), type: 'text/css; charset=utf-8' },
  '/app.js': { body: fs.readFileSync(path.join(__dirname, 'app.js')), type: 'text/javascript; charset=utf-8' },
  '/manifest.json': { body: fs.readFileSync(path.join(__dirname, 'manifest.json')), type: 'application/manifest+json' },
  '/icon.svg': { body: fs.readFileSync(path.join(__dirname, 'icon.svg')), type: 'image/svg+xml' },
  '/sw.js': { body: fs.readFileSync(path.join(__dirname, 'sw.js')), type: 'text/javascript; charset=utf-8' },
};

const app = express();
app.use(express.json({ limit: '16kb' }));

for (const [route, asset] of Object.entries(STATIC_ASSETS)) {
  app.get(route, (_req, res) => res.type(asset.type).send(asset.body));
}
app.get('/', (_req, res) => res.type(STATIC_ASSETS['/index.html'].type).send(STATIC_ASSETS['/index.html'].body));

/** Renvoie une erreur lisible côté app plutôt qu'une 500 opaque. */
function fail(res, err, fallbackMessage) {
  console.error(fallbackMessage, err);
  res.status(err.status || 500).json({
    error: err.status ? err.message : fallbackMessage,
  });
}

/**
 * État de la configuration, pour vérifier d'un coup d'œil qu'un déploiement
 * est complet. Ne renvoie que des noms et des booléens, jamais de secret.
 */
app.get('/api/status', async (_req, res) => {
  const provider = activeProvider();
  let destinations = null;
  let storageError = null;

  try {
    destinations = (await loadDestinations()).length;
  } catch (err) {
    storageError = err.message;
  }

  res.json({
    storage: isPersistent ? 'vercel-blob' : 'local-files',
    // Nom de la variable seulement — jamais sa valeur.
    blobEnvName,
    contributionsEnabled: isPersistent || !process.env.VERCEL,
    writer: provider ? provider.name : 'sans-ia',
    destinations,
    storageError,
  });
});

app.get('/api/destinations', async (_req, res) => {
  try {
    res.json(await loadDestinations());
  } catch (err) {
    fail(res, err, 'Impossible de charger les destinations');
  }
});

app.post('/api/destinations', async (req, res) => {
  try {
    res.status(201).json(await addDestination(req.body || {}));
  } catch (err) {
    fail(res, err, "Impossible d'ajouter ce lieu");
  }
});

app.post('/api/destinations/:destinationId/activities', async (req, res) => {
  try {
    res.status(201).json(await addActivity(req.params.destinationId, req.body || {}));
  } catch (err) {
    fail(res, err, "Impossible d'ajouter cette activité");
  }
});

app.post('/api/enrich', async (req, res) => {
  const { destinationId, activityId, refresh } = req.body || {};
  if (!destinationId || !activityId) {
    return res.status(400).json({ error: 'destinationId et activityId requis' });
  }

  try {
    const { destination, activity } = await findActivity(destinationId, activityId);
    if (!destination || !activity) {
      return res.status(404).json({ error: 'Lieu ou activité inconnu' });
    }

    if (!refresh) {
      const cached = await getCached(destinationId, activityId);
      if (cached) return res.json({ ...cached, fromCache: true });
    }

    const entry = await generateDetail(destination, activity);
    await setCached(destinationId, activityId, entry);
    res.json({ ...entry, fromCache: false });
  } catch (err) {
    fail(res, err, 'Échec de la rédaction de la fiche');
  }
});

app.listen(PORT, () => {
  console.log(`Serbia Travel app lancée sur http://localhost:${PORT}`);
});

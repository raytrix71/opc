import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findActivity, generateDetail, loadDestinations } from './lib/generate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const STATIC_FILES = ['index.html', 'style.css', 'app.js', 'manifest.json', 'icon.svg', 'sw.js'];

const app = express();
app.use(express.json());

for (const file of STATIC_FILES) {
  app.get(`/${file}`, (_req, res) => res.sendFile(path.join(__dirname, file)));
}
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));

app.get('/api/destinations', async (_req, res) => {
  res.json(await loadDestinations());
});

app.post('/api/enrich', async (req, res) => {
  const { destinationId, activityId } = req.body || {};
  if (!destinationId || !activityId) {
    return res.status(400).json({ error: 'destinationId et activityId requis' });
  }

  const { destination, activity } = await findActivity(destinationId, activityId);
  if (!destination || !activity) {
    return res.status(404).json({ error: 'Lieu ou activité inconnu' });
  }

  try {
    const entry = await generateDetail(destination, activity);
    res.json(entry);
  } catch (err) {
    console.error('Erreur génération IA', err);
    res.status(err.status || 502).json({ error: "Échec de la génération via l'IA", detail: String(err.message || err) });
  }
});

app.listen(PORT, () => {
  console.log(`Serbia Travel app lancée sur http://localhost:${PORT}`);
});

import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, 'data', 'serbia.json');
const CACHE_FILE = path.join(__dirname, 'data', 'cache.json');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5';
const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf-8'));
  } catch {
    return fallback;
  }
}

async function writeJson(file, data) {
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf-8');
}

app.get('/api/destinations', async (_req, res) => {
  const destinations = await readJson(DATA_FILE, []);
  res.json(destinations);
});

app.post('/api/enrich', async (req, res) => {
  const { destinationId, activityId, refresh } = req.body || {};
  if (!destinationId || !activityId) {
    return res.status(400).json({ error: 'destinationId et activityId requis' });
  }

  const destinations = await readJson(DATA_FILE, []);
  const destination = destinations.find((d) => d.id === destinationId);
  const activity = destination?.activities.find((a) => a.id === activityId);
  if (!destination || !activity) {
    return res.status(404).json({ error: 'Lieu ou activité inconnu' });
  }

  const cache = await readJson(CACHE_FILE, {});
  const key = `${destinationId}/${activityId}`;

  if (!refresh && cache[key]) {
    return res.json(cache[key]);
  }

  if (!ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY manquante côté serveur' });
  }

  try {
    const entry = await generateDetail(destination, activity);
    cache[key] = entry;
    await writeJson(CACHE_FILE, cache);
    res.json(entry);
  } catch (err) {
    console.error('Erreur génération IA', err);
    res.status(502).json({ error: "Échec de la génération via l'IA", detail: String(err.message || err) });
  }
});

async function generateDetail(destination, activity) {
  const prompt = `Rédige une fiche détaillée en français sur l'activité/lieu suivant, à faire lors d'un voyage en Serbie.

Destination : ${destination.name} (${destination.region}), Serbie
Activité/lieu : ${activity.title}
Description courte existante : ${activity.teaser}

Utilise la recherche web pour vérifier des informations à jour (horaires, tarifs si pertinent, accès) et rédige un texte de 150 à 250 mots, structuré ainsi :
- Pourquoi y aller (ce qui rend l'endroit intéressant)
- Quoi voir / quoi faire sur place
- Conseils pratiques (meilleure période, accès, durée conseillée)

Style clair et concret, pas de liste à puces excessive, pas de préambule ni de conclusion générique.`;

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
      tools: [
        {
          type: 'web_search_20250305',
          name: 'web_search',
          max_uses: 3,
        },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Anthropic API ${response.status}: ${body}`);
  }

  const data = await response.json();

  const textParts = [];
  const sources = [];
  for (const block of data.content || []) {
    if (block.type === 'text') {
      textParts.push(block.text);
      for (const citation of block.citations || []) {
        if (citation.url && !sources.some((s) => s.url === citation.url)) {
          sources.push({ url: citation.url, title: citation.title || citation.url });
        }
      }
    }
  }

  return {
    text: textParts.join('\n\n').trim(),
    sources,
    generatedAt: new Date().toISOString(),
    model: MODEL,
  };
}

app.listen(PORT, () => {
  console.log(`Serbia Travel app lancée sur http://localhost:${PORT}`);
});

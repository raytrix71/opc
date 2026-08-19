import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, '..', 'data', 'serbia.json');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5';

export async function loadDestinations() {
  return JSON.parse(await fs.readFile(DATA_FILE, 'utf-8'));
}

export async function findActivity(destinationId, activityId) {
  const destinations = await loadDestinations();
  const destination = destinations.find((d) => d.id === destinationId);
  const activity = destination?.activities.find((a) => a.id === activityId);
  return { destination, activity };
}

export async function generateDetail(destination, activity) {
  if (!ANTHROPIC_API_KEY) {
    const err = new Error('ANTHROPIC_API_KEY manquante côté serveur');
    err.status = 500;
    throw err;
  }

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
    const err = new Error(`Anthropic API ${response.status}: ${body}`);
    err.status = 502;
    throw err;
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

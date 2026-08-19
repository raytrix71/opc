import { research } from './research.js';

/**
 * Fournisseurs de rédaction, par ordre de priorité. Le premier dont la clé
 * est présente en variable d'environnement est utilisé. Groq et Gemini
 * offrent un palier gratuit ; sans aucune clé, l'app reste fonctionnelle et
 * sert directement le résumé encyclopédique (mode "sans IA").
 */
const PROVIDERS = [
  { name: 'anthropic', envKey: 'ANTHROPIC_API_KEY', defaultModel: 'claude-sonnet-5', call: callAnthropic },
  { name: 'groq', envKey: 'GROQ_API_KEY', defaultModel: 'llama-3.3-70b-versatile', call: callOpenAiCompatible },
  { name: 'gemini', envKey: 'GEMINI_API_KEY', defaultModel: 'gemini-2.0-flash', call: callGemini },
];

export function activeProvider() {
  return PROVIDERS.find((p) => process.env[p.envKey]) || null;
}

function modelFor(provider) {
  return process.env[`${provider.name.toUpperCase()}_MODEL`] || provider.defaultModel;
}

function buildPrompt(destination, activity, sources) {
  const documentation = sources.length
    ? sources.map((s) => `[${s.label} — ${s.title}]\n${s.extract}`).join('\n\n')
    : '(aucune documentation trouvée, appuie-toi sur tes connaissances générales)';

  return `Rédige une fiche en français sur ce lieu / cette activité, pour un voyageur en Serbie.

Destination : ${destination.name} (${destination.region}), Serbie
Activité/lieu : ${activity.title}
Description courte existante : ${activity.teaser}

Documentation de référence :
${documentation}

Rédige 150 à 250 mots couvrant : pourquoi y aller, quoi voir ou faire sur place, et des conseils pratiques (meilleure période, accès, durée conseillée). Style clair et concret. Pas de préambule, pas de conclusion générique, pas de titre. Si la documentation ne dit rien d'utile, reste général plutôt que d'inventer des horaires ou des tarifs précis.`;
}

async function callAnthropic(provider, prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env[provider.envKey],
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: modelFor(provider),
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) throw providerError(provider, res.status, await res.text());

  const data = await res.json();
  return (data.content || [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n\n')
    .trim();
}

/** Groq expose une API compatible OpenAI ; d'autres fournisseurs aussi. */
async function callOpenAiCompatible(provider, prompt) {
  const baseUrl = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${process.env[provider.envKey]}`,
    },
    body: JSON.stringify({
      model: modelFor(provider),
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) throw providerError(provider, res.status, await res.text());

  const data = await res.json();
  return (data.choices?.[0]?.message?.content || '').trim();
}

async function callGemini(provider, prompt) {
  const model = modelFor(provider);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': process.env[provider.envKey],
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
    }),
  });

  if (!res.ok) throw providerError(provider, res.status, await res.text());

  const data = await res.json();
  return (data.candidates?.[0]?.content?.parts || [])
    .map((part) => part.text || '')
    .join('')
    .trim();
}

function providerError(provider, status, body) {
  const err = new Error(`${provider.name} a répondu ${status}: ${body.slice(0, 300)}`);
  err.status = 502;
  return err;
}

/** Repli sans IA : le résumé encyclopédique tel quel, déjà utile en voyage. */
function fallbackText(activity, sources) {
  if (!sources.length) {
    return `${activity.teaser}\n\nAucune documentation libre n'a été trouvée pour ce lieu, et aucun service de rédaction n'est configuré. Ajoute une clé GROQ_API_KEY ou GEMINI_API_KEY (paliers gratuits) pour obtenir une fiche rédigée.`;
  }

  return sources
    .slice(0, 2)
    .map((s) => `${s.extract}\n\n— ${s.label} : ${s.title}`)
    .join('\n\n');
}

export async function generateDetail(destination, activity) {
  const sources = await research(destination, activity);
  const provider = activeProvider();

  const text = provider
    ? await provider.call(provider, buildPrompt(destination, activity, sources))
    : fallbackText(activity, sources);

  return {
    text,
    sources: sources.map(({ url, title, label }) => ({ url, title: `${label} — ${title}` })),
    generatedAt: new Date().toISOString(),
    provider: provider ? `${provider.name}/${modelFor(provider)}` : 'sans-ia',
  };
}

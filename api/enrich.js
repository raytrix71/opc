import { findActivity, generateDetail } from '../lib/generate.js';
import { getCached, setCached } from '../lib/cache.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Méthode non autorisée' });
    return;
  }

  const { destinationId, activityId, refresh } = req.body || {};
  if (!destinationId || !activityId) {
    res.status(400).json({ error: 'destinationId et activityId requis' });
    return;
  }

  const { destination, activity } = await findActivity(destinationId, activityId);
  if (!destination || !activity) {
    res.status(404).json({ error: 'Lieu ou activité inconnu' });
    return;
  }

  if (!refresh) {
    const cached = await getCached(destinationId, activityId);
    if (cached) {
      res.status(200).json({ ...cached, fromCache: true });
      return;
    }
  }

  try {
    const entry = await generateDetail(destination, activity);
    await setCached(destinationId, activityId, entry);
    res.status(200).json({ ...entry, fromCache: false });
  } catch (err) {
    console.error('Erreur génération IA', err);
    res.status(err.status || 502).json({ error: "Échec de la génération via l'IA", detail: String(err.message || err) });
  }
}
